import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/server/auth";
import { db, must } from "@/lib/server/db";
import { createUnit, updateProperty } from "../../actions";
import { Badge, baht, UNIT_STATUS } from "../../ui";
import { PropertyForm } from "../property-form";

export default async function PropertyPage({ params }: PageProps<"/admin/properties/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const [{ data: p }, unitsRes, rulesRes] = await Promise.all([
    db().from("properties").select("*").eq("id", id).maybeSingle(),
    db().from("units").select("id, floor, number, base_rent, status").eq("property_id", id).order("number"),
    db().from("reminder_rules").select("offset_days, send_hour").eq("property_id", id).order("offset_days"),
  ]);
  if (!p) notFound();
  const units = must(unitsRes) as { id: string; floor: string | null; number: string; base_rent: number; status: string }[];
  const rules = must(rulesRes) as {
    offset_days: number;
    send_hour: number;
  }[];

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">{p.name}</h1>

      <section className="card space-y-3">
        <h2 className="font-medium">ห้อง ({units.length})</h2>
        <p className="text-xs text-slate-500">กดที่ห้องเพื่อสร้างสัญญาเช่าและรับรหัสเชิญส่งให้ผู้เช่าลงทะเบียนผ่าน LINE</p>
        <table className="table">
          <thead>
            <tr><th>ห้อง</th><th>ชั้น</th><th>ราคาตั้งต้น</th><th>สถานะ</th><th>สัญญา / ผู้เช่า</th></tr>
          </thead>
          <tbody>
            {units.map((u) => (
              <tr key={u.id}>
                <td><Link className="text-emerald-700 underline" href={`/admin/units/${u.id}`}>{u.number}</Link></td>
                <td>{u.floor ?? "-"}</td>
                <td>{baht(u.base_rent)}</td>
                <td><Badge map={UNIT_STATUS} value={u.status} /></td>
                <td>
                  <Link className={u.status === "vacant" ? "btn !px-3 !py-1" : "btn-light"} href={`/admin/units/${u.id}`}>
                    {u.status === "vacant" ? "+ สร้างสัญญา" : u.status === "reserved" ? "ดูรหัสเชิญ" : "จัดการ"}
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <form action={createUnit.bind(null, id)} className="flex flex-wrap items-end gap-2">
          <div><label className="label">เลขห้อง</label><input name="number" required className="input w-28" /></div>
          <div><label className="label">ชั้น</label><input name="floor" className="input w-20" /></div>
          <div><label className="label">ค่าเช่า/เดือน</label><input name="base_rent" type="number" step="0.01" required className="input w-32" /></div>
          <button className="btn">เพิ่มห้อง</button>
        </form>
      </section>

      <details className="card">
        <summary className="cursor-pointer font-medium">ตั้งค่าทรัพย์สิน (ค่าน้ำไฟ การเตือน ค่าปรับ PromptPay)</summary>
        <div className="mt-4">
          <PropertyForm
            action={updateProperty.bind(null, id)}
            p={p}
            reminderOffsets={rules.map((r) => r.offset_days).join(", ")}
            reminderHour={rules[0]?.send_hour ?? 9}
            submitLabel="บันทึกการตั้งค่า"
          />
        </div>
      </details>
    </div>
  );
}
