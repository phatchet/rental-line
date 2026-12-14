import { outstanding } from "@/lib/billing";
import { db } from "@/lib/server/db";
import { liffTenant } from "@/lib/server/liff-auth";

type LeaseRow = {
  id: string;
  monthly_rent: number;
  deposit: number;
  start_date: string;
  end_date: string | null;
  status: string;
  units: { number: string; floor: string | null; properties: { name: string; address: string | null } };
};

// ข้อมูลของผู้เช่าเองสำหรับหน้า LIFF: สัญญา เงินประกัน ประวัติบิลพร้อมรายการและการชำระ
// ทุกอย่างกรองด้วย tenant ที่ได้จาก ID token ของ LINE เท่านั้น ผู้เช่าเห็นแต่ของตัวเอง
export async function POST(req: Request) {
  const auth = await liffTenant(req);
  if (auth instanceof Response) return auth;
  const { tenant } = auth;
  if (!tenant) return Response.json({ registered: false });

  const [leasesRes, invoicesRes] = await Promise.all([
    db()
      .from("leases")
      .select("id, monthly_rent, deposit, start_date, end_date, status, units(number, floor, properties(name, address))")
      .eq("tenant_id", tenant.id)
      .neq("status", "pending")
      .order("start_date", { ascending: false }),
    db()
      .from("invoices")
      .select(
        "id, period, issue_date, due_date, subtotal, late_fee, late_fee_waived, paid_amount, status, paid_at, leases!inner(tenant_id, units(number)), invoice_items(kind, description, amount), payments(method, amount, trans_at, created_at, status)",
      )
      .eq("leases.tenant_id", tenant.id)
      .neq("status", "void")
      .order("period", { ascending: false })
      .limit(36),
  ]);

  const leases = ((leasesRes.data ?? []) as unknown as LeaseRow[]).map((l) => ({
    id: l.id,
    unit: l.units.number,
    floor: l.units.floor,
    property: l.units.properties.name,
    address: l.units.properties.address,
    monthly_rent: Number(l.monthly_rent),
    deposit: Number(l.deposit),
    start_date: l.start_date,
    end_date: l.end_date,
    status: l.status,
  }));

  const invoices = (invoicesRes.data ?? []).map((i) => {
    const late = i.late_fee_waived ? 0 : Number(i.late_fee);
    return {
      id: i.id,
      period: i.period,
      issue_date: i.issue_date,
      due_date: i.due_date,
      status: i.status,
      unit: (i.leases as unknown as { units: { number: string } }).units.number,
      total: Number(i.subtotal) + late,
      late_fee: late,
      paid_amount: Number(i.paid_amount),
      paid_at: i.paid_at,
      outstanding: outstanding(i),
      items: ((i.invoice_items ?? []) as { description: string; amount: number }[]).map((it) => ({
        description: it.description,
        amount: Number(it.amount),
      })),
      payments: ((i.payments ?? []) as { method: string; amount: number; trans_at: string | null; created_at: string; status: string }[])
        .filter((p) => p.status === "verified")
        .map((p) => ({ method: p.method, amount: Number(p.amount), at: p.trans_at ?? p.created_at })),
    };
  });

  return Response.json({ registered: true, name: tenant.full_name, phone: tenant.phone, leases, invoices });
}
