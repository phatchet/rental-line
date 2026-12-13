// สร้าง payload QR PromptPay ตามมาตรฐาน Thai QR Payment (EMVCo)
// สแกนได้กับแอปธนาคารไทยทุกธนาคาร และฝังยอดเงินไว้ใน QR

const PROMPTPAY_AID = "A000000677010111";

function tlv(id: string, value: string): string {
  return id + value.length.toString().padStart(2, "0") + value;
}

/** CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF) ตามที่ EMVCo กำหนด */
export function crc16(input: string): string {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i++) {
    crc ^= input.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) {
      crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
      crc &= 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

/** แปลง PromptPay ID เป็น sub-tag: 01 เบอร์โทร, 02 เลขบัตร/นิติบุคคล, 03 e-wallet */
function proxyTag(id: string): string {
  const digits = id.replace(/\D/g, "");
  if (digits.length >= 15) return tlv("03", digits);
  if (digits.length >= 13) return tlv("02", digits);
  const phone = ("0000000000000" + digits.replace(/^0/, "66")).slice(-13);
  return tlv("01", phone);
}

export function promptPayPayload(promptpayId: string, amount?: number): string {
  const merchant = tlv("00", PROMPTPAY_AID) + proxyTag(promptpayId);
  let payload =
    tlv("00", "01") +
    tlv("01", amount ? "12" : "11") +
    tlv("29", merchant) +
    tlv("58", "TH") +
    tlv("53", "764");
  if (amount) payload += tlv("54", amount.toFixed(2));
  payload += "6304";
  return payload + crc16(payload);
}
