import "server-only";

// SlipOK API (เอกสาร v1.8): POST https://api.slipok.com/api/line/apikey/<BRANCH_ID>

export type SlipData = {
  transRef: string;
  amount: number;
  transTimestamp?: string;
  sendingBank?: string;
  receiver?: { displayName?: string; name?: string; proxy?: { value?: string }; account?: { value?: string } };
  sender?: { displayName?: string; name?: string };
};

export type SlipResult =
  | { ok: true; data: SlipData }
  | { ok: false; code: number; message: string; data?: SlipData; retryable: boolean };

const RETRYABLE = new Set([1009, 1010]);

export async function verifySlip(image: Buffer, expectedAmount?: number): Promise<SlipResult> {
  const branch = process.env.SLIPOK_BRANCH_ID;
  const key = process.env.SLIPOK_API_KEY;
  if (!branch || !key) throw new Error("ยังไม่ได้ตั้ง SLIPOK_BRANCH_ID / SLIPOK_API_KEY");

  const form = new FormData();
  form.append("files", new Blob([new Uint8Array(image)], { type: "image/jpeg" }), "slip.jpg");
  // log=true ให้ SlipOK เก็บสลิปไว้ตรวจซ้ำ และเทียบบัญชีผู้รับกับบัญชีที่ผูกไว้กับสาขา
  form.append("log", "true");
  if (expectedAmount) form.append("amount", String(expectedAmount));

  const res = await fetch(`https://api.slipok.com/api/line/apikey/${branch}`, {
    method: "POST",
    headers: { "x-authorization": key },
    body: form,
  });
  const json = await res.json().catch(() => ({}));
  if (res.ok && json.success) return { ok: true, data: json.data };
  const code = Number(json.code ?? res.status);
  return { ok: false, code, message: json.message ?? "ตรวจสลิปไม่สำเร็จ", data: json.data, retryable: RETRYABLE.has(code) };
}

/** ข้อความภาษาไทยสำหรับแจ้งผู้เช่าตาม error code ของ SlipOK */
export function slipErrorText(code: number): string {
  switch (code) {
    case 1007:
    case 1008:
      return "ไม่พบ QR ตรวจสอบบนรูปนี้ กรุณาส่งรูปสลิปที่เห็น QR ชัดเจน";
    case 1009:
    case 1010:
      return "ธนาคารยังไม่ยืนยันรายการ ระบบจะให้เจ้าของตรวจสอบให้";
    case 1011:
      return "ไม่พบรายการโอนนี้ในระบบธนาคาร";
    case 1012:
      return "สลิปนี้เคยถูกใช้แล้ว";
    case 1014:
      return "บัญชีผู้รับในสลิปไม่ใช่บัญชีของหอพัก";
    default:
      return "ตรวจสลิปไม่สำเร็จ ส่งให้เจ้าของตรวจสอบแล้ว";
  }
}
