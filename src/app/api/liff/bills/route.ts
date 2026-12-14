import { outstanding } from "@/lib/billing";
import { db } from "@/lib/server/db";
import { liffTenant } from "@/lib/server/liff-auth";

// รายการบิลของผู้เช่า (หน้า LIFF)
export async function POST(req: Request) {
  const auth = await liffTenant(req);
  if (auth instanceof Response) return auth;
  const { tenant } = auth;
  if (!tenant) return Response.json({ registered: false, invoices: [] });
  const { data } = await db()
    .from("invoices")
    .select("id, period, due_date, subtotal, late_fee, late_fee_waived, paid_amount, status, leases!inner(tenant_id, units(number))")
    .eq("leases.tenant_id", tenant.id)
    .neq("status", "void")
    .order("period", { ascending: false })
    .limit(24);
  const invoices = (data ?? []).map((i) => ({
    id: i.id,
    period: i.period,
    due_date: i.due_date,
    status: i.status,
    unit: (i.leases as unknown as { units: { number: string } }).units.number,
    outstanding: outstanding(i),
  }));
  return Response.json({ registered: true, name: tenant.full_name, invoices });
}
