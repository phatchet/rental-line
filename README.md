# ระบบจัดการห้องเช่า (rental-line)

เก็บค่าเช่า ค่าน้ำ ค่าไฟ ผ่าน LINE OA: ผู้เช่าลงทะเบียนผ่าน LIFF, รับบิลพร้อม QR PromptPay ที่ระบุยอด, ส่งสลิปในแชทแล้วระบบตรวจกับ SlipOK ให้อัตโนมัติ เจ้าของดูแดชบอร์ดและจัดการทุกอย่างผ่านเว็บหลังบ้าน

Stack: Next.js 16 (App Router) · Supabase (Postgres + Storage) · Vercel (hosting + cron) · LINE Messaging API + LIFF · SlipOK

## เฟส 1 มีอะไรบ้าง

- หลังบ้าน `/admin`: แดชบอร์ด (ห้องว่าง/มีผู้เช่า, จ่ายแล้ว/ค้าง, กราฟ 1/3/12 เดือน, แยกตามตึก), ทรัพย์สินหลายตึก/คอนโด/บ้าน, ห้องราคาไม่เท่ากัน, สัญญาเช่า + รหัสเชิญ, จดมิเตอร์, บิล, รับเงินสด, ยกเว้นค่าปรับ, คิวสลิปรอตรวจ
- ค่าน้ำ/ค่าไฟตั้งแยกต่อทรัพย์สิน: ไม่เก็บ, มิเตอร์ตรง (ผู้เช่าจ่ายการไฟฟ้า/ประปาเอง), มิเตอร์รวม (จดมิเตอร์ย่อย × อัตรา + ขั้นต่ำ), เหมาจ่าย พร้อมบันทึกบิลรวมเพื่อดูส่วนต่าง
- การแจ้งเตือน: กำหนดวันเองได้ เช่น `-3, 0, 1, 7` (3 วันก่อน, วันครบกำหนด, 1 และ 7 วันหลัง) และเวลาส่ง
- ค่าปรับ: ช่วงผ่อนผัน, เหมา, ต่อวัน, เพดาน QR อัปเดตยอดตามค่าปรับอัตโนมัติ
- LIFF: `/liff/register` ลงทะเบียน + ยินยอม PDPA, `/liff/bills` ดูบิลและ QR, `/liff/history` ประวัติบิลพร้อมรายการและวันที่ชำระ, `/liff/contract` วันเริ่ม/สิ้นสุดสัญญา ค่าเช่า และเงินประกัน
- Rich Menu ใน LINE OA: 4 ปุ่ม (บิลและชำระเงิน, ประวัติบิล, สัญญาและเงินประกัน, ลงทะเบียนห้อง) ดูวิธีตั้งที่หัวข้อ "ตั้งเมนูผู้เช่าใน LINE OA"
- Cron วันละครั้ง 09:00 น. `/api/cron/daily` (รองรับ Vercel Hobby ฟรี): ออกบิลในวันออกบิล, ส่งบิล, คิดค่าปรับ, ส่งเตือน ถ้าใช้ Vercel Pro เปลี่ยน schedule ใน `vercel.json` เป็น `0 * * * *` และตั้ง `CRON_HOURLY=1` เพื่อให้ส่งตามเวลาที่ตั้งไว้ในแต่ละทรัพย์สิน

ยังไม่มีในเฟสนี้: อัปโหลดบัตรประชาชนและเซ็นสัญญา (เฟส 2), รายงาน Excel และแจ้งซ่อม (เฟส 3)

## ตั้งค่าครั้งแรก

1. **Supabase**: สร้างโปรเจกต์ (เลือก region Singapore) แล้วรัน `supabase/migrations/0001_init.sql` ใน SQL Editor
2. **LINE**: ที่ [LINE Developers Console](https://developers.line.biz/console/)
   - Messaging API channel ของ LINE OA: เอา Channel secret และ Channel access token, ตั้ง Webhook URL เป็น `https://<app>/api/line/webhook` แล้วเปิด Use webhook, ปิดข้อความตอบกลับอัตโนมัติใน LINE OA Manager
   - LINE Login channel: สร้าง LIFF app ขนาด Full, Endpoint URL = `https://<app>/liff`, scope `openid` + `profile`
3. **SlipOK**: สมัคร, สร้างสาขาและผูกบัญชี PromptPay ที่รับเงิน, เอา Branch ID และ API key
4. **Vercel**: import repo นี้, ใส่ environment variables ตาม `.env.example`, deploy (cron ใน `vercel.json` ทำงานอัตโนมัติวันละครั้ง ใช้แพ็กเกจ Hobby ฟรีได้)
5. เข้า `https://<app>/login` ด้วย `ADMIN_PASSWORD` → เพิ่มทรัพย์สิน → เพิ่มห้อง → สร้างสัญญา → ส่งรหัสเชิญให้ผู้เช่า

## ตั้งเมนูผู้เช่าใน LINE OA (Rich Menu)

ทุกปุ่มเปิดหน้า LIFF ซึ่งล็อกอินด้วย LINE อัตโนมัติ ผู้เช่าจึงเห็นเฉพาะข้อมูลของตัวเอง (จับคู่ LINE userId กับผู้เช่าที่ลงทะเบียนไว้)

**ทางที่ 1: กดปุ่มในหลังบ้าน (แนะนำ)** เข้า `/admin/line-menu` แล้วกด "ตั้งเมนูผู้เช่าใน LINE OA" ใช้ `LINE_CHANNEL_ACCESS_TOKEN` และ `NEXT_PUBLIC_LIFF_ID` ที่ตั้งไว้ใน Vercel อยู่แล้ว ไม่ต้องคัดลอก token ไปที่อื่น กดซ้ำได้

หรือรันสคริปต์จากเครื่องตัวเอง: `node --env-file=.env.local scripts/richmenu/setup.mjs`

รูปเมนูอยู่ที่ `public/richmenu.png` ถ้าจะแก้ข้อความบนรูป แก้ `scripts/richmenu/menu.html` แล้วรัน `node scripts/richmenu/render.mjs`

**ทางที่ 2: ตั้งเองใน [LINE OA Manager](https://manager.line.biz/)** → Home → Rich menus → Create
- Template: แบบ 4 ช่อง (2×2) ขนาดใหญ่, อัปโหลดรูป `public/richmenu.png`
- ช่องบนซ้าย: Link `https://liff.line.me/<LIFF_ID>/bills`
- ช่องบนขวา: Link `https://liff.line.me/<LIFF_ID>/history`
- ช่องล่างซ้าย: Link `https://liff.line.me/<LIFF_ID>/contract`
- ช่องล่างขวา: Link `https://liff.line.me/<LIFF_ID>/register`
- Menu bar text: เมนูผู้เช่า, Default behavior: Shown, ตั้งช่วงเวลาแสดงแล้วกด Save

หมายเหตุ: เมนูที่ตั้งผ่าน API (ทางที่ 1) จะทับเมนูจาก LINE OA Manager ใช้ทางใดทางหนึ่ง

## พัฒนาในเครื่อง

```bash
cp .env.example .env.local   # ใส่ค่า
npm install
npm run dev
npm test                     # เทสต์ตรรกะบิล ค่าปรับ การเตือน QR PromptPay และการจับคู่สลิป
```
