import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const mediaDir =
  "C:\\Users\\berkay\\AppData\\Local\\Cursor\\AgentStores\\cursor_agent_stores\\bc-5677d0f8-e439-4c2a-bc27-aa5b31f4e14e\\files\\media\\playtest";

const browser = await chromium.launch({ headless: true, channel: "msedge" });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));

await page.goto("http://localhost:5173/", { waitUntil: "networkidle" });
await page.click("#btn-start");
await page.waitForTimeout(500);

const box = await page.locator("#game-canvas").boundingBox();

for (let tick = 0; tick < 200; tick++) {
  const aim = await page.evaluate(() => window.__sotGame?.getEnemyAimScreen?.());
  if (aim) await page.mouse.move(aim.x, aim.y);
  await page.keyboard.down("w");
  await page.keyboard.down("d");
  await page.waitForTimeout(40);
  await page.keyboard.up("w");
  await page.keyboard.up("d");
  for (let j = 0; j < 2; j++) await page.keyboard.press("Space");
  if (tick % 15 === 0) await page.keyboard.press("1");
  if (tick === 120) {
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(mediaDir, "10-audio-stress.png") });
  }
  await page.waitForTimeout(30);
}

await page.waitForTimeout(300);
const s = await page.evaluate(() => window.__sotGame?.getDebugState?.());

if (!(await page.evaluate(() => window.__sotGame?.getDebugState?.()?.paused))) {
  await page.keyboard.press("Escape");
}
await page.waitForTimeout(200);
await page.evaluate(() => document.getElementById("btn-mute")?.click());
await page.waitForTimeout(150);
const muted = await page.evaluate(() => window.__sotGame?.getDebugState?.());
await page.evaluate(() => document.getElementById("btn-mute")?.click());
await page.keyboard.press("Escape");

const report = {
  toneContext: s?.toneContext,
  sfxTotal: s?.sfxTotal,
  footstep: s?.sfx?.footstep,
  attack: s?.sfx?.attack,
  hit: s?.sfx?.hit,
  errors: errors.length,
  mutedWorks: muted?.muted === true,
  phase: s?.phase,
};
const notePath = path.join(
  "C:\\Users\\berkay\\AppData\\Local\\Cursor\\AgentStores\\cursor_agent_stores\\bc-5677d0f8-e439-4c2a-bc27-aa5b31f4e14e\\files\\internal",
  "audio-distortion-fix.md",
);

const body = `---
cursor:
  subagentId: "bc-1da6ab22-e1e0-575e-8177-a1b2b00529f3"
---

# Audio distortion fix

## Cause
Every SFX call allocated new \`Tone.*Synth\`, \`Filter\`, and \`Oscillator\` nodes with no \`dispose()\`. Heavy combat created hundreds of parallel voices → CPU overload, clipping, dropouts while music loop also ran.

## Fix
Pooled voices in \`GameAudio.unlock()\`, reuse via \`triggerAttackRelease\`. \`Limiter\` + \`Compressor\` on buses; shorter drone releases + \`releaseAll\` before chord; master ~0.92.

## Stress test (browser)
\`\`\`json
${JSON.stringify(report, null, 2)}
\`\`\`

Screenshot: \`media/playtest/10-audio-stress.png\`
`;

fs.writeFileSync(notePath, body, "utf8");
fs.appendFileSync(path.join(mediaDir, "playtest-log.txt"), "\n--- audio stress ---\n" + JSON.stringify(report) + "\n");
console.log(report);
await browser.close();
if (s?.toneContext !== "running") process.exitCode = 1;
if (errors.length) process.exitCode = 1;
if (!muted?.muted) process.exitCode = 1;