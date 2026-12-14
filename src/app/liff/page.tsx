"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

// หน้า Endpoint URL ของ LIFF: ลิงก์ https://liff.line.me/<LIFF_ID>/register จะเปิดหน้านี้ก่อน
// พร้อม ?liff.state=/register แล้ว liff.init() จะพาไปหน้าปลายทางให้เอง
export default function LiffEntry() {
  const liffId = process.env.NEXT_PUBLIC_LIFF_ID;
  const [error, setError] = useState<string | null>(liffId ? null : "ยังไม่ได้ตั้ง NEXT_PUBLIC_LIFF_ID");
  const [showMenu, setShowMenu] = useState(false);

  useEffect(() => {
    if (!liffId) return;
    import("@line/liff")
      .then(({ default: liff }) => liff.init({ liffId }))
      // มี liff.state = SDK กำลังพาไปหน้าปลายทาง ไม่ต้องแสดงเมนู
      .then(() => setShowMenu(!new URLSearchParams(window.location.search).has("liff.state")))
      .catch((e) => setError(String(e?.message ?? e)));
  }, [liffId]);

  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!showMenu) return <p className="text-sm text-slate-500">กำลังเปิด…</p>;
  return (
    <div className="card space-y-3">
      <h1 className="text-lg font-semibold">เมนูผู้เช่า</h1>
      <Link href="/liff/bills" className="btn w-full">บิลและชำระเงิน</Link>
      <Link href="/liff/history" className="btn-light w-full py-2">ประวัติบิล</Link>
      <Link href="/liff/contract" className="btn-light w-full py-2">สัญญาเช่าและเงินประกัน</Link>
      <Link href="/liff/register" className="btn-light w-full py-2">ลงทะเบียนห้อง</Link>
    </div>
  );
}
