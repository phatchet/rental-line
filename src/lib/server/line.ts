import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

// LINE Messaging API: https://developers.line.biz/en/reference/messaging-api/

const API = "https://api.line.me/v2/bot";
const DATA_API = "https://api-data.line.me/v2/bot";

function token() {
  const t = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  if (!t) throw new Error("ยังไม่ได้ตั้ง LINE_CHANNEL_ACCESS_TOKEN");
  return t;
}

export function verifyLineSignature(body: string, signature: string | null): boolean {
  const secret = process.env.LINE_CHANNEL_SECRET;
  if (!secret || !signature) return false;
  const expected = createHmac("sha256", secret).update(body).digest();
  const given = Buffer.from(signature, "base64");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type LineMessage = Record<string, any>;

async function call(path: string, body: unknown) {
  const res = await fetch(API + path, {
    method: "POST",
    headers: { Authorization: `Bearer ${token()}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`LINE ${path} ${res.status}: ${await res.text()}`);
}

/** ข้อความตอบกลับ (Reply API) ใช้ได้ครั้งเดียวภายในไม่กี่นาทีหลังได้ webhook */
export const reply = (replyToken: string, messages: LineMessage[]) => call("/message/reply", { replyToken, messages });

/** ส่งข้อความหาผู้ใช้ (Push API) นับโควต้าข้อความของ LINE OA */
export const push = (to: string, messages: LineMessage[]) => call("/message/push", { to, messages });

export async function getMessageContent(messageId: string): Promise<Buffer> {
  const res = await fetch(`${DATA_API}/message/${messageId}/content`, {
    headers: { Authorization: `Bearer ${token()}` },
  });
  if (!res.ok) throw new Error(`LINE content ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

/** ตรวจ ID token จาก LIFF แล้วคืน LINE userId และชื่อ */
export async function verifyIdToken(idToken: string): Promise<{ sub: string; name?: string }> {
  const clientId = process.env.LINE_LOGIN_CHANNEL_ID;
  if (!clientId) throw new Error("ยังไม่ได้ตั้ง LINE_LOGIN_CHANNEL_ID");
  const res = await fetch("https://api.line.me/oauth2/v2.1/verify", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ id_token: idToken, client_id: clientId }),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error_description?: string };
    throw new Error(err.error_description ?? `verify ${res.status}`);
  }
  return res.json();
}

export const text = (t: string): LineMessage => ({ type: "text", text: t });

/** ข้อความภาษาไทยเมื่อยืนยัน ID token ไม่ผ่าน พร้อมสาเหตุจาก LINE */
export function lineAuthError(e: unknown): string {
  const reason = (e as Error)?.message ?? "";
  if (/expired/i.test(reason)) return "เซสชัน LINE หมดอายุ กรุณาปิดหน้านี้แล้วเปิดลิงก์จาก LINE ใหม่ (expired)";
  if (/client_id|audience|aud/i.test(reason))
    return `LINE_LOGIN_CHANNEL_ID ไม่ตรงกับ channel ของ LIFF (${reason})`;
  return `ยืนยันตัวตน LINE ไม่สำเร็จ กรุณาเปิดจาก LINE อีกครั้ง (${reason})`;
}
