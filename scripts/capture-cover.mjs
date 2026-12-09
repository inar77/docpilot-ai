// Portfolio cover from the current demo UI, in the frame of the earlier cover: docs/portfolio/cover-header.png
// is its 1000×100 teal bar and dark header with the title, and the product screenshot fills the 1000×650 below.
// Start the app first (npm run build && npm run start), then:
//   npm run portfolio:cover             → docs/portfolio/cover.png (library: a code found in document text)
//   npm run portfolio:cover assistant   → docs/portfolio/cover-assistant.png (answer fragments and the PDF page)
import { chromium } from "@playwright/test";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";

const scene = process.argv[2] || "library";
if (!["library", "assistant"].includes(scene)) throw new Error("Expected library or assistant");
const app = process.env.APP_URL || "http://localhost:3200";
const file = name => new URL(`../docs/portfolio/${name}`, import.meta.url).pathname.replace(/^\/(?:([A-Z]):)/, "$1:");
const executablePath = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome"].find(existsSync);
const COVER = { width: 1000, height: 750, header: 100 };
// Wide enough for the desktop layout (1180 px and up); the main column is then about 1000 px, shown close to 1:1.
const VIEWPORT = { width: 1200, height: 900 };

const browser = await chromium.launch({ executablePath, headless: true });
try {
  const measure = await browser.newPage({ viewport: VIEWPORT });
  await measure.goto(`${app}/demo`);
  const { width } = await measure.locator("#main-content").boundingBox();
  await measure.close();
  // Rendered at the cover's own scale, so text is drawn at its final size instead of being resampled.
  const scale = COVER.width / width;
  const page = await browser.newPage({ viewport: VIEWPORT, deviceScaleFactor: scale, reducedMotion: "reduce" });
  await page.goto(`${app}/demo`);
  if (scene === "library") {
    await page.getByRole("button", { name: /^Dokumenty/ }).first().click();
    await page.getByLabel("Filtruj dokumenty").fill("F0012");
    await page.locator(".content-hit mark").first().waitFor();
  } else {
    await page.getByLabel("Pytanie do dokumentacji").fill("Co oznacza błąd F12?");
    await page.getByRole("button", { name: "Szukaj w dokumentach" }).click();
    await page.locator(".keyword-result").first().click();
    await page.waitForFunction(() => document.querySelector('[data-testid="pdf-canvas"]')?.getAttribute("data-rendered") === "true");
    // Start the cover at the question, also if the conversation has scrolled.
    await page.locator(".transcript").evaluate(element => element.scrollTo({ top: 0, behavior: "instant" }));
  }
  await page.mouse.move(0, 0);
  const main = await page.locator("#main-content").boundingBox();
  const shot = await page.screenshot({ clip: { x: main.x, y: main.y, width: main.width, height: (COVER.height - COVER.header) / scale }, animations: "disabled" });
  const frame = await browser.newPage({ viewport: { width: COVER.width, height: COVER.height } });
  const image = (bytes, height) => `<img src="data:image/png;base64,${bytes.toString("base64")}" style="display:block;width:${COVER.width}px;height:${height}px">`;
  await frame.setContent(`<body style="margin:0">${image(await readFile(file("cover-header.png")), COVER.header)}${image(shot, COVER.height - COVER.header)}</body>`);
  const output = scene === "library" ? "cover.png" : "cover-assistant.png";
  await frame.screenshot({ path: file(output) });
  console.log(`Saved docs/portfolio/${output} (${COVER.width}×${COVER.height}).`);
} finally { await browser.close(); }
