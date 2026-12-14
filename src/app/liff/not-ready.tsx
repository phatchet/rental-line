import Link from "next/link";

export function Loading({ message, error }: { message: string; error?: boolean }) {
  return <p className={`text-sm ${error ? "text-red-600" : "text-slate-500"}`}>{message}</p>;
}

export function NotRegistered() {
  return (
    <div className="card space-y-3 text-sm">
      <p>บัญชี LINE นี้ยังไม่ได้ลงทะเบียนเป็นผู้เช่า</p>
      <Link href="/liff/register" className="btn w-full">ลงทะเบียนด้วยรหัสเชิญ</Link>
    </div>
  );
}

export function BackToMenu() {
  return (
    <Link href="/liff" className="text-sm text-emerald-700">
      ← เมนูผู้เช่า
    </Link>
  );
}
