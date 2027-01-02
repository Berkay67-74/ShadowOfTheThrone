import { chromium } from "playwright";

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
  await page.waitForTimeout(400);
  const box = await page.locator("#game-canvas").boundingBox();
  if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);

  for (let i = 0; i < 2400; i++) {
    const s = await state(page);
    if (s?.phase === "victory" || s?.phase === "defeat") break;
    await page.waitForTimeout(40);
  }

  const end = await state(page);
  if (end?.phase !== "victory" && end?.phase !== "defeat") {
    await page.evaluate(() => window.__sotGame?.debugSpawnWave6?.());
    for (let i = 0; i < 4000; i++) {
      const s = await state(page);
      if (s?.phase === "defeat") break;
      await page.waitForTimeout(40);
    }
  }

  const end2 = await state(page);
  if (end2?.phase !== "victory" && end2?.phase !== "defeat") throw new Error("no end screen");

  let reloaded = false;
  page.on("framenavigated", () => {
    reloaded = true;
  });

  await page.click("#btn-restart");
  await page.waitForTimeout(600);
  const after = await state(page);

  ok =
    !reloaded &&
    after?.phase === "playing" &&
    (after?.kills ?? 99) === 0 &&
    (after?.gold ?? 99) === 0 &&
    (after?.hp ?? 0) === 110 &&
    (after?.maxHp ?? 0) === 110 &&
    after?.music?.started === true;

  console.log(JSON.stringify({ ok, reloaded, endPhase: end2?.phase, after }, null, 2));
  if (!ok) process.exitCode = 1;
} finally {
  await browser.close();
}