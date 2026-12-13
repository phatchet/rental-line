"use client";
import { useState } from "react";
import { useLiff } from "../use-liff";

export default function RegisterPage() {
  const liff = useLiff();
  const [status, setStatus] = useState<{ ok?: string; error?: string; pending?: boolean }>({});

  if (!liff.ready) return <p className="text-sm text-slate-500">{liff.error ?? "กำลังเชื่อมต่อ LINE…"}</p>;
  if (status.ok) {
    return (
      <div className="card space-y-2 text-center">
        <p className="text-lg font-semibold text-emerald-700">ลงทะเบียนสำเร็จ</p>
        <p className="text-sm">ห้อง {status.ok} บิลค่าเช่าจะส่งมาทาง LINE ทุกเดือน</p>
      </div>
    );
  }

  async function submit(form: FormData) {
    if (!liff.ready) return;
    setStatus({ pending: true });
    const res = await fetch("/api/liff/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        idToken: liff.idToken,
        inviteCode: form.get("inviteCode"),
        fullName: form.get("fullName"),
        phone: form.get("phone"),
        acceptPrivacy: form.get("acceptPrivacy") === "on",
      }),
    });
    const json = await res.json();
    setStatus(res.ok ? { ok: json.unit } : { error: json.error ?? "ลงทะเบียนไม่สำเร็จ" });
  }

  const code = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("code") ?? "" : "";

  return (
    <form action={submit} className="card space-y-4">
      <h1 className="text-lg font-semibold">ลงทะเบียนผู้เช่า</h1>
      <p className="text-sm text-slate-500">สวัสดีคุณ {liff.name}</p>
      <div>
        <label className="label">รหัสเชิญจากเจ้าของ</label>
        <input name="inviteCode" defaultValue={code} required className="input font-mono uppercase" />
      </div>
      <div>
        <label className="label">ชื่อ-นามสกุล</label>
        <input name="fullName" required className="input" />
      </div>
      <div>
        <label className="label">เบอร์โทรศัพท์</label>
        <input name="phone" inputMode="tel" pattern="0[0-9]{8,9}" required className="input" />
      </div>
      <label className="flex gap-2 text-xs text-slate-600">
        <input type="checkbox" name="acceptPrivacy" required />
        <span>
          ยินยอมให้เก็บชื่อ เบอร์โทร และบัญชี LINE เพื่อใช้ทำสัญญาเช่า ออกบิล และติดต่อเรื่องค่าเช่าเท่านั้น
          ข้อมูลจะถูกลบเมื่อสิ้นสุดสัญญาและคืนเงินประกันแล้ว
        </span>
      </label>
      {status.error && <p className="text-sm text-red-600">{status.error}</p>}
      <button className="btn w-full" disabled={status.pending}>ลงทะเบียน</button>
    </form>
  );
}
