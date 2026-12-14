// สร้าง public/richmenu.png จาก menu.html (ต้องมี Playwright ในเครื่อง: npx playwright install chromium)
// ใช้: node scripts/richmenu/render.mjs
import { chromium } from "playwright";
import { fileURLToPath } from "node:url";

const dir = fileURLToPath(new URL(".", import.meta.url));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 2500, height: 1686 } });
await page.goto(`file://${dir}menu.html`);
await page.screenshot({ path: `${dir}../../public/richmenu.png`, type: "png" });
await browser.close();
console.log("สร้าง", `${dir}../../public/richmenu.png`);
