import { previousPeriod, thaiPeriod } from "@/lib/billing";
import { requireAdmin } from "@/lib/server/auth";
import { db, must } from "@/lib/server/db";
import { saveMasterBill, saveMeterReadings } from "../actions";
import { baht, currentPeriod, listProperties, PropertyPeriodPicker } from "../ui";

export default async function MetersPage({ searchParams }: PageProps<"/admin/meters">) {
  await requireAdmin();
  const sp = await searchParams;
  const properties = await listProperties();
  if (!properties.length) return <p className="text-sm text-slate-500">ยังไม่มีทรัพย์สิน</p>;
  const propertyId = String(sp.property ?? properties[0].id);
  const period = String(sp.period ?? currentPeriod());
  const prev = previousPeriod(period);

  const [pRes, unitsRes, mastersRes] = await Promise.all([
    db().from("properties").select("water_mode, electric_mode, water_rate, electric_rate").eq("id", propertyId).single(),
    db().from("units").select("id, number").eq("property_id", propertyId).order("number"),
    db().from("master_utility_bills").select("kind, units_used, amount").eq("property_id", propertyId).eq("period", period),
  ]);
  const p = must(pRes) as {
    water_mode: string;
    electric_mode: string;
    water_rate: number;
    electric_rate: number;
  };
  const kinds = (["water", "electric"] as const).filter((k) => (k === "water" ? p.water_mode : p.electric_mode) === "master");
  const units = must(unitsRes) as { id: string; number: string }[];
  const readings = units.length
    ? (must(
        await db().from("meter_readings").select("unit_id, period, kind, reading").in("unit_id", units.map((u) => u.id)).in("period", [prev, period]),
      ) as { unit_id: string; period: string; kind: string; reading: number }[])
    : [];
  const get = (u: string, k: string, per: string) => readings.find((r) => r.unit_id === u && r.kind === k && r.period === per)?.reading;
  const masters = must(mastersRes) as {
    kind: string;
    units_used: number | null;
    amount: number;
  }[];

  // ยอดที่เก็บจากห้อง เทียบกับบิลรวมจริง
  const collected = (k: "water" | "electric") =>
    units.reduce((t, u) => {
      const a = get(u.id, k, prev), b = get(u.id, k, period);
      return a != null && b != null ? t + (b - a) * Number(k === "water" ? p.water_rate : p.electric_rate) : t;
    }, 0);
  const label = { water: "น้ำ", electric: "ไฟ" } as const;

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">จดมิเตอร์ {thaiPeriod(period)}</h1>
      <PropertyPeriodPicker properties={properties} property={propertyId} period={period} />
      {sp.saved && <p className="text-sm text-emerald-700">บันทึกแล้ว</p>}

      {kinds.length === 0 ? (
        <p className="card text-sm text-slate-600">ทรัพย์สินนี้ไม่ได้ใช้มิเตอร์รวม จึงไม่ต้องจดมิเตอร์</p>
      ) : (
        <form action={saveMeterReadings.bind(null, propertyId, period)} className="card space-y-3 overflow-x-auto">
          <p className="text-xs text-slate-500">เลขก่อนหน้า = เลขที่จดเดือน {thaiPeriod(prev)} (กรอกครั้งแรกตอนเริ่มใช้ระบบ)</p>
          <table className="table">
            <thead>
              <tr>
                <th>ห้อง</th>
                {kinds.map((k) => [
                  <th key={k + "p"}>{label[k]} ก่อนหน้า</th>,
                  <th key={k + "c"}>{label[k]} เดือนนี้</th>,
                ])}
              </tr>
            </thead>
            <tbody>
              {units.map((u) => (
                <tr key={u.id}>
                  <td className="font-medium">{u.number}</td>
                  {kinds.map((k) => [
                    <td key={k + "p"}><input name={`${k}:${u.id}:prev`} type="number" step="0.01" defaultValue={get(u.id, k, prev)} className="input w-28" /></td>,
                    <td key={k + "c"}><input name={`${k}:${u.id}:curr`} type="number" step="0.01" defaultValue={get(u.id, k, period)} className="input w-28" /></td>,
                  ])}
                </tr>
              ))}
            </tbody>
          </table>
          <button className="btn">บันทึกเลขมิเตอร์</button>
        </form>
      )}

      {kinds.length > 0 && (
        <section className="card space-y-3">
          <h2 className="font-medium">บิลรวมจากการไฟฟ้า/ประปา (ไม่บังคับ ใช้ดูส่วนต่างและค่าส่วนกลาง)</h2>
          <form action={saveMasterBill.bind(null, propertyId, period)} className="grid gap-3 sm:grid-cols-4">
            {kinds.map((k) => {
              const m = masters.find((x) => x.kind === k);
              return [
                <div key={k + "u"}><label className="label">{label[k]}: หน่วยรวม</label><input name={`${k}_units`} type="number" step="0.01" defaultValue={m?.units_used ?? ""} className="input" /></div>,
                <div key={k + "a"}><label className="label">{label[k]}: ยอดที่จ่ายจริง (บาท)</label><input name={`${k}_amount`} type="number" step="0.01" defaultValue={m?.amount ?? ""} className="input" /></div>,
              ];
            })}
            <button className="btn sm:col-span-4 sm:w-fit">บันทึกบิลรวม</button>
          </form>
          <ul className="text-sm">
            {kinds.map((k) => {
              const m = masters.find((x) => x.kind === k);
              const c = collected(k);
              return (
                <li key={k}>
                  {label[k]}: เก็บจากห้อง {baht(c)} บาท
                  {m && <> · จ่ายจริง {baht(m.amount)} บาท · ส่วนต่าง <b className={c - m.amount < 0 ? "text-red-700" : "text-emerald-700"}>{baht(c - m.amount)}</b> บาท</>}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
