"use client";
import { useEffect, useState } from "react";
import { useLiff } from "../use-liff";
import { BackToMenu } from "../not-ready";

type Inv = { id: string; period: string; due_date: string; status: string; unit: string; outstanding: number };
const STATUS: Record<string, string> = { unpaid: "รอชำระ", partial: "ชำระบางส่วน", paid: "ชำระแล้ว" };

export default function BillsPage() {
  const liff = useLiff();
  const [data, setData] = useState<{ registered: boolean; invoices: Inv[] } | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    if (!liff.ready) return;
    fetch("/api/liff/bills", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idToken: liff.idToken }) })
      .then((r) => r.json())
      .then(setData);
  }, [liff]);

  if (!liff.ready) return <p className="text-sm text-slate-500">{liff.error ?? "กำลังเชื่อมต่อ LINE…"}</p>;
  if (!data) return <p className="text-sm text-slate-500">กำลังโหลดบิล…</p>;
  if (!data.registered) return <p className="card text-sm">ยังไม่ได้ลงทะเบียน <a className="text-emerald-700 underline" href="/liff/register">ลงทะเบียน</a></p>;

  return (
    <div className="space-y-3">
      <BackToMenu />
      <h1 className="text-lg font-semibold">บิลของฉัน</h1>
      {data.invoices.map((i) => (
        <div key={i.id} className="card space-y-2">
          <div className="flex justify-between text-sm">
            <span>ห้อง {i.unit} · {i.period}</span>
            <span className={i.status === "paid" ? "text-emerald-700" : "text-amber-700"}>{STATUS[i.status] ?? i.status}</span>
          </div>
          {i.outstanding > 0 && (
            <>
              <p className="text-xl font-semibold">{i.outstanding.toLocaleString("th-TH")} บาท</p>
              <p className="text-xs text-slate-500">ครบกำหนด {i.due_date}</p>
              {open === i.id ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/api/qr/${i.id}?v=${i.outstanding}`} alt="QR PromptPay" className="mx-auto w-64" />
              ) : (
                <button className="btn w-full" onClick={() => setOpen(i.id)}>แสดง QR ชำระเงิน</button>
              )}
              <p className="text-xs text-slate-500">โอนแล้วส่งรูปสลิปในแชท LINE ระบบจะตรวจให้อัตโนมัติ</p>
            </>
          )}
        </div>
      ))}
      {data.invoices.length === 0 && <p className="text-sm text-slate-500">ยังไม่มีบิล</p>}
      <a href="/liff/history" className="block text-center text-sm text-emerald-700">ดูรายละเอียดและประวัติการชำระทั้งหมด</a>
    </div>
  );
}
