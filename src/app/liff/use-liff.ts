"use client";
import { useEffect, useState } from "react";

type LiffState = { ready: false; error?: string } | { ready: true; idToken: string; name: string };

/** เริ่ม LIFF และล็อกอินด้วย LINE (เปิดนอก LINE ก็ใช้ได้ จะพาไปหน้าล็อกอิน LINE) */
export function useLiff(): LiffState {
  const liffId = process.env.NEXT_PUBLIC_LIFF_ID;
  const [state, setState] = useState<LiffState>(
    liffId ? { ready: false } : { ready: false, error: "ยังไม่ได้ตั้ง NEXT_PUBLIC_LIFF_ID" },
  );
  useEffect(() => {
    if (!liffId) return;
    (async () => {
      const liff = (await import("@line/liff")).default;
      await liff.init({ liffId });
      if (!liff.isLoggedIn()) {
        liff.login({ redirectUri: window.location.href });
        return;
      }
      // LIFF เก็บ ID token ไว้ข้ามการเปิด ถ้าหมดอายุให้ล็อกอินใหม่
      const decoded = liff.getDecodedIDToken();
      if (decoded?.exp && decoded.exp * 1000 < Date.now() + 60_000) {
        liff.logout();
        liff.login({ redirectUri: window.location.href });
        return;
      }
      const idToken = liff.getIDToken();
      const profile = await liff.getProfile();
      if (!idToken) throw new Error("ไม่ได้รับ ID token กรุณาเปิดสิทธิ์ openid ใน LIFF");
      setState({ ready: true, idToken, name: profile.displayName });
    })().catch((e) => setState({ ready: false, error: String(e?.message ?? e) }));
  }, [liffId]);
  return state;
}
