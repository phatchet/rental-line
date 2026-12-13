"use client";
import { useActionState } from "react";
import { login } from "./actions";

export default function LoginPage() {
  const [state, action, pending] = useActionState(login, {});
  return (
    <main className="mx-auto mt-24 w-full max-w-sm px-4">
      <form action={action} className="card space-y-4">
        <h1 className="text-lg font-semibold">เข้าสู่ระบบหลังบ้าน</h1>
        <div>
          <label className="label" htmlFor="password">รหัสผ่าน</label>
          <input id="password" name="password" type="password" className="input" required autoFocus />
        </div>
        {state.error && <p className="text-sm text-red-600">{state.error}</p>}
        <button className="btn w-full" disabled={pending}>เข้าสู่ระบบ</button>
      </form>
    </main>
  );
}
