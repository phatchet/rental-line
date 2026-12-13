import { todayBangkok } from "@/lib/billing";
import { runDaily } from "@/lib/server/billing-service";

// Vercel Cron เรียกวันละครั้ง 02:00 UTC = 09:00 เวลาไทย (ดู vercel.json) พร้อม Authorization: Bearer <CRON_SECRET>
// แพ็กเกจ Hobby รัน cron ได้วันละครั้ง จึงส่งการเตือนของวันนั้นทั้งหมดในรอบเดียว
// ถ้าใช้ Pro และตั้ง cron รายชั่วโมง ให้ตั้ง CRON_HOURLY=1 เพื่อให้เคารพ "เวลาส่ง" ของแต่ละทรัพย์สิน
export async function GET(req: Request) {
  if (req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return new Response("unauthorized", { status: 401 });
  }
  const now = new Date();
  const hour = process.env.CRON_HOURLY === "1" ? (now.getUTCHours() + 7) % 24 : 24;
  const log = await runDaily(todayBangkok(now), hour);
  return Response.json({ ok: true, log });
}
