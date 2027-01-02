import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const mediaDir =
  "C:\\Users\\berkay\\AppData\\Local\\Cursor\\AgentStores\\cursor_agent_stores\\bc-5677d0f8-e439-4c2a-bc27-aa5b31f4e14e\\files\\media\\playtest";

fs.mkdirSync(mediaDir, { recursive: true });

const shots = {
  betweenWaves: path.join(mediaDir, "20-between-waves-hazirlan.png"),
  pauseSliders: path.join(mediaDir, "21-pause-slider-values.png"),
  victory: path.join(mediaDir, "22-victory-kills-gold.png"),
  afterRestart: path.join(mediaDir, "23-after-yeniden-dene.png"),
};

const state = (page) => page.evaluate(() => window.__sotGame?.getDebugState?.() ?? null);

const waveHud = (page) =>
  page.evaluate(() => document.querySelector("#wave-text")?.textContent ?? "");

const focusCanvas = async (page) => {
  const box = await page.locator("#game-canvas").boundingBox();
  if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
};

const combatTick = async (page) => {
  const aim = await page.evaluate(() => window.__sotGame?.getEnemyAimScreen?.() ?? null);
  if (aim) await page.mouse.move(aim.x, aim.y);
  await page.keyboard.press("Space");
  await page.waitForTimeout(55);
};

const setSlider = async (page, id, value) => {
  await page.locator(id).fill(String(value));
  await page.dispatchEvent(id, "input");
  await page.waitForTimeout(60);
};

const browser = await chromium.launch({
  headless: true,
  channel: "msedge",
  args: ["--autoplay-policy=no-user-gesture-required"],
});

const log = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const base = process.env.SOT_DEV_URL ?? "http://localhost:5175/";
  await page.goto(base, { waitUntil: "networkidle" });
  await page.click("#btn-start");
  await page.waitForTimeout(500);
  await focusCanvas(page);

  let capturedBetween = false;
  for (let i = 0; i < 120 && !capturedBetween; i++) {
    await combatTick(page);
    const s = await state(page);
    const hud = await waveHud(page);
    if (s?.betweenWaves && hud.includes("Hazırlan")) {
      await page.screenshot({ path: shots.betweenWaves, fullPage: false });
      log.push(`between-waves: ${shots.betweenWaves}`);
      capturedBetween = true;
    }
  }

  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
  await setSlider(page, "#pause-music-volume", "38");
  await setSlider(page, "#pause-sfx-volume", "72");
  await page.screenshot({ path: shots.pauseSliders, fullPage: false });
  log.push(`pause: ${shots.pauseSliders}`);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(150);
  await focusCanvas(page);

  for (let i = 0; i < 900; i++) {
    const s = await state(page);
    if (s?.phase === "victory") break;
    await combatTick(page);
  }

  const victory = await state(page);
  const bodyVictory = await page.evaluate(() => document.body.innerText);
  const victoryStats = await page.evaluate(() => {
    const t = document.body.innerText;
    return { hasImha: t.includes("İmha:"), hasAltin: t.includes("Altın:") };
  });
  if (victory?.phase === "victory") {
    await page.screenshot({ path: shots.victory, fullPage: false });
    log.push(`victory: ${shots.victory}`);
  }

  await page.click("#btn-restart");
  await page.waitForTimeout(700);
  const after = await state(page);
  const goldHud = await page.locator("#gold-text").textContent();
  const killsHud = await page.locator("#kills-text").textContent();
  const titleVisible = await page.locator("#btn-start").isVisible().catch(() => false);

  await page.screenshot({ path: shots.afterRestart, fullPage: false });
  log.push(`restart: ${shots.afterRestart}`);

  const ok =
    capturedBetween &&
    victory?.phase === "victory" &&
    victoryStats.hasImha &&
    victoryStats.hasAltin &&
    after?.phase === "playing" &&
    after.kills === 0 &&
    after.gold === 0 &&
    !titleVisible;

  console.log(
    JSON.stringify(
      {
        ok,
        shots,
        capturedBetween,
        victoryKills: victory?.kills,
        victoryGold: after?.gold,
        after,
        goldHud,
        killsHud,
        titleVisible,
        log,
      },
      null,
      2,
    ),
  );
  if (!ok) process.exitCode = 1;
} finally {
  await browser.close();
}