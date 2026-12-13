import { outstanding } from "@/lib/billing";
import { requireAdmin } from "@/lib/server/auth";
import { db, must } from "@/lib/server/db";
import { approvePayment, rejectPayment } from "../actions";
import { baht } from "../ui";

type P = {
  id: string;
  amount: number;
  trans_ref: string | null;
  trans_at: string | null;
  review_reason: string | null;
  slip_path: string | null;
  invoice_id: string | null;
  tenant_id: string | null;
  created_at: string;
  tenants: { full_name: string } | null;
};

export default async function PaymentsPage() {
  await requireAdmin();
  const list = must(
    await db()
      .from("payments")
      .select("id, amount, trans_ref, trans_at, review_reason, slip_path, invoice_id, tenant_id, created_at, tenants(full_name)")
      .eq("status", "review")
      .order("created_at"),
  ) as unknown as P[];

  const tenantIds = [...new Set(list.map((p) => p.tenant_id).filter(Boolean))] as string[];
  const invs = tenantIds.length
    ? (must(
        await db()
          .from("invoices")
          .select("id, period, subtotal, late_fee, late_fee_waived, paid_amount, leases!inner(tenant_id, units(number))")
          .in("leases.tenant_id", tenantIds)
          .in("status", ["unpaid", "partial"]),
      ) as unknown as {
        id: string;
        period: string;
        subtotal: number;
        late_fee: number;
        late_fee_waived: boolean;
        paid_amount: number;
        leases: { tenant_id: string; units: { number: string } };
      }[])
    : [];

  const urls = new Map<string, string>();
  const withSlip = list.filter((p) => p.slip_path);
  if (withSlip.length) {
    const { data } = await db().storage.from("slips").createSignedUrls(withSlip.map((p) => p.slip_path!), 600);
    data?.forEach((d, i) => d.signedUrl && urls.set(withSlip[i].id, d.signedUrl));
  }

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">สลิปรอตรวจ ({list.length})</h1>
      {list.length === 0 && <p className="text-sm text-slate-500">ไม่มีสลิปรอตรวจ สลิปที่ตรวจผ่านอัตโนมัติจะถูกบันทึกเข้าบิลทันที</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        {list.map((p) => {
          const options = invs.filter((i) => i.leases.tenant_id === p.tenant_id);
          return (
            <div key={p.id} className="card flex gap-4">
              {urls.get(p.id) && (
                <a href={urls.get(p.id)} target="_blank" rel="noreferrer" className="shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={urls.get(p.id)} alt="สลิป" className="h-48 w-32 rounded object-cover" />
                </a>
              )}
              <div className="flex-1 space-y-2 text-sm">
                <p className="font-medium">{p.tenants?.full_name ?? "-"} · {baht(p.amount)} บาท</p>
                <p className="text-xs text-slate-500">อ้างอิง {p.trans_ref ?? "-"} · {p.trans_at?.slice(0, 16).replace("T", " ") ?? p.created_at.slice(0, 16)}</p>
                <p className="text-amber-700">{p.review_reason}</p>
                <form action={approvePayment.bind(null, p.id)} className="flex gap-2">
                  <select name="invoice_id" defaultValue={p.invoice_id ?? options[0]?.id} className="input" required>
                    {options.map((i) => (
                      <option key={i.id} value={i.id}>ห้อง {i.leases.units.number} {i.period} (ค้าง {baht(outstanding(i))})</option>
                    ))}
                  </select>
                  <button className="btn" disabled={!options.length}>ยืนยัน</button>
                </form>
                <form action={rejectPayment.bind(null, p.id)}><button className="text-xs text-red-700 underline">ปฏิเสธสลิป</button></form>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
