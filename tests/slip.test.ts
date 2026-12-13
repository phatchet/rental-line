import { describe, expect, it } from "vitest";
import { maskedMatches, matchSlip } from "@/lib/slip";

describe("matchSlip", () => {
  const invs = [
    { id: "dec", due_date: "2027-01-05", outstanding: 5560 },
    { id: "nov", due_date: "2026-12-05", outstanding: 300 },
  ];
  it("ยอดตรงพอดี", () => {
    expect(matchSlip(5560, invs)).toEqual({ status: "verified", invoiceId: "dec", newStatus: "paid" });
  });
  it("ยอดน้อยกว่าบิลเก่าสุด = ชำระบางส่วน", () => {
    expect(matchSlip(100, invs)).toEqual({ status: "verified", invoiceId: "nov", newStatus: "partial" });
  });
  it("ยอดเกิน = ให้เจ้าของตรวจ", () => {
    expect(matchSlip(9999, invs).status).toBe("review");
  });
  it("ไม่มีบิลค้าง", () => {
    expect(matchSlip(100, [])).toMatchObject({ status: "review", invoiceId: null });
  });
});

describe("maskedMatches", () => {
  it("เบอร์ PromptPay ที่ถูกปิดบางหลัก", () => {
    expect(maskedMatches("xxx-xxx-5678", "0812345678")).toBe(true);
    expect(maskedMatches("xxx-xxx-5679", "0812345678")).toBe(false);
  });
});
