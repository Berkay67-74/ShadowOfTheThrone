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
  await page.waitForTimeout(1200);

  const box = await page.locator("#game-canvas").boundingBox();
  if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);

  for (let i = 0; i < 30; i++) {
    await page.keyboard.press("Space");
    await page.waitForTimeout(70);
  }

  const mid = await page.evaluate(() => window.__sotGame?.getDebugState?.() ?? null);

  await page.screenshot({
    path: path.join(mediaDir, "16-medieval-music-combat.png"),
    fullPage: false,
  });

  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
  await page.click("#btn-mute");
  await page.waitForTimeout(150);
  const muted = await page.evaluate(() => window.__sotGame?.getDebugState?.() ?? null);

  await page.click("#btn-mute");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
  await page.screenshot({
    path: path.join(mediaDir, "17-medieval-music-unmuted.png"),
    fullPage: false,
  });

  ok =
    mid?.music?.started === true &&
    mid?.music?.bpm === 72 &&
    mid?.music?.loopBars === 16 &&
    mid?.toneContext === "running" &&
    (mid?.sfx?.hit ?? 0) > 0 &&
    muted?.muted === true;

  console.log(JSON.stringify({ ok, mid, muted: { muted: muted?.muted } }, null, 2));
  if (!ok) process.exitCode = 1;
} finally {
  await browser.close();
}