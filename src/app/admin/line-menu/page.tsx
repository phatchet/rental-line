import { requireAdmin } from "@/lib/server/auth";
import { currentRichMenu, RICH_MENU_IMAGE } from "@/lib/server/richmenu";
import { SetupButton } from "./setup-button";

// ตั้งเมนูผู้เช่า (Rich Menu) ใน LINE OA ด้วยปุ่มเดียว ใช้ LINE_CHANNEL_ACCESS_TOKEN ที่ตั้งไว้ใน Vercel
export default async function LineMenuPage() {
  await requireAdmin();
  const current = await currentRichMenu().catch(() => null);
  return (
    <div className="max-w-2xl space-y-4">
      <h1 className="text-xl font-semibold">เมนูผู้เช่าใน LINE OA</h1>
      <p className="text-sm text-slate-600">
        เมนูด้านล่างแชท 4 ปุ่ม: บิลและชำระเงิน, ประวัติบิล, สัญญาและเงินประกัน, ลงทะเบียนห้อง ทุกปุ่มเปิดหน้า LIFF
        ที่ล็อกอินด้วย LINE ผู้เช่าเห็นเฉพาะข้อมูลของตัวเอง
      </p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={RICH_MENU_IMAGE} alt="รูปเมนูผู้เช่า" className="w-full rounded-lg border border-slate-200" />
      <div className="card space-y-3 text-sm">
        <p>
          สถานะตอนนี้:{" "}
          {current === null
            ? "อ่านจาก LINE ไม่ได้ (ตรวจ LINE_CHANNEL_ACCESS_TOKEN)"
            : current.ours
              ? "ตั้งเมนูผู้เช่าแล้ว"
              : current.id
                ? "มีเมนูอื่นเป็นค่าเริ่มต้นอยู่ (กดปุ่มเพื่อแทนที่)"
                : "ยังไม่มีเมนู"}
        </p>
        <SetupButton />
        <p className="text-xs text-slate-500">
          กดซ้ำได้ ระบบจะลบเมนูเก่าของระบบนี้ให้ เมนูที่ตั้งตรงนี้จะทับเมนูเริ่มต้นจาก LINE OA Manager
        </p>
      </div>
    </div>
  );
}
