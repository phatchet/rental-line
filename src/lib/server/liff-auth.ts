import "server-only";
import { db } from "./db";
import { lineAuthError, verifyIdToken } from "./line";

export type LiffTenant = { id: string; full_name: string | null; phone: string | null };

/**
 * อ่าน idToken จาก body ของคำขอจากหน้า LIFF, ยืนยันกับ LINE แล้วหาผู้เช่าที่ผูกกับ LINE userId นี้
 * คืน Response ถ้าไม่ผ่าน (ให้ route ส่งกลับไปตรงๆ), คืน tenant = null ถ้ายังไม่ได้ลงทะเบียน
 */
export async function liffTenant(req: Request): Promise<Response | { tenant: LiffTenant | null }> {
  const { idToken } = (await req.json().catch(() => ({}))) as { idToken?: string };
  if (!idToken) return Response.json({ error: "missing token" }, { status: 400 });
  let sub: string;
  try {
    sub = (await verifyIdToken(idToken)).sub;
  } catch (e) {
    return Response.json({ error: lineAuthError(e) }, { status: 401 });
  }
  const { data } = await db().from("tenants").select("id, full_name, phone").eq("line_user_id", sub).maybeSingle();
  return { tenant: data };
}
