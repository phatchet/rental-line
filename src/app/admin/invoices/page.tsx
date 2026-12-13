import { outstanding, thaiPeriod } from "@/lib/billing";
import { requireAdmin } from "@/lib/server/auth";
import { db, must } from "@/lib/server/db";
import { generateInvoicesAction, recordCashPayment, sendInvoiceAction, toggleWaiveLateFee, voidInvoice } from "../actions";
import { Badge, baht, currentPeriod, INVOICE_STATUS, listProperties, PropertyPeriodPicker } from "../ui";

type Row = {
  id: string;
  due_date: string;
  subtotal: number;
  late_fee: number;
  late_fee_waived: boolean;
  paid_amount: number;
  status: string;
  invoice_items: { description: string; amount: number }[];
  leases: { units: { number: string }; tenants: { full_name: string } | null };
};

export default async function InvoicesPage({ searchParams }: PageProps<"/admin/invoices">) {
  await requireAdmin();
  const sp = await searchParams;
  const properties = await listProperties();
  if (!properties.length) return <p className="text-sm text-slate-500">ยังไม่มีทรัพย์สิน</p>;
  const propertyId = String(sp.property ?? properties[0].id);
  const period = String(sp.period ?? currentPeriod());

  const rows = must(
    await db()
      .from("invoices")
      .select(
        "id, due_date, subtotal, late_fee, late_fee_waived, paid_amount, status, invoice_items(description, amount), leases!inner(units!inner(number, property_id), tenants(full_name))",
      )
      .eq("period", period)
      .eq("leases.units.property_id", propertyId),
  ) as unknown as Row[];
  rows.sort((a, b) => a.leases.units.number.localeCompare(b.leases.units.number, "th", { numeric: true }));

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">บิล {thaiPeriod(period)}</h1>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <PropertyPeriodPicker properties={properties} property={propertyId} period={period} />
        <form action={generateInvoicesAction.bind(null, propertyId, period)}>
          <button className="btn">ออกบิลเดือนนี้ (ห้องที่ยังไม่มีบิล)</button>
        </form>
      </div>
      {sp.msg && <p className="rounded-md bg-emerald-50 p-3 text-sm">{String(sp.msg)}</p>}
      <p className="text-xs text-slate-500">ระบบออกบิลและส่ง LINE ให้อัตโนมัติทุกวันออกบิล ปุ่มด้านบนใช้ออกบิลเองก่อนกำหนด บิลที่ออกเองจะถูกส่งในรอบ cron ถัดไป หรือกด “ส่ง LINE”</p>

      <div className="card overflow-x-auto">
        <table className="table">
          <thead>
            <tr><th>ห้อง</th><th>ผู้เช่า</th><th>รายการ</th><th>ค่าปรับ</th><th>ค้างชำระ</th><th>สถานะ</th><th>จัดการ</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="font-medium">{r.leases.units.number}</td>
                <td>{r.leases.tenants?.full_name ?? <span className="text-slate-400">ยังไม่ลงทะเบียน</span>}</td>
                <td className="text-xs text-slate-600">
                  {r.invoice_items.map((i, n) => <div key={n}>{i.description}: {baht(i.amount)}</div>)}
                </td>
                <td>
                  {Number(r.late_fee) > 0 ? (
                    <form action={toggleWaiveLateFee.bind(null, r.id, !r.late_fee_waived)}>
                      <span className={r.late_fee_waived ? "line-through" : ""}>{baht(r.late_fee)}</span>{" "}
                      <button className="text-xs text-emerald-700 underline">{r.late_fee_waived ? "คืนค่าปรับ" : "ยกเว้น"}</button>
                    </form>
                  ) : "-"}
                </td>
                <td className="font-medium">{baht(outstanding(r))}</td>
                <td><Badge map={INVOICE_STATUS} value={r.status} /></td>
                <td className="space-y-1">
                  {(r.status === "unpaid" || r.status === "partial") && (
                    <>
                      <form action={sendInvoiceAction.bind(null, r.id)}><button className="btn-light">ส่ง LINE</button></form>
                      <form action={recordCashPayment.bind(null, r.id)} className="flex gap-1">
                        <input name="amount" type="number" step="0.01" defaultValue={outstanding(r)} className="input w-24" />
                        <select name="method" className="input w-24"><option value="cash">เงินสด</option><option value="transfer">โอน</option></select>
                        <button className="btn-light">รับเงิน</button>
                      </form>
                      <form action={voidInvoice.bind(null, r.id)}><button className="text-xs text-red-700 underline">ยกเลิกบิล</button></form>
                    </>
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={7} className="text-slate-500">ยังไม่มีบิลเดือนนี้</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
