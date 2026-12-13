import { describe, expect, it } from "vitest";
import {
  billingDates,
  buildInvoiceItems,
  dueReminderOffsets,
  lateFee,
  outstanding,
  sumItems,
  type PropertySettings,
} from "@/lib/billing";

const base: PropertySettings = {
  water_mode: "master",
  water_rate: 18,
  water_min_charge: 100,
  electric_mode: "master",
  electric_rate: 8,
  electric_min_charge: 0,
  common_fee: 0,
  bill_day: 25,
  due_day: 5,
  late_fee_enabled: true,
  late_fee_grace_days: 3,
  late_fee_flat: 100,
  late_fee_per_day: 50,
  late_fee_cap: 500,
};

describe("buildInvoiceItems", () => {
  it("มิเตอร์รวม: คิดตามหน่วยและค่าขั้นต่ำ", () => {
    const { items, missing } = buildInvoiceItems({
      rent: 4500,
      period: "2026-12",
      settings: base,
      water: { previous: 100, current: 103 },
      electric: { previous: 1000, current: 1120 },
    });
    expect(missing).toEqual([]);
    expect(items.map((i) => [i.kind, i.amount])).toEqual([
      ["rent", 4500],
      ["water", 100], // 3 หน่วย × 18 = 54 ต่ำกว่าขั้นต่ำ 100
      ["electric", 960],
    ]);
    expect(sumItems(items)).toBe(5560);
  });

  it("มิเตอร์ตรงและไม่เก็บ: ไม่มีค่าน้ำค่าไฟในบิล", () => {
    const { items, missing } = buildInvoiceItems({
      rent: 12000,
      period: "2026-12",
      settings: { ...base, water_mode: "direct", electric_mode: "none", common_fee: 300 },
      water: null,
      electric: null,
    });
    expect(missing).toEqual([]);
    expect(items.map((i) => i.kind)).toEqual(["rent", "common"]);
  });

  it("เหมาจ่าย", () => {
    const { items } = buildInvoiceItems({
      rent: 3000,
      period: "2026-12",
      settings: { ...base, water_mode: "flat", water_rate: 150, electric_mode: "direct" },
      water: null,
      electric: null,
    });
    expect(items[1]).toMatchObject({ kind: "water", amount: 150 });
  });

  it("มิเตอร์รวมแต่ยังไม่จด: แจ้งว่าขาด", () => {
    const { missing } = buildInvoiceItems({ rent: 1, period: "2026-12", settings: base, water: null, electric: null });
    expect(missing).toEqual(["water", "electric"]);
  });

  it("เลขมิเตอร์ลดลง: error", () => {
    expect(() =>
      buildInvoiceItems({ rent: 1, period: "2026-12", settings: base, water: { previous: 10, current: 5 }, electric: null }),
    ).toThrow();
  });
});

describe("lateFee", () => {
  it("ยังอยู่ในช่วงผ่อนผัน = 0", () => {
    expect(lateFee("2027-01-05", "2027-01-08", base)).toBe(0);
  });
  it("เหมา + ต่อวันหลังช่วงผ่อนผัน", () => {
    expect(lateFee("2027-01-05", "2027-01-10", base)).toBe(200); // 100 + 2 วัน × 50
  });
  it("ไม่เกินเพดาน", () => {
    expect(lateFee("2027-01-05", "2027-02-05", base)).toBe(500);
  });
  it("ปิดค่าปรับ", () => {
    expect(lateFee("2027-01-05", "2027-02-05", { ...base, late_fee_enabled: false })).toBe(0);
  });
});

describe("dates", () => {
  it("ครบกำหนดเดือนถัดไปเมื่อ due_day <= bill_day", () => {
    expect(billingDates("2026-12", 25, 5)).toEqual({ issue_date: "2026-12-25", due_date: "2027-01-05" });
    expect(billingDates("2026-12", 1, 7)).toEqual({ issue_date: "2026-12-01", due_date: "2026-12-07" });
  });
  it("กฎการเตือนที่ตรงกับวันนี้", () => {
    expect(dueReminderOffsets("2027-01-05", "2027-01-02", [-3, 0, 1, 7])).toEqual([-3]);
    expect(dueReminderOffsets("2027-01-05", "2027-01-12", [-3, 0, 1, 7])).toEqual([7]);
  });
  it("ยอดค้าง", () => {
    expect(outstanding({ subtotal: 5000, late_fee: 200, late_fee_waived: false, paid_amount: 1000 })).toBe(4200);
    expect(outstanding({ subtotal: 5000, late_fee: 200, late_fee_waived: true, paid_amount: 0 })).toBe(5000);
  });
});
