import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const mediaDir =
  "C:\\Users\\berkay\\AppData\\Local\\Cursor\\AgentStores\\cursor_agent_stores\\bc-5677d0f8-e439-4c2a-bc27-aa5b31f4e14e\\files\\media\\playtest";

fs.mkdirSync(mediaDir, { recursive: true });

const minibossShot = path.join(mediaDir, "27-miniboss-wave.png");

const state = (page) => page.evaluate(() => window.__sotGame?.getDebugState?.() ?? null);

const combat = async (page) => {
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
let toastOk = false;
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const base = process.env.SOT_DEV_URL ?? "http://localhost:5175/";
  await page.goto(base, { waitUntil: "networkidle" });
  await page.click("#btn-start");
  await page.waitForTimeout(1700);

  await page.evaluate(() => {
    window.__sotGame?.debugSpawnWave6?.();
    window.__sotGame?.debugFrameMinibossDemo?.();
  });
  await page.waitForTimeout(400);

  let snap = null;
  for (let i = 0; i < 80; i++) {
    snap = await state(page);
    if (
      snap?.phase === "playing" &&
      snap?.wave === 6 &&
      (snap?.living ?? 0) > 0 &&
      (snap?.hp ?? 0) > 20
    ) {
      break;
    }
    await page.waitForTimeout(50);
  }

  await page.screenshot({ path: minibossShot, fullPage: false });

  for (let i = 0; i < 1200; i++) {
    snap = await state(page);
    if ((snap?.living ?? 0) === 0) break;
    await combat(page);
  }

  await page.waitForTimeout(200);
  const toastText = await page.locator("#game-toast").textContent();
  const toastVisible = await page.evaluate(() => {
    const el = document.querySelector("#game-toast");
    return el instanceof HTMLElement && !el.classList.contains("hidden");
  });
  toastOk = toastVisible && (toastText ?? "").includes("Avlu Muhafızı düştü");

  snap = await state(page);
  ok =
    toastOk &&
    (snap?.phase === "victory" || snap?.phase === "playing") &&
    (snap?.gold ?? 0) >= 50 &&
    (snap?.kills ?? 0) >= 1;

  console.log(
    JSON.stringify({ ok, toastOk, toastText: toastText?.trim(), snap, minibossShot }, null, 2),
  );
  if (!ok) process.exitCode = 1;
} finally {
  await browser.close();
}