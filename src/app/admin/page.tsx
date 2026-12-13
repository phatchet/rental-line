import Link from "next/link";
import { outstanding, previousPeriod, thaiPeriod } from "@/lib/billing";
import { requireAdmin } from "@/lib/server/auth";
import { db, must } from "@/lib/server/db";
import { baht, currentPeriod, listProperties } from "./ui";

const RANGES = [
  ["1", "1 เดือน"],
  ["3", "3 เดือน"],
  ["12", "1 ปี"],
] as const;

export default async function Dashboard({ searchParams }: PageProps<"/admin">) {
  await requireAdmin();
  const sp = await searchParams;
  const propertyId = String(sp.property ?? "");
  const months = Number(sp.range ?? 3);
  const now = currentPeriod();
  const periods = [now];
  while (periods.length < months) periods.unshift(previousPeriod(periods[0]));

  let unitsQ = db().from("units").select("id, number, status, property_id, properties(name)").order("number");
  if (propertyId) unitsQ = unitsQ.eq("property_id", propertyId);
  let invQ = db()
    .from("invoices")
    .select("id, period, subtotal, late_fee, late_fee_waived, paid_amount, status, leases!inner(units!inner(number, property_id))")
    .in("period", periods)
    .neq("status", "void");
  if (propertyId) invQ = invQ.eq("leases.units.property_id", propertyId);
  // ยิงทุก query พร้อมกัน ลดเวลารอ
  const [properties, unitsRes, invRes] = await Promise.all([listProperties(), unitsQ, invQ]);
  const units = must(unitsRes) as unknown as { id: string; number: string; status: string; property_id: string; properties: { name: string } }[];

  const invoices = must(invRes) as unknown as {
    id: string;
    period: string;
    subtotal: number;
    late_fee: number;
    late_fee_waived: boolean;
    paid_amount: number;
    status: string;
    leases: { units: { number: string; property_id: string } };
  }[];

  const thisMonth = invoices.filter((i) => i.period === now);
  const paid = thisMonth.filter((i) => i.status === "paid");
  const unpaid = thisMonth.filter((i) => i.status !== "paid");
  const occupied = units.filter((u) => u.status === "occupied").length;
  const vacant = units.filter((u) => u.status === "vacant").length;

  const series = periods.map((p) => {
    const inv = invoices.filter((i) => i.period === p);
    const billed = inv.reduce((t, i) => t + Number(i.subtotal) + (i.late_fee_waived ? 0 : Number(i.late_fee)), 0);
    const collected = inv.reduce((t, i) => t + Number(i.paid_amount), 0);
    return { period: p, billed, collected };
  });

  const qs = (patch: Record<string, string>) => {
    const q = new URLSearchParams({ property: propertyId, range: String(months), ...patch });
    return `/admin?${q}`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-xl font-semibold">แดชบอร์ด</h1>
        <div className="flex flex-wrap gap-1">
          <Link href={qs({ property: "" })} className={`btn-light ${!propertyId ? "border-emerald-500" : ""}`}>ทั้งหมด</Link>
          {properties.map((p) => (
            <Link key={p.id} href={qs({ property: p.id })} className={`btn-light ${propertyId === p.id ? "border-emerald-500" : ""}`}>
              {p.name}
            </Link>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="ห้องทั้งหมด" value={units.length} sub={`มีผู้เช่า ${occupied} · ว่าง ${vacant}`} />
        <Stat label="อัตราเข้าพัก" value={units.length ? `${Math.round((occupied / units.length) * 100)}%` : "-"} />
        <Stat label={`จ่ายแล้ว ${thaiPeriod(now)}`} value={`${paid.length}/${thisMonth.length}`} sub="ห้อง" />
        <Stat
          label="ยอดค้างเดือนนี้"
          value={baht(unpaid.reduce((t, i) => t + outstanding(i), 0))}
          sub={`${unpaid.length} ห้อง`}
          warn={unpaid.length > 0}
        />
      </div>

      <section className="card space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="mr-auto font-medium">ยอดเรียกเก็บเทียบยอดที่เก็บได้ (บาท)</h2>
          {RANGES.map(([r, l]) => (
            <Link key={r} href={qs({ range: r })} className={`btn-light ${String(months) === r ? "border-emerald-500" : ""}`}>{l}</Link>
          ))}
        </div>
        <BarChart data={series} />
        <p className="text-sm text-slate-600">
          เก็บได้เฉลี่ย {baht(series.reduce((t, s) => t + s.collected, 0) / series.length)} บาท/เดือน ในช่วง {months} เดือน
        </p>
      </section>

      <div className="grid gap-4 sm:grid-cols-2">
        <section className="card">
          <h2 className="mb-2 font-medium">ยังไม่จ่าย {thaiPeriod(now)}</h2>
          {unpaid.length === 0 ? (
            <p className="text-sm text-slate-500">ไม่มี</p>
          ) : (
            <ul className="text-sm">
              {unpaid.map((i) => (
                <li key={i.id} className="flex justify-between border-b border-slate-100 py-1">
                  <span>ห้อง {i.leases.units.number}</span>
                  <span>{baht(outstanding(i))} บาท</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="card">
          <h2 className="mb-2 font-medium">ผังห้อง</h2>
          <div className="flex flex-wrap gap-1.5">
            {units.map((u) => (
              <Link
                key={u.id}
                href={`/admin/units/${u.id}`}
                title={`${u.properties.name} ${u.number}`}
                className={`rounded px-2 py-1 text-xs font-medium ${
                  u.status === "occupied"
                    ? "bg-emerald-100 text-emerald-800"
                    : u.status === "vacant"
                      ? "bg-slate-100 text-slate-700"
                      : u.status === "reserved"
                        ? "bg-amber-100 text-amber-800"
                        : "bg-red-100 text-red-700"
                }`}
              >
                {u.number}
              </Link>
            ))}
          </div>
          <p className="mt-2 text-xs text-slate-500">เขียว = มีผู้เช่า · เทา = ว่าง · เหลือง = จอง · แดง = ซ่อม</p>
        </section>
      </div>
    </div>
  );
}

function Stat({ label, value, sub, warn }: { label: string; value: string | number; sub?: string; warn?: boolean }) {
  return (
    <div className="card">
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`text-2xl font-semibold ${warn ? "text-amber-700" : ""}`}>{value}</p>
      {sub && <p className="text-xs text-slate-500">{sub}</p>}
    </div>
  );
}

function BarChart({ data }: { data: { period: string; billed: number; collected: number }[] }) {
  const W = 720, H = 220, left = 56, bottom = 28, top = 12;
  const max = Math.max(1, ...data.map((d) => Math.max(d.billed, d.collected)));
  const step = (W - left) / data.length;
  const bw = Math.min(28, step / 3);
  const y = (v: number) => top + (H - top - bottom) * (1 - v / max);
  const ticks = [0, 0.5, 1].map((f) => max * f);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="ยอดเรียกเก็บเทียบยอดที่เก็บได้รายเดือน">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={left} x2={W} y1={y(t)} y2={y(t)} stroke="#e2e8f0" />
          <text x={left - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#64748b">{baht(Math.round(t))}</text>
        </g>
      ))}
      {data.map((d, i) => {
        const cx = left + step * i + step / 2;
        return (
          <g key={d.period}>
            <rect x={cx - bw - 1} y={y(d.billed)} width={bw} height={H - bottom - y(d.billed)} fill="#cbd5e1" rx="2">
              <title>{`เรียกเก็บ ${baht(d.billed)}`}</title>
            </rect>
            <rect x={cx + 1} y={y(d.collected)} width={bw} height={H - bottom - y(d.collected)} fill="#059669" rx="2">
              <title>{`เก็บได้ ${baht(d.collected)}`}</title>
            </rect>
            <text x={cx} y={H - 10} textAnchor="middle" fontSize="11" fill="#64748b">{thaiPeriod(d.period)}</text>
          </g>
        );
      })}
      <g fontSize="11" fill="#334155">
        <rect x={W - 170} y={2} width="10" height="10" fill="#cbd5e1" /><text x={W - 156} y={11}>เรียกเก็บ</text>
        <rect x={W - 90} y={2} width="10" height="10" fill="#059669" /><text x={W - 76} y={11}>เก็บได้</text>
      </g>
    </svg>
  );
}
