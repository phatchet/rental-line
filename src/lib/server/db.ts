import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;

/** Supabase client ด้วย service role key ใช้ฝั่งเซิร์ฟเวอร์เท่านั้น */
export function db(): SupabaseClient {
  if (!client) {
    const url = supabaseUrl();
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error("ยังไม่ได้ตั้ง SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY");
    client = createClient(url, key, { auth: { persistSession: false } });
  }
  return client;
}

/** SUPABASE_URL ต้องเป็นโดเมนเปล่า เช่น https://xxxx.supabase.co ตัด /rest/v1 หรือ / ท้ายที่ใส่เกินออก */
export function supabaseUrl(): string | undefined {
  const raw = process.env.SUPABASE_URL?.trim();
  if (!raw) return undefined;
  try {
    return new URL(raw).origin;
  } catch {
    return raw;
  }
}

/** โยน error ถ้า query ล้มเหลว คืน data */
export function must<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

export function appUrl(path = ""): string {
  // APP_URL ควรเป็นโดเมนเปล่า เช่น https://rental-line.vercel.app (ตัด /liff ที่ใส่เกินมาออก)
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const base = process.env.APP_URL || (vercel ? `https://${vercel}` : "http://localhost:3000");
  return base.replace(/\/+$/, "").replace(/\/liff$/, "") + path;
}
