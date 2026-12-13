import "server-only";
import {
  billingDates,
  buildInvoiceItems,
  dueReminderOffsets,
  lateFee,
  outstanding,
  previousPeriod,
  sumItems,
  thaiPeriod,
  type PropertySettings,
} from "@/lib/billing";
import { appUrl, db, must } from "./db";
import { push, type LineMessage } from "./line";

type Property = PropertySettings & { id: string; name: string; promptpay_id: string; promptpay_name: string | null };

function settingsOf(p: Record<string, unknown>): Property {
  const n = (k: string) => Number(p[k] ?? 0);
  return {
    id: p.id as string,
    name: p.name as string,
    promptpay_id: p.promptpay_id as string,
    promptpay_name: (p.promptpay_name as string) ?? null,
    water_mode: p.water_mode as Property["water_mode"],
    water_rate: n("water_rate"),
    water_min_charge: n("water_min_charge"),
    electric_mode: p.electric_mode as Property["electric_mode"],
    electric_rate: n("electric_rate"),
    electric_min_charge: n("electric_min_charge"),
    common_fee: n("common_fee"),
    bill_day: n("bill_day"),
    due_day: n("due_day"),
    late_fee_enabled: Boolean(p.late_fee_enabled),
    late_fee_grace_days: n("late_fee_grace_days"),
    late_fee_flat: n("late_fee_flat"),
    late_fee_per_day: n("late_fee_per_day"),
    late_fee_cap: p.late_fee_cap == null ? null : Number(p.late_fee_cap),
  };
}

export async function getProperty(id: string): Promise<Property> {
  return settingsOf(must(await db().from("properties").select("*").eq("id", id).single()));
}

export type GenerateResult = { created: number; skipped: string[] };

/**
 * ออกบิลรอบ period ให้ทุกสัญญาที่ active ในทรัพย์สินนี้
 * ข้ามห้องที่ยังไม่ได้จดมิเตอร์ (มิเตอร์รวม) หรือมีบิลรอบนี้แล้ว
 */
export async function generateInvoices(propertyId: string, period: string): Promise<GenerateResult> {
  const property = await getProperty(propertyId);
  const leases = must(
    await db()
      .from("leases")
      .select("id, monthly_rent, unit_id, units!inner(number, property_id)")
      .eq("status", "active")
      .eq("units.property_id", propertyId),
  ) as unknown as { id: string; monthly_rent: number; unit_id: string; units: { number: string } }[];

  const unitIds = leases.map((l) => l.unit_id);
  const prev = previousPeriod(period);
  const readings = unitIds.length
    ? (must(
        await db().from("meter_readings").select("unit_id, period, kind, reading").in("unit_id", unitIds).in("period", [prev, period]),
      ) as { unit_id: string; period: string; kind: string; reading: number }[])
    : [];
  const pair = (unitId: string, kind: string) => {
    const p = readings.find((r) => r.unit_id === unitId && r.kind === kind && r.period === prev);
    const c = readings.find((r) => r.unit_id === unitId && r.kind === kind && r.period === period);
    return p && c ? { previous: Number(p.reading), current: Number(c.reading) } : null;
  };

  const dates = billingDates(period, property.bill_day, property.due_day);
  const result: GenerateResult = { created: 0, skipped: [] };

  for (const lease of leases) {
    const exists = must(await db().from("invoices").select("id").eq("lease_id", lease.id).eq("period", period));
    if ((exists as unknown[]).length) continue;

    const { items, missing } = buildInvoiceItems({
      rent: Number(lease.monthly_rent),
      period,
      settings: property,
      water: pair(lease.unit_id, "water"),
      electric: pair(lease.unit_id, "electric"),
    });
    if (missing.length) {
      result.skipped.push(`ห้อง ${lease.units.number}: ยังไม่ได้จดมิเตอร์${missing.map((m) => (m === "water" ? "น้ำ" : "ไฟ")).join("/")}`);
      continue;
    }
    const invoice = must(
      await db()
        .from("invoices")
        .insert({ lease_id: lease.id, period, ...dates, subtotal: sumItems(items) })
        .select("id")
        .single(),
    ) as { id: string };
    must(await db().from("invoice_items").insert(items.map((i) => ({ ...i, invoice_id: invoice.id }))));
    result.created++;
  }
  return result;
}

type InvoiceForMessage = {
  id: string;
  period: string;
  due_date: string;
  subtotal: number;
  late_fee: number;
  late_fee_waived: boolean;
  paid_amount: number;
  invoice_items: { description: string; amount: number }[];
  leases: { units: { number: string; properties: { name: string } }; tenants: { line_user_id: string | null } | null };
};

async function loadInvoice(id: string): Promise<InvoiceForMessage> {
  return must(
    await db()
      .from("invoices")
      .select(
        "id, period, due_date, subtotal, late_fee, late_fee_waived, paid_amount, invoice_items(description, amount), leases!inner(units!inner(number, properties!inner(name)), tenants(line_user_id))",
      )
      .eq("id", id)
      .single(),
  ) as unknown as InvoiceForMessage;
}

const baht = (n: number) => n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function thaiDate(d: string) {
  const [y, m, day] = d.split("-").map(Number);
  return `${day} ${thaiPeriod(`${y}-${String(m).padStart(2, "0")}`)}`;
}

/** Flex Message ของบิล พร้อม QR PromptPay ที่ฝังยอดค้างล่าสุด */
export function invoiceFlex(inv: InvoiceForMessage, heading: string): LineMessage {
  const due = outstanding(inv);
  const row = (label: string, value: string, bold = false) => ({
    type: "box",
    layout: "horizontal",
    contents: [
      { type: "text", text: label, size: "sm", color: "#555555", flex: 3, wrap: true },
      { type: "text", text: value, size: "sm", align: "end", flex: 2, weight: bold ? "bold" : "regular" },
    ],
  });
  const lines = inv.invoice_items.map((i) => row(i.description, baht(Number(i.amount))));
  if (Number(inv.late_fee) > 0 && !inv.late_fee_waived) lines.push(row("ค่าปรับชำระล่าช้า", baht(Number(inv.late_fee))));
  if (Number(inv.paid_amount) > 0) lines.push(row("ชำระแล้ว", "-" + baht(Number(inv.paid_amount))));
  const unit = inv.leases.units;
  return {
    type: "flex",
    altText: `${heading} ห้อง ${unit.number} ยอด ${baht(due)} บาท`,
    contents: {
      type: "bubble",
      body: {
        type: "box",
        layout: "vertical",
        spacing: "md",
        contents: [
          { type: "text", text: heading, weight: "bold", size: "lg" },
          { type: "text", text: `${unit.properties.name} ห้อง ${unit.number} · ${thaiPeriod(inv.period)}`, size: "sm", color: "#777777" },
          { type: "separator" },
          ...lines,
          { type: "separator" },
          row("ยอดที่ต้องชำระ", baht(due) + " บาท", true),
          { type: "text", text: `ครบกำหนด ${thaiDate(inv.due_date)}`, size: "sm", color: "#cc3333" },
          {
            type: "image",
            // ใส่ยอดใน URL เพื่อให้ LINE ไม่ใช้รูป QR เก่าที่แคชไว้เมื่อยอดเปลี่ยน
            url: appUrl(`/api/qr/${inv.id}?v=${due}`),
            size: "full",
            aspectRatio: "1:1",
          },
          { type: "text", text: "สแกนจ่ายด้วยแอปธนาคาร แล้วส่งรูปสลิปในแชทนี้", size: "xs", color: "#777777", wrap: true },
        ],
      },
    },
  };
}

async function logNotification(invoiceId: string, kind: string): Promise<boolean> {
  const { error } = await db().from("notifications").insert({ invoice_id: invoiceId, kind });
  return !error; // ชน unique = เคยส่งแล้ว
}

export async function sendInvoice(invoiceId: string, kind = "bill", heading = "บิลค่าเช่า"): Promise<boolean> {
  const inv = await loadInvoice(invoiceId);
  const to = inv.leases.tenants?.line_user_id;
  if (!to || outstanding(inv) <= 0) return false;
  if (!(await logNotification(invoiceId, kind))) return false;
  await push(to, [invoiceFlex(inv, heading)]);
  return true;
}

/**
 * งานรายวัน (cron): ออกบิลเมื่อถึงวันออกบิล, ส่งบิล, คิดค่าปรับ, ส่งเตือนตามกฎ
 */
export async function runDaily(today: string, hour: number) {
  const log: string[] = [];
  const properties = (must(await db().from("properties").select("*")) as Record<string, unknown>[]).map(settingsOf);
  const day = Number(today.slice(8, 10));
  const period = today.slice(0, 7);

  for (const p of properties) {
    if (day === p.bill_day && hour >= 9) {
      const r = await generateInvoices(p.id, period);
      log.push(`${p.name}: ออกบิล ${r.created} ใบ${r.skipped.length ? `, ข้าม ${r.skipped.join("; ")}` : ""}`);
    }
  }

  const open = must(
    await db()
      .from("invoices")
      .select("id, due_date, subtotal, late_fee, late_fee_waived, paid_amount, leases!inner(units!inner(property_id))")
      .in("status", ["unpaid", "partial"]),
  ) as unknown as {
    id: string;
    due_date: string;
    subtotal: number;
    late_fee: number;
    late_fee_waived: boolean;
    paid_amount: number;
    leases: { units: { property_id: string } };
  }[];
  const rules = must(await db().from("reminder_rules").select("property_id, offset_days, send_hour")) as {
    property_id: string;
    offset_days: number;
    send_hour: number;
  }[];

  for (const inv of open) {
    const p = properties.find((x) => x.id === inv.leases.units.property_id);
    if (!p) continue;
    const fee = lateFee(inv.due_date, today, p);
    if (fee !== Number(inv.late_fee)) {
      must(await db().from("invoices").update({ late_fee: fee }).eq("id", inv.id));
    }
    if (await sendInvoice(inv.id, "bill")) log.push(`ส่งบิล ${inv.id}`);
    const myRules = rules.filter((r) => r.property_id === p.id && hour >= r.send_hour);
    for (const offset of dueReminderOffsets(inv.due_date, today, myRules.map((r) => r.offset_days))) {
      const heading = offset < 0 ? "แจ้งเตือนก่อนครบกำหนด" : offset === 0 ? "ครบกำหนดชำระวันนี้" : "เกินกำหนดชำระ";
      if (await sendInvoice(inv.id, `reminder:${offset}`, heading)) log.push(`เตือน ${inv.id} (${offset})`);
    }
  }
  return log;
}

/** บันทึกการชำระและอัปเดตสถานะบิล */
export async function applyPayment(invoiceId: string, amount: number) {
  const inv = must(await db().from("invoices").select("subtotal, late_fee, late_fee_waived, paid_amount").eq("id", invoiceId).single()) as {
    subtotal: number;
    late_fee: number;
    late_fee_waived: boolean;
    paid_amount: number;
  };
  const paid = Math.round((Number(inv.paid_amount) + amount) * 100) / 100;
  const left = outstanding({ ...inv, paid_amount: paid });
  must(
    await db()
      .from("invoices")
      .update({ paid_amount: paid, status: left <= 0 ? "paid" : "partial", paid_at: left <= 0 ? new Date().toISOString() : null })
      .eq("id", invoiceId),
  );
  return left;
}
