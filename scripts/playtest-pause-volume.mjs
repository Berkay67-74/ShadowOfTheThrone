import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const mediaDir =
  "C:\\Users\\berkay\\AppData\\Local\\Cursor\\AgentStores\\cursor_agent_stores\\bc-5677d0f8-e439-4c2a-bc27-aa5b31f4e14e\\files\\media\\playtest";

fs.mkdirSync(mediaDir, { recursive: true });

const state = (page) => page.evaluate(() => window.__sotGame?.getDebugState?.() ?? null);

const setSlider = async (page, id, value) => {
  await page.locator(id).fill(String(value));
  await page.dispatchEvent(id, "input");
  await page.waitForTimeout(80);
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
  await page.waitForTimeout(800);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);

  const start = await state(page);

  await setSlider(page, "#pause-music-volume", "25");
  const musicOnly = await state(page);

  await setSlider(page, "#pause-sfx-volume", "80");
  const both = await state(page);

  await page.screenshot({
    path: path.join(mediaDir, "19-pause-dual-volume.png"),
    fullPage: false,
  });

  await page.click("#btn-mute");
  await page.waitForTimeout(100);
  const muted = await state(page);

  await page.click("#btn-mute");
  await page.waitForTimeout(100);
  await page.click("#btn-resume");
  await page.waitForTimeout(150);
  const resumed = await state(page);

  const musicMoved =
    Math.abs(musicOnly.musicBusGain - start.musicBusGain) > 0.05 &&
    Math.abs(musicOnly.sfxBusGain - start.sfxBusGain) < 0.02;
  const sfxIndependent =
    Math.abs(both.sfxBusGain - musicOnly.sfxBusGain) > 0.05 &&
    Math.abs(both.musicBusGain - musicOnly.musicBusGain) < 0.02;

  ok =
    musicMoved &&
    sfxIndependent &&
    muted?.muted === true &&
    (muted?.masterOutputGain ?? 1) === 0 &&
    resumed?.paused === false;

  console.log(
    JSON.stringify(
      {
        ok,
        start,
        musicOnly,
        both,
        muted: { muted: muted?.muted, masterOutputGain: muted?.masterOutputGain },
        shot: path.join(mediaDir, "19-pause-dual-volume.png"),
      },
      null,
      2,
    ),
  );
  if (!ok) process.exitCode = 1;
} finally {
  await browser.close();
}