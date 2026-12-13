import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/server/auth";
import { appUrl, db, must } from "@/lib/server/db";
import { createLease, endLease, updateUnit } from "../../actions";
import { Badge, baht, UNIT_STATUS } from "../../ui";

export default async function UnitPage({ params }: PageProps<"/admin/units/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const [{ data: u }, leasesRes] = await Promise.all([
    db().from("units").select("*, properties(name)").eq("id", id).maybeSingle(),
    db()
      .from("leases")
      .select("id, invite_code, monthly_rent, deposit, start_date, end_date, status, tenants(full_name, phone, line_display_name)")
      .eq("unit_id", id)
      .order("created_at", { ascending: false }),
  ]);
  if (!u) notFound();
  const leases = must(leasesRes) as unknown as {
    id: string;
    invite_code: string;
    monthly_rent: number;
    deposit: number;
    start_date: string;
    end_date: string | null;
    status: string;
    tenants: { full_name: string; phone: string; line_display_name: string } | null;
  }[];
  const open = leases.find((l) => l.status !== "ended");
  const liffId = process.env.NEXT_PUBLIC_LIFF_ID;
  const registerUrl = (code: string) =>
    liffId ? `https://liff.line.me/${liffId}/register?code=${code}` : appUrl(`/liff/register?code=${code}`);

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">
        {(u.properties as { name: string }).name} · ห้อง {u.number} <Badge map={UNIT_STATUS} value={u.status} />
      </h1>

      {open ? (
        <section className="card space-y-2">
          <h2 className="font-medium">สัญญาปัจจุบัน</h2>
          <p className="text-sm">
            ค่าเช่า {baht(open.monthly_rent)} บาท/เดือน · เงินประกัน {baht(open.deposit)} · เริ่ม {open.start_date}
            {open.end_date ? ` ถึง ${open.end_date}` : ""}
          </p>
          {open.tenants ? (
            <p className="text-sm">ผู้เช่า: {open.tenants.full_name} ({open.tenants.phone}) · LINE: {open.tenants.line_display_name}</p>
          ) : (
            <div className="rounded-md bg-amber-50 p-3 text-sm">
              <p>รอผู้เช่าลงทะเบียน ส่งลิงก์นี้ให้ผู้เช่า (หรือให้แอด LINE OA แล้วกรอกรหัส)</p>
              <p className="mt-1 font-mono text-base font-semibold">{open.invite_code}</p>
              <p className="break-all text-xs text-slate-600">{registerUrl(open.invite_code)}</p>
            </div>
          )}
          <form action={endLease.bind(null, open.id, id)}>
            <button className="btn-light text-red-700">สิ้นสุดสัญญา / ย้ายออก</button>
          </form>
        </section>
      ) : (
        <section className="card space-y-3">
          <h2 className="font-medium">สร้างสัญญาเช่าใหม่</h2>
          <form action={createLease.bind(null, id)} className="grid gap-3 sm:grid-cols-4">
            <div><label className="label">ค่าเช่า/เดือน</label><input name="monthly_rent" type="number" step="0.01" defaultValue={u.base_rent} required className="input" /></div>
            <div><label className="label">เงินประกัน</label><input name="deposit" type="number" step="0.01" defaultValue={0} className="input" /></div>
            <div><label className="label">วันเริ่ม</label><input name="start_date" type="date" required className="input" /></div>
            <div><label className="label">วันสิ้นสุด</label><input name="end_date" type="date" className="input" /></div>
            <button className="btn sm:col-span-4 sm:w-fit">สร้างสัญญาและรหัสเชิญ</button>
          </form>
        </section>
      )}

      <details className="card">
        <summary className="cursor-pointer font-medium">แก้ไขข้อมูลห้อง</summary>
        <form action={updateUnit.bind(null, id)} className="mt-4 grid gap-3 sm:grid-cols-4">
          <div><label className="label">เลขห้อง</label><input name="number" defaultValue={u.number} className="input" /></div>
          <div><label className="label">ชั้น</label><input name="floor" defaultValue={u.floor ?? ""} className="input" /></div>
          <div><label className="label">ราคาตั้งต้น</label><input name="base_rent" type="number" step="0.01" defaultValue={u.base_rent} className="input" /></div>
          <div>
            <label className="label">สถานะ</label>
            <select name="status" defaultValue={u.status} className="input">
              {Object.entries(UNIT_STATUS).map(([v, [l]]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>
          <div className="sm:col-span-4"><label className="label">หมายเหตุ</label><input name="note" defaultValue={u.note ?? ""} className="input" /></div>
          <button className="btn sm:w-fit">บันทึก</button>
        </form>
      </details>

      {leases.filter((l) => l.status === "ended").length > 0 && (
        <section className="card">
          <h2 className="mb-2 font-medium">สัญญาที่ผ่านมา</h2>
          <ul className="text-sm text-slate-600">
            {leases.filter((l) => l.status === "ended").map((l) => (
              <li key={l.id}>{l.start_date} – {l.end_date ?? "?"} · {l.tenants?.full_name ?? "-"} · {baht(l.monthly_rent)} บาท</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
