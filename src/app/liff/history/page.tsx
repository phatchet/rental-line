"use client";
import { useState } from "react";
import { BackToMenu, Loading, NotRegistered } from "../not-ready";
import { baht, METHOD, STATUS, thaiDate, thaiMonth, useTenant } from "../use-tenant";

// ประวัติบิลทั้งหมด: ยอดแต่ละเดือน รายการในบิล และวันที่/วิธีชำระ
export default function HistoryPage() {
  const t = useTenant();
  const [open, setOpen] = useState<string | null>(null);
  if (t.status !== "ready") return <Loading message={t.message} error={t.status === "error"} />;
  if (!t.data.registered) return <NotRegistered />;
  const { invoices } = t.data;
  const paidTotal = invoices.reduce((s, i) => s + i.paid_amount, 0);

  return (
    <div className="space-y-3">
      <BackToMenu />
      <h1 className="text-lg font-semibold">ประวัติบิล</h1>
      {invoices.length > 0 && (
        <p className="text-xs text-slate-500">
          {invoices.length} บิล · ชำระแล้วรวม {baht(paidTotal)}
        </p>
      )}
      {invoices.length === 0 && <p className="card text-sm text-slate-500">ยังไม่มีบิล</p>}
      {invoices.map((i) => (
        <div key={i.id} className="card space-y-2">
          <button className="flex w-full items-center justify-between text-left" onClick={() => setOpen(open === i.id ? null : i.id)}>
            <div>
              <p className="font-medium">{thaiMonth(i.period)}</p>
              <p className="text-xs text-slate-500">ห้อง {i.unit} · ครบกำหนด {thaiDate(i.due_date)}</p>
            </div>
            <div className="text-right">
              <p className="font-semibold">{baht(i.total)}</p>
              <p className={`text-xs ${i.status === "paid" ? "text-emerald-700" : "text-amber-700"}`}>{STATUS[i.status] ?? i.status}</p>
            </div>
          </button>
          {open === i.id && (
            <div className="space-y-2 border-t border-slate-100 pt-2 text-sm">
              {i.items.map((it, k) => (
                <div key={k} className="flex justify-between gap-2">
                  <span className="text-slate-600">{it.description}</span>
                  <span>{baht(it.amount)}</span>
                </div>
              ))}
              {i.late_fee > 0 && (
                <div className="flex justify-between">
                  <span className="text-slate-600">ค่าปรับชำระล่าช้า</span>
                  <span>{baht(i.late_fee)}</span>
                </div>
              )}
              {i.payments.map((p, k) => (
                <div key={k} className="flex justify-between text-emerald-700">
                  <span>
                    ชำระ {thaiDate(p.at)} · {METHOD[p.method] ?? p.method}
                  </span>
                  <span>{baht(p.amount)}</span>
                </div>
              ))}
              {i.outstanding > 0 && (
                <div className="flex justify-between font-medium text-amber-700">
                  <span>คงค้าง</span>
                  <span>{baht(i.outstanding)}</span>
                </div>
              )}
              {i.outstanding > 0 && (
                <a href="/liff/bills" className="btn w-full">
                  ชำระเงิน
                </a>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
