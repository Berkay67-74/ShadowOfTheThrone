import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const mediaDir =
  "C:\\Users\\berkay\\AppData\\Local\\Cursor\\AgentStores\\cursor_agent_stores\\bc-5677d0f8-e439-4c2a-bc27-aa5b31f4e14e\\files\\media\\playtest";

fs.mkdirSync(mediaDir, { recursive: true });

const state = (page) => page.evaluate(() => window.__sotGame?.getDebugState?.() ?? null);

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
  await page.waitForTimeout(800);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);

  const baseGain = (await state(page))?.masterOutputGain ?? 0;

  await page.locator("#pause-volume").fill("35");
  await page.dispatchEvent("#pause-volume", "input");
  await page.waitForTimeout(120);
  const low = await state(page);
  const lowGain = low?.masterOutputGain ?? 0;

  await page.screenshot({
    path: path.join(mediaDir, "18-pause-volume.png"),
    fullPage: false,
  });

  await page.locator("#pause-volume").fill("90");
  await page.dispatchEvent("#pause-volume", "input");
  await page.waitForTimeout(120);
  const high = await state(page);
  const highGain = high?.masterOutputGain ?? 0;

  await page.click("#btn-mute");
  await page.waitForTimeout(100);
  const muted = await state(page);

  await page.click("#btn-mute");
  await page.waitForTimeout(100);
  const unmuted = await state(page);

  await page.click("#btn-resume");
  await page.waitForTimeout(150);
  const resumed = await state(page);

  ok =
    baseGain > lowGain &&
    highGain > lowGain &&
    muted?.muted === true &&
    (muted?.masterOutputGain ?? 1) === 0 &&
    unmuted?.masterOutputGain > 0 &&
    resumed?.paused === false;

  console.log(
    JSON.stringify(
      {
        ok,
        baseGain,
        lowGain,
        highGain,
        muted: muted?.muted,
        resumedPaused: resumed?.paused,
        shot: path.join(mediaDir, "18-pause-volume.png"),
      },
      null,
      2,
    ),
  );
  if (!ok) process.exitCode = 1;
} finally {
  await browser.close();
}