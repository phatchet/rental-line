import { describe, expect, it } from "vitest";
import { promptPayPayload } from "@/lib/promptpay";

// ค่าอ้างอิงจากไลบรารี promptpay-qr
describe("promptPayPayload", () => {
  it("เบอร์โทร + ยอดเงิน", () => {
    expect(promptPayPayload("081-234-5678", 4.22)).toBe(
      "00020101021229370016A000000677010111011300668123456785802TH530376454044.2263045D49",
    );
  });
  it("เลขบัตรประชาชน + ยอดเงิน", () => {
    expect(promptPayPayload("1234567890123", 4500.5)).toBe(
      "00020101021229370016A000000677010111021312345678901235802TH530376454074500.506304456F",
    );
  });
  it("ไม่มียอดเงิน = QR แบบ static", () => {
    expect(promptPayPayload("0812345678")).toBe(
      "00020101021129370016A000000677010111011300668123456785802TH530376463045D82",
    );
  });
});
