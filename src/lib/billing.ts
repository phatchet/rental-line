// ตรรกะการคิดเงินล้วนๆ ไม่แตะฐานข้อมูล ทดสอบได้ด้วย vitest

export type UtilityMode = "none" | "direct" | "master" | "flat";

export type PropertySettings = {
  water_mode: UtilityMode;
  water_rate: number;
  water_min_charge: number;
  electric_mode: UtilityMode;
  electric_rate: number;
  electric_min_charge: number;
  common_fee: number;
  bill_day: number;
  due_day: number;
  late_fee_enabled: boolean;
  late_fee_grace_days: number;
  late_fee_flat: number;
  late_fee_per_day: number;
  late_fee_cap: number | null;
};

export type InvoiceItemDraft = {
  kind: "rent" | "water" | "electric" | "common" | "other";
  description: string;
  quantity: number | null;
  unit_price: number | null;
  amount: number;
};

export type MeterPair = { previous: number; current: number } | null;

const round2 = (n: number) => Math.round(n * 100) / 100;

/** ค่าน้ำหรือค่าไฟของห้องหนึ่งในหนึ่งเดือน null = ไม่ต้องใส่ในบิล */
export function utilityItem(
  kind: "water" | "electric",
  mode: UtilityMode,
  rate: number,
  minCharge: number,
  meter: MeterPair,
): InvoiceItemDraft | null | "missing-reading" {
  const label = kind === "water" ? "ค่าน้ำ" : "ค่าไฟ";
  if (mode === "none" || mode === "direct") return null;
  if (mode === "flat") {
    return { kind, description: `${label} (เหมาจ่าย)`, quantity: null, unit_price: null, amount: round2(rate) };
  }
  if (!meter) return "missing-reading";
  const used = round2(meter.current - meter.previous);
  if (used < 0) throw new Error(`เลขมิเตอร์${label}ลดลง (${meter.previous} → ${meter.current})`);
  const amount = round2(Math.max(used * rate, minCharge));
  return {
    kind,
    description: `${label} ${meter.previous} → ${meter.current} (${used} หน่วย)`,
    quantity: used,
    unit_price: rate,
    amount,
  };
}

export function buildInvoiceItems(input: {
  rent: number;
  period: string;
  settings: PropertySettings;
  water: MeterPair;
  electric: MeterPair;
}): { items: InvoiceItemDraft[]; missing: ("water" | "electric")[] } {
  const { settings: s } = input;
  const items: InvoiceItemDraft[] = [
    { kind: "rent", description: `ค่าเช่า ${thaiPeriod(input.period)}`, quantity: null, unit_price: null, amount: round2(input.rent) },
  ];
  const missing: ("water" | "electric")[] = [];
  for (const kind of ["water", "electric"] as const) {
    const item =
      kind === "water"
        ? utilityItem("water", s.water_mode, s.water_rate, s.water_min_charge, input.water)
        : utilityItem("electric", s.electric_mode, s.electric_rate, s.electric_min_charge, input.electric);
    if (item === "missing-reading") missing.push(kind);
    else if (item) items.push(item);
  }
  if (s.common_fee > 0) {
    items.push({ kind: "common", description: "ค่าส่วนกลาง", quantity: null, unit_price: null, amount: round2(s.common_fee) });
  }
  return { items, missing };
}

export const sumItems = (items: { amount: number }[]) => round2(items.reduce((t, i) => t + i.amount, 0));

/** จำนวนวันจาก a ถึง b (วันที่รูปแบบ YYYY-MM-DD) */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86_400_000);
}

export function lateFee(dueDate: string, today: string, s: PropertySettings): number {
  if (!s.late_fee_enabled) return 0;
  const daysLate = daysBetween(dueDate, today) - s.late_fee_grace_days;
  if (daysLate <= 0) return 0;
  const fee = s.late_fee_flat + s.late_fee_per_day * daysLate;
  return round2(s.late_fee_cap != null ? Math.min(fee, s.late_fee_cap) : fee);
}

/** กฎการเตือนข้อไหนตรงกับวันนี้ (offset = วันนี้ - วันครบกำหนด) */
export function dueReminderOffsets(dueDate: string, today: string, offsets: number[]): number[] {
  const diff = daysBetween(dueDate, today);
  return offsets.filter((o) => o === diff);
}

/** วันออกบิลและวันครบกำหนดของรอบบิล period ('YYYY-MM') ครบกำหนดเดือนถัดไปถ้า due_day <= bill_day */
export function billingDates(period: string, billDay: number, dueDay: number) {
  const [y, m] = period.split("-").map(Number);
  const pad = (n: number) => String(n).padStart(2, "0");
  const issue = `${y}-${pad(m)}-${pad(billDay)}`;
  let dy = y,
    dm = m;
  if (dueDay <= billDay) {
    dm += 1;
    if (dm > 12) {
      dm = 1;
      dy += 1;
    }
  }
  return { issue_date: issue, due_date: `${dy}-${pad(dm)}-${pad(dueDay)}` };
}

export function previousPeriod(period: string): string {
  const [y, m] = period.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

const THAI_MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];

export function thaiPeriod(period: string): string {
  const [y, m] = period.split("-").map(Number);
  return `${THAI_MONTHS[m - 1]} ${y + 543}`;
}

/** วันที่ปัจจุบันตามเวลาไทย (YYYY-MM-DD) */
export function todayBangkok(now = new Date()): string {
  return new Date(now.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
}

export function outstanding(inv: { subtotal: number; late_fee: number; late_fee_waived: boolean; paid_amount: number }) {
  return round2(Number(inv.subtotal) + (inv.late_fee_waived ? 0 : Number(inv.late_fee)) - Number(inv.paid_amount));
}
