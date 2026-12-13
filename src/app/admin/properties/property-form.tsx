import { KIND_LABEL, MODE_LABEL } from "../ui";

type P = Record<string, unknown>;

function Num({ name, label, p, step = "0.01", def = 0 }: { name: string; label: string; p?: P; step?: string; def?: number | "" }) {
  return (
    <div>
      <label className="label">{label}</label>
      <input name={name} type="number" step={step} min="0" defaultValue={(p?.[name] as number) ?? def} className="input" />
    </div>
  );
}

function Utility({ kind, label, p }: { kind: "water" | "electric"; label: string; p?: P }) {
  return (
    <fieldset className="grid gap-3 rounded-md border border-slate-200 p-3 sm:grid-cols-3">
      <legend className="px-1 text-sm font-medium">{label}</legend>
      <div>
        <label className="label">วิธีเก็บ</label>
        <select name={`${kind}_mode`} defaultValue={(p?.[`${kind}_mode`] as string) ?? "master"} className="input">
          {Object.entries(MODE_LABEL).map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </select>
      </div>
      <Num name={`${kind}_rate`} label="อัตรา (บาท/หน่วย หรือ บาท/เดือนถ้าเหมา)" p={p} />
      <Num name={`${kind}_min_charge`} label="ขั้นต่ำต่อเดือน (มิเตอร์รวม)" p={p} />
    </fieldset>
  );
}

export function PropertyForm({
  action,
  p,
  reminderOffsets = "-3, 0, 1, 7",
  reminderHour = 9,
  submitLabel,
}: {
  action: (f: FormData) => Promise<void>;
  p?: P;
  reminderOffsets?: string;
  reminderHour?: number;
  submitLabel: string;
}) {
  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="sm:col-span-2">
          <label className="label">ชื่อ (เช่น ตึก 1, คอนโด A)</label>
          <input name="name" required defaultValue={(p?.name as string) ?? ""} className="input" />
        </div>
        <div>
          <label className="label">ประเภท</label>
          <select name="kind" defaultValue={(p?.kind as string) ?? "dorm"} className="input">
            {Object.entries(KIND_LABEL).map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-3">
          <label className="label">ที่อยู่</label>
          <input name="address" defaultValue={(p?.address as string) ?? ""} className="input" />
        </div>
      </div>

      <Utility kind="water" label="ค่าน้ำ" p={p} />
      <Utility kind="electric" label="ค่าไฟ" p={p} />

      <div className="grid gap-3 sm:grid-cols-3">
        <Num name="common_fee" label="ค่าส่วนกลางต่อเดือน (0 = ไม่เก็บ)" p={p} />
        <Num name="bill_day" label="วันออกบิล (1-28)" p={p} step="1" def={25} />
        <Num name="due_day" label="วันครบกำหนด (1-28)" p={p} step="1" def={5} />
      </div>

      <fieldset className="grid gap-3 rounded-md border border-slate-200 p-3 sm:grid-cols-2">
        <legend className="px-1 text-sm font-medium">การแจ้งเตือนทาง LINE</legend>
        <div>
          <label className="label">วันที่เตือน เทียบกับวันครบกำหนด (ลบ = ก่อน, 0 = วันครบกำหนด, บวก = หลัง)</label>
          <input name="reminder_offsets" defaultValue={reminderOffsets} className="input" placeholder="-3, 0, 1, 7" />
        </div>
        <div>
          <label className="label">เวลาส่ง (ชั่วโมง 0-23)</label>
          <input name="reminder_hour" type="number" min="0" max="23" defaultValue={reminderHour} className="input" />
        </div>
      </fieldset>

      <fieldset className="grid gap-3 rounded-md border border-slate-200 p-3 sm:grid-cols-5">
        <legend className="px-1 text-sm font-medium">ค่าปรับชำระล่าช้า</legend>
        <label className="flex items-center gap-2 text-sm sm:col-span-5">
          <input type="checkbox" name="late_fee_enabled" defaultChecked={Boolean(p?.late_fee_enabled)} /> เปิดใช้ค่าปรับ
        </label>
        <Num name="late_fee_grace_days" label="ผ่อนผัน (วัน)" p={p} step="1" />
        <Num name="late_fee_flat" label="ค่าปรับเหมา (บาท)" p={p} />
        <Num name="late_fee_per_day" label="ค่าปรับต่อวัน (บาท)" p={p} />
        <Num name="late_fee_cap" label="เพดาน (เว้นว่าง = ไม่จำกัด)" p={p} def="" />
      </fieldset>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label">PromptPay รับเงิน (เบอร์โทร / เลขบัตร / เลขนิติบุคคล)</label>
          <input name="promptpay_id" required defaultValue={(p?.promptpay_id as string) ?? ""} className="input" />
        </div>
        <div>
          <label className="label">ชื่อบัญชี</label>
          <input name="promptpay_name" defaultValue={(p?.promptpay_name as string) ?? ""} className="input" />
        </div>
      </div>
      <button className="btn">{submitLabel}</button>
    </form>
  );
}
