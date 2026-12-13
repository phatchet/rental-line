import { db, must } from "@/lib/server/db";

export const baht = (n: number | string) =>
  Number(n).toLocaleString("th-TH", { minimumFractionDigits: 0, maximumFractionDigits: 2 });

export const UNIT_STATUS: Record<string, [string, string]> = {
  vacant: ["ว่าง", "bg-slate-100 text-slate-700"],
  reserved: ["จองแล้ว", "bg-amber-100 text-amber-800"],
  occupied: ["มีผู้เช่า", "bg-emerald-100 text-emerald-800"],
  maintenance: ["ซ่อมบำรุง", "bg-red-100 text-red-700"],
};

export const INVOICE_STATUS: Record<string, [string, string]> = {
  unpaid: ["รอชำระ", "bg-amber-100 text-amber-800"],
  partial: ["ชำระบางส่วน", "bg-sky-100 text-sky-800"],
  paid: ["ชำระแล้ว", "bg-emerald-100 text-emerald-800"],
  void: ["ยกเลิก", "bg-slate-100 text-slate-500"],
};

export const KIND_LABEL: Record<string, string> = { dorm: "หอพัก", apartment: "อพาร์ตเมนต์", condo: "คอนโด", house: "บ้าน" };

export const MODE_LABEL: Record<string, string> = {
  none: "ไม่เก็บ",
  direct: "มิเตอร์ตรง (ผู้เช่าจ่ายเอง)",
  master: "มิเตอร์รวม (จดมิเตอร์ย่อย)",
  flat: "เหมาจ่าย",
};

export function Badge({ map, value }: { map: Record<string, [string, string]>; value: string }) {
  const [label, cls] = map[value] ?? [value, "bg-slate-100"];
  return <span className={`rounded px-2 py-0.5 text-xs font-medium ${cls}`}>{label}</span>;
}

export async function listProperties() {
  return must(await db().from("properties").select("id, name, kind").order("created_at")) as { id: string; name: string; kind: string }[];
}

export function currentPeriod() {
  return new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 7);
}

/** ฟอร์ม GET เลือกทรัพย์สินและเดือน */
export function PropertyPeriodPicker({
  properties,
  property,
  period,
  allowAll = false,
}: {
  properties: { id: string; name: string }[];
  property: string;
  period?: string;
  allowAll?: boolean;
}) {
  return (
    <form className="flex flex-wrap items-end gap-3">
      <div>
        <label className="label">ทรัพย์สิน</label>
        <select name="property" defaultValue={property} className="input">
          {allowAll && <option value="">ทั้งหมด</option>}
          {properties.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
      </div>
      {period !== undefined && (
        <div>
          <label className="label">เดือน</label>
          <input type="month" name="period" defaultValue={period} className="input" />
        </div>
      )}
      <button className="btn-light">แสดง</button>
    </form>
  );
}
