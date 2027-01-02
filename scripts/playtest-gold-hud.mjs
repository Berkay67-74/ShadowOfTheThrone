import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const mediaDir =
  "C:\\Users\\berkay\\AppData\\Local\\Cursor\\AgentStores\\cursor_agent_stores\\bc-5677d0f8-e439-4c2a-bc27-aa5b31f4e14e\\files\\media\\playtest";

fs.mkdirSync(mediaDir, { recursive: true });

const browser = await chromium.launch({
  headless: true,
  channel: "msedge",
  args: ["--autoplay-policy=no-user-gesture-required"],
});

let ok = false;
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const base = process.env.SOT_DEV_URL ?? "http://localhost:4173/";
  await page.goto(base, { waitUntil: "networkidle" });
  await page.click("#btn-start");
  await page.waitForTimeout(500);
  const box = await page.locator("#game-canvas").boundingBox();
  if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);

  for (let i = 0; i < 200; i++) {
    const goldLine = await page.locator("#gold-text").textContent();
    const m = goldLine?.match(/Altın:\s*(\d+)/);
    const gold = m ? Number(m[1]) : -1;
    if (gold > 0) {
      ok = true;
      break;
    }
    await page.keyboard.down("w");
    await page.waitForTimeout(50);
    await page.keyboard.up("w");
    for (let a = 0; a < 4; a++) {
      await page.keyboard.press("Space");
      await page.waitForTimeout(60);
    }
    await page.waitForTimeout(80);
  }

  const label = await page.locator("#gold-text").textContent();
  if (!label?.startsWith("Altın:")) ok = false;

  const shot = path.join(mediaDir, "15-gold-hud.png");
  await page.screenshot({ path: shot, fullPage: false });
  console.log(JSON.stringify({ ok, goldLabel: label, shot }, null, 2));
  if (!ok) process.exitCode = 1;
} finally {
  await browser.close();
}