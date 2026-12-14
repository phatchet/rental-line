import { after } from "next/server";
import { outstanding } from "@/lib/billing";
import { maskedMatches, matchSlip } from "@/lib/slip";
import { applyPayment } from "@/lib/server/billing-service";
import { appUrl, db } from "@/lib/server/db";
import { getMessageContent, reply, text, verifyLineSignature, type LineMessage } from "@/lib/server/line";
import { slipErrorText, verifySlip } from "@/lib/server/slipok";

type LineEvent = {
  type: string;
  replyToken?: string;
  source?: { userId?: string };
  message?: { id: string; type: string; text?: string };
};

// Webhook ของ LINE OA: รับรูปสลิปและข้อความจากผู้เช่า
export async function POST(req: Request) {
  const body = await req.text();
  if (!verifyLineSignature(body, req.headers.get("x-line-signature"))) {
    return new Response("bad signature", { status: 401 });
  }
  const { events = [] } = JSON.parse(body) as { events?: LineEvent[] };
  // ตอบ LINE ทันที แล้วประมวลผลต่อเบื้องหลัง
  after(async () => {
    for (const ev of events) {
      try {
        await handleEvent(ev);
      } catch (err) {
        console.error("webhook event failed", err);
      }
    }
  });
  return Response.json({ ok: true });
}

async function handleEvent(ev: LineEvent) {
  const userId = ev.source?.userId;
  if (!userId || !ev.replyToken) return;
  const replyToken = ev.replyToken;

  if (ev.type === "follow" || (ev.type === "message" && ev.message?.type === "text")) {
    const { data: tenant } = await db().from("tenants").select("id").eq("line_user_id", userId).maybeSingle();
    if (!tenant) {
      return reply(replyToken, [text(`ยินดีต้อนรับ กรุณาลงทะเบียนผู้เช่าด้วยรหัสเชิญจากเจ้าของ:\n${liffUrl("/liff/register")}`)]);
    }
    if (ev.type === "message") {
      return reply(replyToken, [text(
          `บิลและชำระเงิน: ${liffUrl("/liff/bills")}\nประวัติบิล: ${liffUrl("/liff/history")}\nสัญญาและเงินประกัน: ${liffUrl("/liff/contract")}\nชำระแล้วส่งรูปสลิปในแชทนี้ได้เลย`,
        )]);
    }
    return;
  }

  if (ev.type === "message" && ev.message?.type === "image") {
    return handleSlip(userId, replyToken, ev.message.id);
  }
}

function liffUrl(path: string) {
  const liffId = process.env.NEXT_PUBLIC_LIFF_ID;
  return liffId ? `https://liff.line.me/${liffId}${path.replace(/^\/liff/, "")}` : appUrl(path);
}

async function handleSlip(userId: string, replyToken: string, messageId: string) {
  const { data: tenant } = await db().from("tenants").select("id").eq("line_user_id", userId).maybeSingle();
  if (!tenant) return reply(replyToken, [text("ยังไม่ได้ลงทะเบียนผู้เช่า จึงตรวจสลิปไม่ได้")]);

  const { data: invs } = await db()
    .from("invoices")
    .select(
      "id, due_date, subtotal, late_fee, late_fee_waived, paid_amount, leases!inner(tenant_id, units!inner(properties!inner(promptpay_id)))",
    )
    .eq("leases.tenant_id", tenant.id)
    .in("status", ["unpaid", "partial"]);
  const open = (invs ?? []).map((i) => ({
    id: i.id,
    due_date: i.due_date,
    outstanding: outstanding(i),
    promptpay: (i.leases as unknown as { units: { properties: { promptpay_id: string } } }).units.properties.promptpay_id,
  }));

  const image = await getMessageContent(messageId);
  const slipPath = `${tenant.id}/${messageId}.jpg`;
  await db().storage.from("slips").upload(slipPath, image, { contentType: "image/jpeg", upsert: true });

  const result = await verifySlip(image);
  const record = (fields: Record<string, unknown>) =>
    db().from("payments").insert({ tenant_id: tenant.id, method: "promptpay", slip_path: slipPath, ...fields });

  if (!result.ok) {
    const amount = result.data?.amount ?? 0;
    // สลิปซ้ำ: ไม่ต้องบันทึกใหม่
    if (result.code !== 1012) {
      await record({ amount, status: "review", review_reason: `SlipOK ${result.code}: ${result.message}`, raw: result });
    }
    return reply(replyToken, [text(slipErrorText(result.code))]);
  }

  const slip = result.data;
  const receiverOk =
    open.length === 0 ||
    maskedMatches(slip.receiver?.proxy?.value, open[0].promptpay) ||
    maskedMatches(slip.receiver?.account?.value, open[0].promptpay) ||
    // SlipOK เทียบบัญชีกับบัญชีที่ผูกกับสาขาให้แล้ว (code 1014 ถ้าไม่ตรง) จึงยอมรับเมื่อซ่อนเลขจนเทียบเองไม่ได้
    !(slip.receiver?.proxy?.value || slip.receiver?.account?.value);

  const decision = matchSlip(Number(slip.amount), open);
  const base = { amount: slip.amount, trans_ref: slip.transRef, trans_at: slip.transTimestamp ?? null, raw: slip };

  if (!receiverOk || decision.status === "review") {
    const reason = !receiverOk ? "บัญชีผู้รับไม่ตรงกับ PromptPay ของทรัพย์สิน" : decision.status === "review" ? decision.reason : "";
    const { error } = await record({ ...base, invoice_id: decision.invoiceId, status: "review", review_reason: reason });
    if (error?.code === "23505") return reply(replyToken, [text("สลิปนี้เคยส่งมาแล้ว")]);
    return reply(replyToken, [text(`ได้รับสลิป ${slip.amount} บาทแล้ว เจ้าของจะตรวจสอบและยืนยันให้อีกครั้ง`)]);
  }

  const { error } = await record({ ...base, invoice_id: decision.invoiceId, status: "verified" });
  if (error?.code === "23505") return reply(replyToken, [text("สลิปนี้เคยส่งมาแล้ว")]);
  if (error) throw new Error(error.message);
  const left = await applyPayment(decision.invoiceId, Number(slip.amount));
  const messages: LineMessage[] = [
    text(
      left <= 0
        ? `ชำระเรียบร้อย ${slip.amount} บาท ขอบคุณครับ`
        : `ได้รับ ${slip.amount} บาทแล้ว ยังค้างอีก ${left} บาท`,
    ),
  ];
  return reply(replyToken, messages);
}
