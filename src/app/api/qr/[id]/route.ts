import QRCode from "qrcode";
import { outstanding } from "@/lib/billing";
import { promptPayPayload } from "@/lib/promptpay";
import { db } from "@/lib/server/db";

// รูป QR PromptPay ของบิล ยอดคำนวณจากยอดค้างล่าสุดเสมอ
// id บิลเป็น UUID สุ่ม ใช้เป็น URL รูปใน LINE ได้โดยไม่ต้องล็อกอิน
export async function GET(_req: Request, ctx: RouteContext<"/api/qr/[id]">) {
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("not found", { status: 404 });
  const { data } = await db()
    .from("invoices")
    .select("subtotal, late_fee, late_fee_waived, paid_amount, status, leases!inner(units!inner(properties!inner(promptpay_id)))")
    .eq("id", id)
    .single();
  if (!data || data.status === "void") return new Response("not found", { status: 404 });
  const amount = outstanding(data);
  const promptpayId = (data.leases as unknown as { units: { properties: { promptpay_id: string } } }).units.properties.promptpay_id;
  const png = await QRCode.toBuffer(promptPayPayload(promptpayId, amount > 0 ? amount : undefined), {
    width: 600,
    margin: 2,
    errorCorrectionLevel: "M",
  });
  return new Response(new Uint8Array(png), {
    headers: { "Content-Type": "image/png", "Cache-Control": "no-store" },
  });
}
