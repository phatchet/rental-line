import "server-only";
import { appUrl } from "./db";

// Rich Menu ของ LINE OA (เมนูด้านล่างแชท) สำหรับผู้เช่า ปุ่มเปิดหน้า LIFF
// https://developers.line.biz/en/docs/messaging-api/using-rich-menus/
const API = "https://api.line.me/v2/bot";
const DATA_API = "https://api-data.line.me/v2/bot";
export const RICH_MENU_NAME = "rental-line tenant menu";
export const RICH_MENU_IMAGE = "/richmenu.png"; // ใน public/ แม่แบบอยู่ที่ scripts/richmenu/menu.html

const W = 2500;
const H = 1686;

export function tenantRichMenu(liffId: string) {
  const w = W / 2;
  const h = H / 2;
  const area = (x: number, y: number, label: string, path: string) => ({
    bounds: { x, y, width: w, height: h },
    action: { type: "uri", label, uri: `https://liff.line.me/${liffId}${path}` },
  });
  return {
    size: { width: W, height: H },
    selected: true,
    name: RICH_MENU_NAME,
    chatBarText: "เมนูผู้เช่า",
    areas: [
      area(0, 0, "บิลและชำระเงิน", "/bills"),
      area(w, 0, "ประวัติบิล", "/history"),
      area(0, h, "สัญญาและเงินประกัน", "/contract"),
      area(w, h, "ลงทะเบียนห้อง", "/register"),
    ],
  };
}

async function line(method: string, url: string, body?: unknown, type = "application/json") {
  const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  if (!token) throw new Error("ยังไม่ได้ตั้ง LINE_CHANNEL_ACCESS_TOKEN");
  const res = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body !== undefined ? { "Content-Type": type } : {}) },
    body: body === undefined ? undefined : type === "application/json" ? JSON.stringify(body) : (body as BodyInit),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`LINE ${res.status}: ${text}`);
  return text ? JSON.parse(text) : {};
}

/** id ของเมนูเริ่มต้นตอนนี้ และเป็นเมนูของระบบนี้หรือไม่ (ไม่มีเมนูเริ่มต้น LINE ตอบ 404) */
export async function currentRichMenu(): Promise<{ id: string | null; ours: boolean }> {
  let id: string | null = null;
  try {
    id = ((await line("GET", `${API}/user/all/richmenu`)) as { richMenuId?: string }).richMenuId ?? null;
  } catch (e) {
    if (/LINE 404/.test((e as Error).message)) return { id: null, ours: false };
    throw e;
  }
  if (!id) return { id: null, ours: false };
  const menu = (await line("GET", `${API}/richmenu/${id}`)) as { name?: string };
  return { id, ours: menu.name === RICH_MENU_NAME };
}

/** สร้างเมนูผู้เช่า อัปโหลดรูป ตั้งเป็นเมนูเริ่มต้นของทุกคน แล้วลบเมนูชื่อเดียวกันอันเก่า */
export async function setupTenantRichMenu(): Promise<string> {
  const liffId = process.env.NEXT_PUBLIC_LIFF_ID;
  if (!liffId) throw new Error("ยังไม่ได้ตั้ง NEXT_PUBLIC_LIFF_ID");
  const menu = tenantRichMenu(liffId);
  await line("POST", `${API}/richmenu/validate`, menu);

  const img = await fetch(appUrl(RICH_MENU_IMAGE));
  if (!img.ok) throw new Error(`โหลดรูปเมนูไม่ได้ (${img.status}) ตรวจ APP_URL`);
  const image = new Uint8Array(await img.arrayBuffer());

  const { richmenus = [] } = (await line("GET", `${API}/richmenu/list`)) as {
    richmenus?: { richMenuId: string; name: string }[];
  };
  const { richMenuId } = (await line("POST", `${API}/richmenu`, menu)) as { richMenuId: string };
  await line("POST", `${DATA_API}/richmenu/${richMenuId}/content`, image, "image/png");
  await line("POST", `${API}/user/all/richmenu/${richMenuId}`);
  for (const old of richmenus.filter((m) => m.name === RICH_MENU_NAME)) {
    await line("DELETE", `${API}/richmenu/${old.richMenuId}`).catch(() => {});
  }
  return richMenuId;
}
