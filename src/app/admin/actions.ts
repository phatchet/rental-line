"use server";
import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { clearAdminSession, requireAdmin } from "@/lib/server/auth";
import { applyPayment, generateInvoices, sendInvoice } from "@/lib/server/billing-service";
import { db, must } from "@/lib/server/db";
import { setupTenantRichMenu } from "@/lib/server/richmenu";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const num = (f: FormData, k: string) => Number(str(f, k) || 0);
const optNum = (f: FormData, k: string) => (str(f, k) === "" ? null : Number(str(f, k)));

function propertyFields(f: FormData) {
  return {
    name: str(f, "name"),
    kind: str(f, "kind"),
    address: str(f, "address") || null,
    water_mode: str(f, "water_mode"),
    water_rate: num(f, "water_rate"),
    water_min_charge: num(f, "water_min_charge"),
    electric_mode: str(f, "electric_mode"),
    electric_rate: num(f, "electric_rate"),
    electric_min_charge: num(f, "electric_min_charge"),
    common_fee: num(f, "common_fee"),
    bill_day: num(f, "bill_day"),
    due_day: num(f, "due_day"),
    late_fee_enabled: f.get("late_fee_enabled") === "on",
    late_fee_grace_days: num(f, "late_fee_grace_days"),
    late_fee_flat: num(f, "late_fee_flat"),
    late_fee_per_day: num(f, "late_fee_per_day"),
    late_fee_cap: optNum(f, "late_fee_cap"),
    promptpay_id: str(f, "promptpay_id").replace(/\D/g, ""),
    promptpay_name: str(f, "promptpay_name") || null,
  };
}

/** "-3, 0, 1, 7" → [-3, 0, 1, 7] */
function parseOffsets(s: string): number[] {
  return [...new Set(s.split(/[,\s]+/).filter(Boolean).map(Number).filter(Number.isInteger))].sort((a, b) => a - b);
}

async function saveReminderRules(propertyId: string, offsetsText: string, hour: number) {
  must(await db().from("reminder_rules").delete().eq("property_id", propertyId));
  const offsets = parseOffsets(offsetsText);
  if (offsets.length) {
    must(await db().from("reminder_rules").insert(offsets.map((o) => ({ property_id: propertyId, offset_days: o, send_hour: hour }))));
  }
}

export async function createProperty(f: FormData) {
  await requireAdmin();
  const p = must(await db().from("properties").insert(propertyFields(f)).select("id").single()) as { id: string };
  await saveReminderRules(p.id, str(f, "reminder_offsets") || "-3, 0, 1, 7", num(f, "reminder_hour") || 9);
  redirect(`/admin/properties/${p.id}`);
}

export async function updateProperty(id: string, f: FormData) {
  await requireAdmin();
  must(await db().from("properties").update(propertyFields(f)).eq("id", id));
  await saveReminderRules(id, str(f, "reminder_offsets"), num(f, "reminder_hour") || 9);
  revalidatePath(`/admin/properties/${id}`);
}

export async function createUnit(propertyId: string, f: FormData) {
  await requireAdmin();
  must(
    await db().from("units").insert({
      property_id: propertyId,
      floor: str(f, "floor") || null,
      number: str(f, "number"),
      base_rent: num(f, "base_rent"),
    }),
  );
  revalidatePath(`/admin/properties/${propertyId}`);
}

export async function updateUnit(id: string, f: FormData) {
  await requireAdmin();
  must(
    await db()
      .from("units")
      .update({ floor: str(f, "floor") || null, number: str(f, "number"), base_rent: num(f, "base_rent"), status: str(f, "status"), note: str(f, "note") || null })
      .eq("id", id),
  );
  revalidatePath(`/admin/units/${id}`);
}

function inviteCode() {
  // ไม่มี 0/O/1/I ให้พิมพ์ง่าย
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from(randomBytes(6), (b) => chars[b % chars.length]).join("");
}

export async function createLease(unitId: string, f: FormData) {
  await requireAdmin();
  must(
    await db().from("leases").insert({
      unit_id: unitId,
      invite_code: inviteCode(),
      monthly_rent: num(f, "monthly_rent"),
      deposit: num(f, "deposit"),
      start_date: str(f, "start_date"),
      end_date: str(f, "end_date") || null,
    }),
  );
  must(await db().from("units").update({ status: "reserved" }).eq("id", unitId));
  revalidatePath(`/admin/units/${unitId}`);
}

export async function endLease(leaseId: string, unitId: string) {
  await requireAdmin();
  must(await db().from("leases").update({ status: "ended" }).eq("id", leaseId));
  must(await db().from("units").update({ status: "vacant" }).eq("id", unitId));
  revalidatePath(`/admin/units/${unitId}`);
}

export async function saveMeterReadings(propertyId: string, period: string, f: FormData) {
  await requireAdmin();
  const rows: { unit_id: string; period: string; kind: string; reading: number }[] = [];
  for (const [key, value] of f.entries()) {
    const m = /^(water|electric):(.+):(prev|curr)$/.exec(key);
    if (!m || String(value).trim() === "") continue;
    const [, kind, unitId, which] = m;
    rows.push({ unit_id: unitId, kind, period: which === "curr" ? period : previousOf(period), reading: Number(value) });
  }
  if (rows.length) must(await db().from("meter_readings").upsert(rows, { onConflict: "unit_id,period,kind" }));
  revalidatePath("/admin/meters");
  redirect(`/admin/meters?property=${propertyId}&period=${period}&saved=1`);
}

function previousOf(period: string) {
  const [y, m] = period.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

export async function saveMasterBill(propertyId: string, period: string, f: FormData) {
  await requireAdmin();
  const rows = (["water", "electric"] as const)
    .filter((k) => str(f, `${k}_amount`) !== "")
    .map((kind) => ({
      property_id: propertyId,
      period,
      kind,
      units_used: optNum(f, `${kind}_units`),
      amount: num(f, `${kind}_amount`),
    }));
  if (rows.length) must(await db().from("master_utility_bills").upsert(rows, { onConflict: "property_id,period,kind" }));
  revalidatePath("/admin/meters");
}

export async function generateInvoicesAction(propertyId: string, period: string) {
  await requireAdmin();
  const r = await generateInvoices(propertyId, period);
  const msg = encodeURIComponent(`ออกบิล ${r.created} ใบ` + (r.skipped.length ? ` · ข้าม: ${r.skipped.join("; ")}` : ""));
  redirect(`/admin/invoices?property=${propertyId}&period=${period}&msg=${msg}`);
}

export async function sendInvoiceAction(invoiceId: string) {
  await requireAdmin();
  // ส่งซ้ำได้ด้วยชื่อ notification ใหม่ทุกครั้ง
  await sendInvoice(invoiceId, `manual:${Date.now()}`, "บิลค่าเช่า");
  revalidatePath("/admin/invoices");
}

export async function recordCashPayment(invoiceId: string, f: FormData) {
  await requireAdmin();
  const amount = num(f, "amount");
  if (amount <= 0) return;
  must(await db().from("payments").insert({ invoice_id: invoiceId, method: str(f, "method") || "cash", amount, status: "verified" }));
  await applyPayment(invoiceId, amount);
  revalidatePath("/admin/invoices");
}

export async function toggleWaiveLateFee(invoiceId: string, waived: boolean) {
  await requireAdmin();
  must(await db().from("invoices").update({ late_fee_waived: waived }).eq("id", invoiceId));
  revalidatePath("/admin/invoices");
}

export async function voidInvoice(invoiceId: string) {
  await requireAdmin();
  must(await db().from("invoices").update({ status: "void" }).eq("id", invoiceId));
  revalidatePath("/admin/invoices");
}

export async function approvePayment(paymentId: string, f: FormData) {
  await requireAdmin();
  const invoiceId = str(f, "invoice_id");
  const p = must(await db().from("payments").select("amount").eq("id", paymentId).single()) as { amount: number };
  must(await db().from("payments").update({ status: "verified", invoice_id: invoiceId }).eq("id", paymentId));
  await applyPayment(invoiceId, Number(p.amount));
  revalidatePath("/admin/payments");
}

export async function rejectPayment(paymentId: string) {
  await requireAdmin();
  must(await db().from("payments").update({ status: "rejected" }).eq("id", paymentId));
  revalidatePath("/admin/payments");
}

export async function logout() {
  await clearAdminSession();
  redirect("/login");
}

export async function setupRichMenuAction(): Promise<{ ok?: string; error?: string }> {
  await requireAdmin();
  try {
    const id = await setupTenantRichMenu();
    revalidatePath("/admin/line-menu");
    return { ok: id };
  } catch (e) {
    return { error: (e as Error).message };
  }
}
