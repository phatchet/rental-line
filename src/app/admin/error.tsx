"use client";

export default function AdminError({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <div className="card space-y-3 border-red-200">
      <p className="font-medium text-red-700">เกิดข้อผิดพลาด</p>
      <p className="text-sm text-slate-600">{error.message}</p>
      <button className="btn-light" onClick={reset}>ลองใหม่</button>
    </div>
  );
}
