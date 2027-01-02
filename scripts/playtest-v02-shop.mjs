import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const mediaDir =
  "C:\\Users\\berkay\\AppData\\Local\\Cursor\\AgentStores\\cursor_agent_stores\\bc-5677d0f8-e439-4c2a-bc27-aa5b31f4e14e\\files\\media\\playtest";

fs.mkdirSync(mediaDir, { recursive: true });

const shots = {
  shop: path.join(mediaDir, "26-gold-shop.png"),
  miniboss: path.join(mediaDir, "27-miniboss-wave.png"),
};

const state = (page) => page.evaluate(() => window.__sotGame?.getDebugState?.() ?? null);

const combat = async (page) => {
  const aim = await page.evaluate(() => window.__sotGame?.getEnemyAimScreen?.() ?? null);
  if (aim) await page.mouse.move(aim.x, aim.y);
  await page.keyboard.press("Space");
  await page.waitForTimeout(50);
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
  const box = await page.locator("#game-canvas").boundingBox();
  if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);

  let shopsSeen = 0;
  let maxBefore = 0;
  let afterBuy = null;

  for (let i = 0; i < 2200; i++) {
    const shopVisible = await page.locator("#gold-shop").isVisible();
    if (shopVisible) {
      shopsSeen++;
      const s = await state(page);
      if (shopsSeen === 1 || (s?.gold ?? 0) < 25) {
        await page.click("#shop-continue");
        await page.waitForTimeout(350);
        continue;
      }
      maxBefore = s?.maxHp ?? 0;
      await page.evaluate(() => {
        const btn = document.querySelector("#shop-buy-hp");
        if (btn instanceof HTMLButtonElement && !btn.disabled) btn.click();
      });
      await page.waitForTimeout(150);
      afterBuy = await state(page);
      await page.screenshot({ path: shots.shop, fullPage: false });
      await page.click("#shop-continue");
      await page.waitForTimeout(350);
      break;
    }

    const s = await state(page);
    if (s?.phase === "victory") break;
    await combat(page);
  }

  const purchaseOk =
    afterBuy !== null &&
    (afterBuy.maxHp ?? 0) > maxBefore &&
    (afterBuy.gold ?? 0) >= 0;

  await page.evaluate(() => {
    window.__sotGame?.debugSpawnWave6?.();
    window.__sotGame?.debugFrameMinibossDemo?.();
  });
  await page.waitForTimeout(400);
  let miniState = null;
  for (let i = 0; i < 80; i++) {
    miniState = await state(page);
    if (
      miniState?.phase === "playing" &&
      miniState?.wave === 6 &&
      (miniState?.living ?? 0) > 0 &&
      (miniState?.hp ?? 0) > 20
    ) {
      break;
    }
    await page.waitForTimeout(50);
  }
  await page.screenshot({ path: shots.miniboss, fullPage: false });
  ok =
    purchaseOk &&
    miniState?.wave === 6 &&
    (miniState?.living ?? 0) > 0 &&
    (miniState?.hp ?? 0) > 20;

  console.log(
    JSON.stringify({ ok, purchaseOk, shopsSeen, maxBefore, afterBuy, miniState, shots }, null, 2),
  );
  if (!ok) process.exitCode = 1;
} finally {
  await browser.close();
}