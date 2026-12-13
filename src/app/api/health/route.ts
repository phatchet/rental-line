import { connection } from "next/server";
import { appUrl, db, supabaseUrl } from "@/lib/server/db";

// ตรวจการตั้งค่าหลัง deploy: เปิด https://<โดเมน>/api/health
// แสดงแค่ว่าตั้งค่าแล้วหรือยัง ไม่แสดงค่าลับ
export async function GET() {
  await connection();
  const has = (k: string) => Boolean(process.env[k]);
  const env = Object.fromEntries(
    [
      "APP_URL",
      "SUPABASE_URL",
      "SUPABASE_SERVICE_ROLE_KEY",
      "ADMIN_PASSWORD",
      "SESSION_SECRET",
      "CRON_SECRET",
      "LINE_CHANNEL_SECRET",
      "LINE_CHANNEL_ACCESS_TOKEN",
      "LINE_LOGIN_CHANNEL_ID",
      "SLIPOK_BRANCH_ID",
      "SLIPOK_API_KEY",
    ].map((k) => [k, has(k)]),
  );
  const problems: string[] = [];
  for (const [k, ok] of Object.entries(env)) if (!ok && k !== "APP_URL") problems.push(`ยังไม่ได้ตั้ง ${k}`);
  if ((process.env.SESSION_SECRET ?? "").length < 32) problems.push("SESSION_SECRET ต้องยาวอย่างน้อย 32 ตัวอักษร");
  const liffId = process.env.NEXT_PUBLIC_LIFF_ID;
  if (!liffId) problems.push("ยังไม่ได้ตั้ง NEXT_PUBLIC_LIFF_ID (ตั้งแล้วต้อง Redeploy)");
  else if (process.env.LINE_LOGIN_CHANNEL_ID && liffId.split("-")[0] !== process.env.LINE_LOGIN_CHANNEL_ID.trim()) {
    problems.push(`LINE_LOGIN_CHANNEL_ID ต้องเป็น ${liffId.split("-")[0]} (Channel ID ของ LINE Login ที่มี LIFF) ไม่ใช่ของ Messaging API`);
  }

  let database = "ไม่ได้ตรวจ";
  if (env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const raw = process.env.SUPABASE_URL!.trim().replace(/\/+$/, "");
      if (raw !== supabaseUrl()) {
        problems.push(`SUPABASE_URL ควรเป็น ${supabaseUrl()} (ไม่ต้องมี path ต่อท้าย) ระบบตัดให้อัตโนมัติแล้ว แต่ควรแก้ใน Vercel ด้วย`);
      }
      const { error } = await db().from("properties").select("id").limit(1);
      database = error ? `ผิดพลาด: ${error.message}` : "ok";
      if (error) problems.push(error.code === "42P01" || /does not exist|schema cache/.test(error.message)
        ? "ยังไม่ได้รัน supabase/migrations/0001_init.sql"
        : `ต่อ Supabase ไม่ได้: ${error.message}`);
    } catch (e) {
      database = `ผิดพลาด: ${(e as Error).message}`;
      problems.push(database);
    }
  }

  return Response.json({
    ok: problems.length === 0,
    problems,
    app_url: appUrl(),
    liff_endpoint_should_be: appUrl("/liff"),
    webhook_url_should_be: appUrl("/api/line/webhook"),
    liff_id: process.env.NEXT_PUBLIC_LIFF_ID ?? null,
    commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? null,
    database,
    env,
  });
}
