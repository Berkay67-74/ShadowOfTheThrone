import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const mediaDir =
  "C:\\Users\\berkay\\AppData\\Local\\Cursor\\AgentStores\\cursor_agent_stores\\bc-5677d0f8-e439-4c2a-bc27-aa5b31f4e14e\\files\\media\\playtest";

fs.mkdirSync(mediaDir, { recursive: true });

const skillState = (page, idx) =>
  page.evaluate((i) => {
    const slot = document.querySelector(`.skill-slot[data-skill="${i}"]`);
    if (!slot) return null;
    const num = slot.querySelector(".skill-cd-num");
    const key = slot.querySelector(".skill-key");
    const keyVis = key ? getComputedStyle(key).visibility : "visible";
    return {
      cooling: slot.classList.contains("skill-cooldown"),
      ready: slot.classList.contains("skill-ready"),
      numText: num?.textContent ?? "",
      numVisible: parseFloat(num?.style.opacity || "0") > 0.5,
      keyHidden: keyVis === "hidden",
      keyVisible: keyVis !== "hidden",
    };
  }, idx);

const browser = await chromium.launch({
  headless: true,
  channel: "msedge",
  args: ["--autoplay-policy=no-user-gesture-required"],
});

let ok = false;
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const base = process.env.SOT_DEV_URL ?? "http://localhost:5173/";
  await page.goto(base, { waitUntil: "networkidle" });
  await page.click("#btn-start");
  await page.waitForTimeout(600);
  const box = await page.locator("#game-canvas").boundingBox();
  if (box) {
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  }
  await page.waitForTimeout(80);

  await page.keyboard.press("1");
  await page.waitForTimeout(120);
  const cooling = await skillState(page, 0);

  await page.screenshot({
    path: path.join(mediaDir, "12-skill-cooldown-active.png"),
    fullPage: false,
  });

  await page.waitForTimeout(4200);
  const ready = await skillState(page, 0);

  await page.screenshot({
    path: path.join(mediaDir, "13-skill-ready-glow.png"),
    fullPage: false,
  });

  ok =
    cooling?.cooling === true &&
    cooling.ready === false &&
    cooling.numVisible === true &&
    cooling.keyHidden === true &&
    ready?.ready === true &&
    ready.cooling === false &&
    ready.keyVisible === true &&
    ready.numVisible === false;

  console.log(
    JSON.stringify(
      {
        ok,
        cooling,
        ready,
        shots: [
          path.join(mediaDir, "12-skill-cooldown-active.png"),
          path.join(mediaDir, "13-skill-ready-glow.png"),
        ],
      },
      null,
      2,
    ),
  );

  if (!ok) process.exitCode = 1;
} finally {
  await browser.close();
}