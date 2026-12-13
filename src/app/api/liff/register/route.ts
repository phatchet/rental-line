import { z } from "zod";
import { db, must } from "@/lib/server/db";
import { push, text, verifyIdToken } from "@/lib/server/line";
import { sendInvoice } from "@/lib/server/billing-service";

const Body = z.object({
  idToken: z.string().min(1),
  inviteCode: z.string().trim().toUpperCase().min(4),
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().regex(/^0\d{8,9}$/),
  acceptPrivacy: z.literal(true),
});

// ผู้เช่าลงทะเบียนผ่าน LIFF: ยืนยันตัวตนด้วย LINE แล้วผูกกับสัญญาด้วยรหัสเชิญ
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "ข้อมูลไม่ครบหรือไม่ถูกต้อง" }, { status: 400 });
  const body = parsed.data;

  let profile;
  try {
    profile = await verifyIdToken(body.idToken);
  } catch {
    return Response.json({ error: "ยืนยันตัวตน LINE ไม่สำเร็จ กรุณาเปิดจาก LINE อีกครั้ง" }, { status: 401 });
  }

  const { data: lease } = await db()
    .from("leases")
    .select("id, tenant_id, status, unit_id, units(number)")
    .eq("invite_code", body.inviteCode)
    .single();
  if (!lease || lease.status === "ended") return Response.json({ error: "ไม่พบรหัสเชิญนี้" }, { status: 404 });

  const tenant = must(
    await db()
      .from("tenants")
      .upsert(
        { line_user_id: profile.sub, line_display_name: profile.name ?? null, full_name: body.fullName, phone: body.phone },
        { onConflict: "line_user_id" },
      )
      .select("id")
      .single(),
  ) as { id: string };

  if (lease.tenant_id && lease.tenant_id !== tenant.id) {
    return Response.json({ error: "รหัสเชิญนี้ถูกใช้ไปแล้ว" }, { status: 409 });
  }
  must(await db().from("leases").update({ tenant_id: tenant.id, status: "active" }).eq("id", lease.id));
  must(await db().from("units").update({ status: "occupied" }).eq("id", lease.unit_id));

  const unit = lease.units as unknown as { number: string };
  await push(profile.sub, [text(`ลงทะเบียนห้อง ${unit.number} เรียบร้อยแล้ว บิลค่าเช่าจะส่งมาที่แชทนี้ทุกเดือน`)]).catch(() => {});

  // ส่งบิลที่ค้างอยู่ (ถ้ามี) ทันที
  const open = (await db().from("invoices").select("id").eq("lease_id", lease.id).in("status", ["unpaid", "partial"])).data ?? [];
  for (const inv of open) await sendInvoice(inv.id).catch(() => {});

  return Response.json({ ok: true, unit: unit.number });
}
