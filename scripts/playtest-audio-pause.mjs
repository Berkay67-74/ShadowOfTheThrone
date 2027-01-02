import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const mediaDir =
  process.env.PLAYTEST_MEDIA_DIR ??
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "playtest-media");
fs.mkdirSync(mediaDir, { recursive: true });

const browser = await chromium.launch({ headless: true, channel: "msedge" });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto("http://localhost:5173/", { waitUntil: "networkidle" });
await page.waitForTimeout(1000);
await page.click("#btn-start");
await page.waitForTimeout(1500);

const box = await page.locator("#game-canvas").boundingBox();
const cx = box.x + box.width / 2;
const cy = box.y + box.height / 2;

for (let i = 0; i < 25; i++) {
  const aim = await page.evaluate(() => window.__sotGame?.getEnemyAimScreen?.());
  if (aim) await page.mouse.move(aim.x, aim.y);
  await page.keyboard.down("w");
  await page.waitForTimeout(80);
  await page.keyboard.up("w");
  await page.keyboard.press("Space");
  await page.waitForTimeout(100);
}

await page.waitForTimeout(500);
const mid = await page.evaluate(() => window.__sotGame?.getDebugState?.());
await page.screenshot({ path: path.join(mediaDir, "07-gameplay-music.png") });

await page.keyboard.press("Escape");
await page.waitForTimeout(400);
await page.screenshot({ path: path.join(mediaDir, "08-pause-menu.png") });
const paused = await page.evaluate(() => window.__sotGame?.getDebugState?.());

await page.click("#btn-mute");
await page.waitForTimeout(150);
await page.click("#btn-mute");
await page.keyboard.press("Escape");
await page.waitForTimeout(300);
await page.screenshot({ path: path.join(mediaDir, "09-after-resume.png") });

const log = [
  `meshMode: ${mid?.meshMode}`,
  `living: ${mid?.living} kills: ${mid?.kills}`,
  `playerMeshes: check visually`,
  `paused: ${paused?.paused}`,
].join("\n");
fs.appendFileSync(path.join(mediaDir, "playtest-log.txt"), "\n--- glb-visibility ---\n" + log + "\n");
console.log(log);
await browser.close();
if (mid?.meshMode !== "gltf") process.exitCode = 1;
if ((mid?.living ?? 4) === 4 && (mid?.kills ?? 0) === 0) {
  console.warn("WARN: no combat progress in short test");
}