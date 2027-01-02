import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const mediaDir =
  "C:\\Users\\berkay\\AppData\\Local\\Cursor\\AgentStores\\cursor_agent_stores\\bc-5677d0f8-e439-4c2a-bc27-aa5b31f4e14e\\files\\media\\playtest";

fs.mkdirSync(mediaDir, { recursive: true });
const shopShot = path.join(mediaDir, "28-shop-no-hazirlan.png");

const state = (page) => page.evaluate(() => window.__sotGame?.getDebugState?.() ?? null);

const combat = async (page) => {
  const aim = await page.evaluate(() => window.__sotGame?.getEnemyAimScreen?.() ?? null);
  if (aim) await page.mouse.move(aim.x, aim.y);
};

const browser = await chromium.launch({
  headless: true,
  channel: "msedge",
  args: ["--autoplay-policy=no-user-gesture-required"],
});

let ok = false;
let delayedWhileAttack = false;
let hazirlanHidden = false;
let wave2Started = false;

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const base = process.env.SOT_DEV_URL ?? "http://localhost:5175/";
  await page.goto(base, { waitUntil: "networkidle" });
  await page.click("#btn-start");
  await page.waitForTimeout(400);
  const box = await page.locator("#game-canvas").boundingBox();
  if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);

  await page.keyboard.down("Space");
  let seenBetween = false;
  for (let i = 0; i < 2000; i++) {
    await combat(page);
    await page.keyboard.press("Space");
    const s = await state(page);
    if (s?.betweenWaves) {
      seenBetween = true;
      const shopVis = await page.locator("#gold-shop").isVisible();
      if ((s.attackHeld || s.combatAnim || (s.interWaveTimer ?? 0) > 0) && !shopVis) {
        delayedWhileAttack = true;
      }
      if (shopVis) break;
    }
    if (s?.living === 0 && seenBetween) {
      const shopVis = await page.locator("#gold-shop").isVisible();
      if (!shopVis && (s.attackHeld || s.combatAnim || (s.interWaveTimer ?? 0) > 0)) {
        delayedWhileAttack = true;
      }
    }
    await page.waitForTimeout(40);
  }
  await page.keyboard.up("Space");

  for (let i = 0; i < 120; i++) {
    const shopVis = await page.locator("#gold-shop").isVisible();
    if (shopVis) break;
    await page.waitForTimeout(50);
  }

  const shopOpen = await page.locator("#gold-shop").isVisible();
  const hazirlanVis = await page.locator("#prepare-banner").isVisible();
  hazirlanHidden = shopOpen && !hazirlanVis;

  const sOpen = await state(page);
  await page.waitForTimeout(450);
  await page.screenshot({ path: shopShot, fullPage: false });

  await page.locator("#shop-continue:not([disabled])").click({ timeout: 5000 });
  await page.waitForTimeout(500);
  const after = await state(page);
  wave2Started = after?.wave === 2 && !after?.betweenWaves && (after?.living ?? 0) > 0;

  ok = delayedWhileAttack && hazirlanHidden && shopOpen && wave2Started;

  console.log(
    JSON.stringify(
      { ok, delayedWhileAttack, hazirlanHidden, shopOpen, wave2Started, sOpen, shopShot },
      null,
      2,
    ),
  );
  if (!ok) process.exitCode = 1;
} finally {
  await browser.close();
}