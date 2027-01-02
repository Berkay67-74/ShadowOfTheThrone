import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const mediaDir =
  "C:\\Users\\berkay\\AppData\\Local\\Cursor\\AgentStores\\cursor_agent_stores\\bc-5677d0f8-e439-4c2a-bc27-aa5b31f4e14e\\files\\media\\playtest";

const shots = {
  hazirlan: path.join(mediaDir, "24-hazirlan-banner.png"),
  pauseClean: path.join(mediaDir, "25-pause-no-damage-numbers.png"),
};

fs.mkdirSync(mediaDir, { recursive: true });

const state = (page) => page.evaluate(() => window.__sotGame?.getDebugState?.() ?? null);

const visibleDamageCount = (page) =>
  page.evaluate(() => {
    let visible = 0;
    for (const layer of document.querySelectorAll(".absolute.overflow-hidden")) {
      if (!layer.className.includes("z-[15]")) continue;
      for (const el of layer.querySelectorAll("span")) {
        const op = parseFloat(el.style.opacity || "0");
        if (op > 0.08 && (el.textContent ?? "").length > 0) visible++;
      }
    }
    return visible;
  });

const focusCanvas = async (page) => {
  const box = await page.locator("#game-canvas").boundingBox();
  if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
};

const browser = await chromium.launch({
  headless: true,
  channel: "msedge",
  args: ["--autoplay-policy=no-user-gesture-required"],
});

let ok = false;
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const base = process.env.SOT_DEV_URL ?? "http://localhost:5175/";
  await page.goto(base, { waitUntil: "networkidle" });
  await page.click("#btn-start");
  await page.waitForTimeout(500);
  await focusCanvas(page);

  let hazirlanShot = false;
  for (let i = 0; i < 140 && !hazirlanShot; i++) {
    await page.keyboard.press("Space");
    await page.waitForTimeout(50);
    const s = await state(page);
    const banner = await page.locator("#prepare-banner").isVisible();
    if (s?.betweenWaves && banner) {
      const dmg = await visibleDamageCount(page);
      if (dmg === 0) {
        await page.screenshot({ path: shots.hazirlan, fullPage: false });
        hazirlanShot = true;
      }
    }
  }

  await focusCanvas(page);
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press("Space");
    await page.waitForTimeout(60);
  }
  await page.keyboard.press("Escape");
  await page.waitForTimeout(220);
  const dmg = await visibleDamageCount(page);
  const pauseOpen = await page.locator("#pause-music-volume").isVisible();
  await page.screenshot({ path: shots.pauseClean, fullPage: false });

  ok = hazirlanShot && pauseOpen && dmg === 0;
  console.log(JSON.stringify({ ok, hazirlanShot, dmg, pauseOpen, shots }, null, 2));
  if (!ok) process.exitCode = 1;
} finally {
  await browser.close();
}