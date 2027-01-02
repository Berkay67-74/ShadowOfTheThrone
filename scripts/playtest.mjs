import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const mediaDir =
  process.env.PLAYTEST_MEDIA_DIR ??
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "playtest-media");

fs.mkdirSync(mediaDir, { recursive: true });

const logs = [];
const shot = async (page, name) => {
  const p = path.join(mediaDir, `${name}.png`);
  await page.screenshot({ path: p, fullPage: false });
  logs.push(`screenshot: ${p}`);
  return p;
};

const getState = async (page) =>
  page.evaluate(() => window.__sotGame?.getDebugState?.() ?? null);

const aimAtEnemy = async (page) => {
  const pt = await page.evaluate(() => window.__sotGame?.getEnemyAimScreen?.() ?? null);
  if (pt) await page.mouse.move(pt.x, pt.y);
};

const browser = await chromium.launch({
  headless: true,
  channel: "msedge",
  args: ["--autoplay-policy=no-user-gesture-required"],
});

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });

  await page.goto("http://localhost:5173/", { waitUntil: "networkidle" });
  await page.click("#btn-start");
  await page.waitForTimeout(600);

  const box = await page.locator("#game-canvas").boundingBox();
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;

  await shot(page, "02-combat-start");

  for (let tick = 0; tick < 1600; tick++) {
    const s = await getState(page);
    if (!s) break;
    if (s.phase === "victory") break;
    if (s.phase === "defeat") break;

    await aimAtEnemy(page);

    if (s.betweenWaves) {
      await page.waitForTimeout(120);
      continue;
    }

    if (s.living > 0) {
      if (s.pz > 12) {
        await page.keyboard.down("w");
        await page.waitForTimeout(60);
        await page.keyboard.up("w");
      } else if (Math.abs(s.px) > 12) {
        const key = s.px > 0 ? "a" : "d";
        await page.keyboard.down(key);
        await page.waitForTimeout(60);
        await page.keyboard.up(key);
      }

      if (s.hp < 65) await page.keyboard.press("3");
      if (s.hp < 50 || (s.wave === 2 && s.living >= 3)) {
        await page.keyboard.press("2");
        await aimAtEnemy(page);
        await page.keyboard.down("w");
        await page.waitForTimeout(100);
        await page.keyboard.up("w");
      }

      for (let a = 0; a < 4; a++) {
        await aimAtEnemy(page);
        await page.keyboard.press("Space");
        await page.waitForTimeout(65);
      }
      await page.keyboard.press("1");
      await page.waitForTimeout(200);
    }

    if (tick === 40) {
      await page.keyboard.press("i");
      await page.waitForTimeout(150);
      await shot(page, "04-inventory");
      await page.keyboard.press("i");
    }

    await page.waitForTimeout(80);
  }

  const final = await getState(page);
  logs.push(JSON.stringify(final, null, 2));

  if (final?.phase === "victory" && final.kills >= 9 && final.defeatedWaves >= 2) {
    await shot(page, "06-victory");
    logs.push(`REAL VICTORY kills=${final.kills} wave=${final.wave} defeatedWaves=${final.defeatedWaves}`);
  } else if (final?.phase === "defeat") {
    await shot(page, "05-defeat");
    logs.push(`DEFEAT kills=${final.kills} wave=${final.wave}`);
  } else {
    await shot(page, "05-timeout");
    logs.push(`TIMEOUT phase=${final?.phase} kills=${final?.kills}`);
  }

  const reportPath = path.join(mediaDir, "playtest-log.txt");
  fs.writeFileSync(reportPath, logs.join("\n"), "utf8");
  console.log(logs.join("\n"));

  if (final?.phase !== "victory" || final.kills < 9 || final.defeatedWaves < 2) {
    console.error("FAIL: need real campaign victory with 9+ kills");
    process.exitCode = 1;
  }
} finally {
  await browser.close();
}