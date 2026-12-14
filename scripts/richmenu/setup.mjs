// ตั้ง Rich Menu ของ LINE OA ให้ผู้เช่าทุกคน (เมนูด้านล่างแชท) ปุ่มเปิดหน้า LIFF ของแอป
// ใช้: node --env-file=.env.local scripts/richmenu/setup.mjs
// ต้องมี LINE_CHANNEL_ACCESS_TOKEN และ NEXT_PUBLIC_LIFF_ID
// รันซ้ำได้: ลบเมนูชื่อเดียวกันอันเก่าทิ้งแล้วสร้างใหม่
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const NAME = "rental-line tenant menu";
const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
const liffId = process.env.NEXT_PUBLIC_LIFF_ID;
if (!token || !liffId) {
  console.error("ต้องตั้ง LINE_CHANNEL_ACCESS_TOKEN และ NEXT_PUBLIC_LIFF_ID ก่อน (เช่น node --env-file=.env.local ...)");
  process.exit(1);
}

const liff = (path) => `https://liff.line.me/${liffId}${path}`;
const W = 2500, H = 1686, w = W / 2, h = H / 2;
const area = (x, y, label, path) => ({
  bounds: { x, y, width: w, height: h },
  action: { type: "uri", label, uri: liff(path) },
});

const menu = {
  size: { width: W, height: H },
  selected: true, // เปิดเมนูค้างไว้ตอนเข้าแชท
  name: NAME,
  chatBarText: "เมนูผู้เช่า",
  areas: [
    area(0, 0, "บิลและชำระเงิน", "/bills"),
    area(w, 0, "ประวัติบิล", "/history"),
    area(0, h, "สัญญาและเงินประกัน", "/contract"),
    area(w, h, "ลงทะเบียนห้อง", "/register"),
  ],
};

async function line(method, url, body, type = "application/json") {
  const res = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": type } : {}) },
    body: body && type === "application/json" ? JSON.stringify(body) : body,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${url} → ${res.status} ${text}`);
  return text ? JSON.parse(text) : {};
}

const API = "https://api.line.me/v2/bot";
await line("POST", `${API}/richmenu/validate`, menu);

const { richmenus = [] } = await line("GET", `${API}/richmenu/list`);
for (const old of richmenus.filter((m) => m.name === NAME)) {
  await line("DELETE", `${API}/richmenu/${old.richMenuId}`);
  console.log("ลบเมนูเก่า", old.richMenuId);
}

const { richMenuId } = await line("POST", `${API}/richmenu`, menu);
const image = await readFile(fileURLToPath(new URL("../../public/richmenu.png", import.meta.url)));
await line("POST", `https://api-data.line.me/v2/bot/richmenu/${richMenuId}/content`, image, "image/png");
await line("POST", `${API}/user/all/richmenu/${richMenuId}`);
console.log("ตั้ง Rich Menu เป็นค่าเริ่มต้นของทุกคนแล้ว:", richMenuId);
