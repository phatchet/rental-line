"use client";

export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="card space-y-3 border-red-200">
      <p className="font-medium text-red-700">เกิดข้อผิดพลาด</p>
      <p className="text-sm text-slate-600">
        ส่วนใหญ่เกิดจากการตั้งค่ายังไม่ครบ เปิด <a className="text-emerald-700 underline" href="/api/health" target="_blank">/api/health</a>{" "}
        เพื่อดูว่าขาดอะไร หรือดูรายละเอียดใน Vercel &gt; Logs
      </p>
      {error.digest && <p className="text-xs text-slate-400">รหัสอ้างอิง: {error.digest}</p>}
      <button className="btn-light" onClick={reset}>ลองใหม่</button>
    </div>
  );
}
