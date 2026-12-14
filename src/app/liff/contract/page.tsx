"use client";
import { BackToMenu, Loading, NotRegistered } from "../not-ready";
import { baht, thaiDate, useTenant } from "../use-tenant";

// ห้องและสัญญาเช่าของผู้เช่า: วันเริ่มสัญญา ค่าเช่า และเงินประกัน
export default function ContractPage() {
  const t = useTenant();
  if (t.status !== "ready") return <Loading message={t.message} error={t.status === "error"} />;
  if (!t.data.registered) return <NotRegistered />;
  const { leases, name, phone } = t.data;

  return (
    <div className="space-y-3">
      <BackToMenu />
      <h1 className="text-lg font-semibold">สัญญาเช่าและเงินประกัน</h1>
      {leases.length === 0 && <p className="card text-sm text-slate-500">ยังไม่มีสัญญาเช่า</p>}
      {leases.map((l) => (
        <div key={l.id} className="card space-y-3">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-base font-semibold">ห้อง {l.unit}</p>
              <p className="text-xs text-slate-500">
                {l.property}
                {l.floor ? ` · ชั้น ${l.floor}` : ""}
              </p>
            </div>
            <span className={`rounded-full px-2 py-0.5 text-xs ${l.status === "active" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
              {l.status === "active" ? "เช่าอยู่" : "สิ้นสุดแล้ว"}
            </span>
          </div>
          <dl className="grid grid-cols-2 gap-y-2 text-sm">
            <dt className="text-slate-500">วันเริ่มสัญญา</dt>
            <dd className="text-right font-medium">{thaiDate(l.start_date)}</dd>
            <dt className="text-slate-500">วันสิ้นสุดสัญญา</dt>
            <dd className="text-right font-medium">{l.end_date ? thaiDate(l.end_date) : "ไม่กำหนด"}</dd>
            <dt className="text-slate-500">ค่าเช่าต่อเดือน</dt>
            <dd className="text-right font-medium">{baht(l.monthly_rent)}</dd>
          </dl>
          <div className="rounded-md bg-emerald-50 p-3">
            <p className="text-xs text-emerald-800">เงินประกัน (มัดจำ) ตามสัญญา</p>
            <p className="text-xl font-semibold text-emerald-900">{baht(l.deposit)}</p>
            <p className="mt-1 text-xs text-emerald-800">จะได้คืนเมื่อสิ้นสุดสัญญา หลังหักค่าเสียหายหรือยอดค้าง (ถ้ามี)</p>
          </div>
          {l.address && <p className="text-xs text-slate-500">ที่อยู่: {l.address}</p>}
        </div>
      ))}
      <div className="card text-sm">
        <p className="text-xs text-slate-500">ข้อมูลผู้เช่า</p>
        <p>{name ?? "-"}</p>
        <p className="text-slate-600">{phone ?? "-"}</p>
        <p className="mt-2 text-xs text-slate-500">ถ้าข้อมูลไม่ถูกต้อง แจ้งเจ้าของในแชท LINE ได้เลย</p>
      </div>
    </div>
  );
}
