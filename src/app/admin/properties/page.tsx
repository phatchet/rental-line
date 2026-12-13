import Link from "next/link";
import { requireAdmin } from "@/lib/server/auth";
import { db, must } from "@/lib/server/db";
import { createProperty } from "../actions";
import { KIND_LABEL } from "../ui";
import { PropertyForm } from "./property-form";

export default async function PropertiesPage() {
  await requireAdmin();
  const props = must(await db().from("properties").select("id, name, kind, units(status)").order("created_at")) as {
    id: string;
    name: string;
    kind: string;
    units: { status: string }[];
  }[];
  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">ทรัพย์สิน</h1>
      <div className="grid gap-3 sm:grid-cols-3">
        {props.map((p) => (
          <Link key={p.id} href={`/admin/properties/${p.id}`} className="card hover:border-emerald-400">
            <p className="font-medium">{p.name}</p>
            <p className="text-sm text-slate-500">
              {KIND_LABEL[p.kind]} · {p.units.length} ห้อง · ว่าง {p.units.filter((u) => u.status === "vacant").length}
            </p>
          </Link>
        ))}
        {props.length === 0 && <p className="text-sm text-slate-500">ยังไม่มีทรัพย์สิน เพิ่มด้านล่างได้เลย</p>}
      </div>
      <details className="card">
        <summary className="cursor-pointer font-medium">+ เพิ่มทรัพย์สิน</summary>
        <div className="mt-4">
          <PropertyForm action={createProperty} submitLabel="บันทึก" />
        </div>
      </details>
    </div>
  );
}
