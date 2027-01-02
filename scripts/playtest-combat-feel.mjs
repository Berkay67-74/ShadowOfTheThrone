import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const mediaDir =
  process.env.PLAYTEST_MEDIA_DIR ??
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "playtest-media");

fs.mkdirSync(mediaDir, { recursive: true });

const getState = async (page) =>
  page.evaluate(() => window.__sotGame?.getDebugState?.() ?? null);

const countVisibleDamage = async (page) =>
  page.evaluate(() => {
    const layer = document.querySelector(".absolute.overflow-hidden.z-\\[15\\]");
    if (!layer) return { layer: false, visible: 0 };
    let visible = 0;
    for (const el of layer.querySelectorAll("span")) {
      const op = parseFloat(el.style.opacity || "0");
      if (op > 0.2 && el.textContent) visible++;
    }
    return { layer: true, visible };
  });

const aimAtEnemy = async (page) => {
  const pt = await page.evaluate(() => window.__sotGame?.getEnemyAimScreen?.() ?? null);
  if (pt) await page.mouse.move(pt.x, pt.y);
};

const browser = await chromium.launch({
  headless: true,
  channel: "msedge",
  args: ["--autoplay-policy=no-user-gesture-required"],
});

let ok = false;
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto("http://localhost:5173/", { waitUntil: "networkidle" });
  await page.click("#btn-start");
  await page.waitForTimeout(800);

  let hitBefore = 0;
  let sawFloaters = false;
  let sawHits = false;

  for (let i = 0; i < 120; i++) {
    const s = await getState(page);
    if (!s || s.phase !== "playing") break;

    await aimAtEnemy(page);
    await page.keyboard.down("w");
    await page.waitForTimeout(40);
    await page.keyboard.up("w");

    for (let a = 0; a < 3; a++) {
      await aimAtEnemy(page);
      await page.keyboard.press("Space");
      await page.waitForTimeout(50);
    }

    const hits = s.sfx?.hit ?? 0;
    if (hits > hitBefore) sawHits = true;
    hitBefore = hits;

    const dmg = await countVisibleDamage(page);
    if (dmg.visible > 0) sawFloaters = true;

    if (sawHits && sawFloaters) {
      await page.screenshot({
        path: path.join(mediaDir, "11-combat-feel.png"),
        fullPage: false,
      });
      ok = true;
      break;
    }
    await page.waitForTimeout(80);
  }

  const final = await getState(page);
  console.log(
    JSON.stringify(
      {
        ok,
        sawHits,
        sawFloaters,
        finalHits: final?.sfx?.hit ?? 0,
        phase: final?.phase,
      },
      null,
      2,
    ),
  );

  if (!ok) {
    await page.screenshot({
      path: path.join(mediaDir, "11-combat-feel-fail.png"),
      fullPage: false,
    });
    process.exitCode = 1;
  }
} finally {
  await browser.close();
}