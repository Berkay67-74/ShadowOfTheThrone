import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const mediaDir =
  "C:\\Users\\berkay\\AppData\\Local\\Cursor\\AgentStores\\cursor_agent_stores\\bc-5677d0f8-e439-4c2a-bc27-aa5b31f4e14e\\files\\media\\playtest";

fs.mkdirSync(mediaDir, { recursive: true });

const countDamageVisible = (page) =>
  page.evaluate(() => {
    const layers = document.querySelectorAll(".absolute.overflow-hidden");
    let visible = 0;
    for (const layer of layers) {
      if (!layer.className.includes("z-[15]")) continue;
      for (const el of layer.querySelectorAll("span")) {
        const op = parseFloat(el.style.opacity || "0");
        if (op > 0.08 && (el.textContent ?? "").length > 0) visible++;
      }
    }
    const victory = !!document.body.textContent?.includes("Avlu Temizlendi");
    const defeat = !!document.body.textContent?.includes("Gölge Seni Yuttu");
    return { visible, end: victory || defeat, victory, defeat };
  });

const aimAtEnemy = async (page) => {
  const pt = await page.evaluate(() => window.__sotGame?.getEnemyAimScreen?.() ?? null);
  if (pt) await page.mouse.move(pt.x, pt.y);
};

const browser = await chromium.launch({
  headless: true,
  channel: "msedge",
  args: ["--autoplay-policy=no-user-gesture-required"],
});

let ok = false;
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const base = process.env.SOT_DEV_URL ?? "http://localhost:5173/";
  await page.goto(base, { waitUntil: "networkidle" });
  await page.click("#btn-start");
  await page.waitForTimeout(500);
  const box = await page.locator("#game-canvas").boundingBox();
  if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);

  for (let tick = 0; tick < 2000; tick++) {
    const endCheck = await countDamageVisible(page);
    if (endCheck.end) {
      ok = endCheck.visible === 0;
      await page.screenshot({
        path: path.join(mediaDir, "14-end-screen-no-damage.png"),
        fullPage: false,
      });
      console.log(JSON.stringify({ ok, ...endCheck, shot: path.join(mediaDir, "14-end-screen-no-damage.png") }, null, 2));
      if (!ok) process.exitCode = 1;
      break;
    }

    await aimAtEnemy(page);
    for (let a = 0; a < 3; a++) {
      await aimAtEnemy(page);
      await page.keyboard.press("Space");
      await page.waitForTimeout(55);
    }
    await page.keyboard.press("1");
    await page.waitForTimeout(70);
    await page.waitForTimeout(75);
  }

  if (!ok && process.exitCode !== 1) {
    process.exitCode = 1;
    console.log("TIMEOUT: never reached end screen");
  }
} finally {
  await browser.close();
}