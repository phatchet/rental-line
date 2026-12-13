import { todayBangkok } from "@/lib/billing";
import { runDaily } from "@/lib/server/billing-service";

// Vercel Cron เรียกทุกชั่วโมง (ดู vercel.json) พร้อม Authorization: Bearer <CRON_SECRET>
export async function GET(req: Request) {
  if (req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return new Response("unauthorized", { status: 401 });
  }
  const now = new Date();
  const hour = (now.getUTCHours() + 7) % 24;
  const log = await runDaily(todayBangkok(now), hour);
  return Response.json({ ok: true, log });
}
