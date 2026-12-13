// จับคู่สลิปที่ตรวจแล้วกับบิลของผู้เช่า

export type OpenInvoice = { id: string; due_date: string; outstanding: number };

export type SlipDecision =
  | { status: "verified"; invoiceId: string; newStatus: "paid" | "partial" }
  | { status: "review"; invoiceId: string | null; reason: string };

/**
 * - ยอดตรงกับบิลใดบิลหนึ่งพอดี → ชำระบิลนั้น
 * - ยอดน้อยกว่าบิลเก่าสุด → ชำระบางส่วน
 * - ไม่มีบิลค้าง หรือยอดเกิน → ส่งให้เจ้าของตรวจเอง
 */
export function matchSlip(amount: number, invoices: OpenInvoice[]): SlipDecision {
  const open = invoices.filter((i) => i.outstanding > 0).sort((a, b) => a.due_date.localeCompare(b.due_date));
  if (open.length === 0) return { status: "review", invoiceId: null, reason: "ไม่มีบิลค้างชำระ" };
  const exact = open.find((i) => Math.abs(i.outstanding - amount) < 0.005);
  if (exact) return { status: "verified", invoiceId: exact.id, newStatus: "paid" };
  const oldest = open[0];
  if (amount < oldest.outstanding) return { status: "verified", invoiceId: oldest.id, newStatus: "partial" };
  return { status: "review", invoiceId: oldest.id, reason: `ยอดโอน ${amount} ไม่ตรงกับยอดค้าง ${oldest.outstanding}` };
}

/** เทียบบัญชีผู้รับที่ถูกปิดบังบางหลัก (เช่น xxx-x-x3109-x) กับ PromptPay ID ของเรา */
export function maskedMatches(masked: string | undefined, actual: string): boolean {
  if (!masked) return false;
  const m = masked.replace(/[^0-9xX]/g, "").toLowerCase();
  const a = actual.replace(/\D/g, "").replace(/^0/, "66");
  const candidates = [a, actual.replace(/\D/g, "")];
  return candidates.some((c) => {
    // จัดชิดขวา เพราะบางธนาคารตัดหลักหน้าออก
    const len = Math.min(m.length, c.length);
    const ms = m.slice(-len),
      cs = c.slice(-len);
    let visible = 0;
    for (let i = 0; i < len; i++) {
      if (ms[i] === "x") continue;
      if (ms[i] !== cs[i]) return false;
      visible++;
    }
    return visible >= 3;
  });
}
