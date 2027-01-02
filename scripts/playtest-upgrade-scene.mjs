import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const mediaDir =
  "C:\\Users\\berkay\\AppData\\Local\\Cursor\\AgentStores\\cursor_agent_stores\\bc-5677d0f8-e439-4c2a-bc27-aa5b31f4e14e\\files\\media\\playtest";

fs.mkdirSync(mediaDir, { recursive: true });
const shot = path.join(mediaDir, "29-upgrade-scene.png");

const state = (page) => page.evaluate(() => window.__sotGame?.getDebugState?.() ?? null);

const fight = async (page) => {
  const aim = await page.evaluate(() => window.__sotGame?.getEnemyAimScreen?.() ?? null);
  if (aim) await page.mouse.move(aim.x, aim.y);
  await page.keyboard.press("Space");
  await page.waitForTimeout(45);
};

const browser = await chromium.launch({
  headless: true,
  channel: "msedge",
  args: ["--autoplay-policy=no-user-gesture-required"],
});

let ok = false;
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto(process.env.SOT_DEV_URL ?? "http://localhost:5175/", {
    waitUntil: "networkidle",
  });
  await page.click("#btn-start");
  await page.waitForTimeout(400);

  let maxBefore = 110;
  let bought = false;

  for (let i = 0; i < 5000; i++) {
    if ((await page.locator("#gold-shop").count()) !== 0) {
      throw new Error("gold-shop still in DOM");
    }

    const upgrade = await page.locator("#upgrade-scene").isVisible();
    if (upgrade) {
      const s = await state(page);
      if ((s?.gold ?? 0) < 25) {
        await page.click("#upgrade-continue");
        await page.waitForTimeout(400);
        continue;
      }
      maxBefore = s?.maxHp ?? 110;
      await page.waitForTimeout(300);
      await page.screenshot({ path: shot, fullPage: false });
      await page.click('[data-upgrade="maxHp"]:not([disabled])');
      await page.waitForTimeout(150);
      const afterBuy = await state(page);
      bought = (afterBuy?.maxHp ?? 0) > maxBefore;
      await page.click("#upgrade-continue");
      await page.waitForTimeout(500);
      const afterWave = await state(page);
      ok =
        bought &&
        afterWave?.wave === (s?.wave ?? 1) + 1 &&
        (afterWave?.living ?? 0) > 0 &&
        afterWave?.music?.started === true &&
        afterWave?.phase === "playing";
      console.log(
        JSON.stringify({ ok, bought, maxBefore, afterBuy, afterWave, shot }, null, 2),
      );
      break;
    }

    await fight(page);
  }
  if (!ok) process.exitCode = 1;
} finally {
  await browser.close();
}