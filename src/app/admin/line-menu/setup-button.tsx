"use client";
import { useActionState } from "react";
import { setupRichMenuAction } from "../actions";

type State = { ok?: string; error?: string };

export function SetupButton() {
  const [state, action, pending] = useActionState<State>(() => setupRichMenuAction(), {});
  return (
    <form action={action} className="space-y-2">
      <button className="btn" disabled={pending}>
        {pending ? "กำลังตั้งเมนู…" : "ตั้งเมนูผู้เช่าใน LINE OA"}
      </button>
      {state.ok && <p className="text-emerald-700">ตั้งเมนูเรียบร้อย ผู้เช่าเปิดแชทใหม่จะเห็นเมนู</p>}
      {state.error && <p className="text-red-600">{state.error}</p>}
    </form>
  );
}
