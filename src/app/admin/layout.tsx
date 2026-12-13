import Link from "next/link";
import { Suspense } from "react";
import { logout } from "./actions";

const NAV = [
  ["/admin", "แดชบอร์ด"],
  ["/admin/properties", "ทรัพย์สินและห้อง"],
  ["/admin/meters", "จดมิเตอร์"],
  ["/admin/invoices", "บิล"],
  ["/admin/payments", "สลิปรอตรวจ"],
] as const;

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3">
          <span className="font-semibold text-emerald-700">ห้องเช่า</span>
          {NAV.map(([href, label]) => (
            <Link key={href} href={href} className="text-sm text-slate-600 hover:text-slate-900">
              {label}
            </Link>
          ))}
          <form action={logout} className="ml-auto">
            <button className="text-sm text-slate-500 hover:text-slate-900">ออกจากระบบ</button>
          </form>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        <Suspense fallback={<p className="text-sm text-slate-500">กำลังโหลด…</p>}>{children}</Suspense>
      </main>
    </div>
  );
}
