// Records a ~30 s walkthrough of the live LedgerLens expo site to demo.webm.
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import { join, dirname } from "node:path";

const [ , , outPath, ffmpegPath] = process.argv;
const req = createRequire(join(dirname(execSync("npm root -g", { encoding: "utf8" }).trim()), "node_modules", "noop.js"));
const puppeteer = (await import("file:///" + req.resolve("puppeteer-core").replace(/\\/g, "/"))).default;

const BASE = "https://ispclaude24-maker.github.io/ISP-AHMD-UNI-PARAM/site/";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--hide-scrollbars", "--force-device-scale-factor=1"],
  defaultViewport: { width: 1280, height: 720 },
});
const page = await browser.newPage();
await page.setCacheEnabled(false);

const go = async (path) => {
  await page.goto(BASE + path, { waitUntil: "networkidle0" });
  await page.evaluate(() => document.fonts.ready);
};
// Smooth scroll so the element's top sits `offset` px below the sticky bar.
const scrollTo = async (selector, offset = 90, ms = 1400) => {
  await page.evaluate(async (sel, off, dur) => {
    const el = document.querySelector(sel);
    const start = scrollY, end = el.getBoundingClientRect().top + scrollY - off;
    const t0 = performance.now();
    await new Promise((done) => {
      const step = (t) => {
        const k = Math.min(1, (t - t0) / dur), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
        scrollTo(0, start + (end - start) * e);
        k < 1 ? requestAnimationFrame(step) : done();
      };
      requestAnimationFrame(step);
    });
  }, selector, offset, ms);
};


// 1. Home: pitch and the turning 3D ledger. Start rolling once the chart is drawn.
await go("index.html");
await page.waitForSelector(".ledger3d.is-3d", { timeout: 15000 });
await sleep(1300);
const rec = await page.screencast({ path: outPath, ffmpegPath });
await sleep(5500);
// 2. The borrower's story against the records.
await scrollTo(".ba", 170);
await sleep(3500);
// 3. How it works: the six steps.
await go("how.html");
await sleep(600);
await scrollTo(".pipe", 230);
await sleep(3800);
// 4. Try it: the live sandbox, one case from red flags to report.
await go("try.html");
await sleep(400);
await scrollTo(".sandbox", 80);
const frame = await (await page.$(".sandbox iframe")).contentFrame();
await frame.waitForSelector("body");
for (const [hash, wait] of [["fake_invoices/case", 1800], ["fake_invoices/flags", 3000], ["fake_invoices/ask", 2400], ["fake_invoices/report", 3200]]) {
  await frame.evaluate((h) => { location.hash = h; scrollTo(0, 0); }, hash);
  await sleep(wait);
}
// 5. Trust: the numbers.
await go("trust.html");
await sleep(400);
await scrollTo(".figure-row", 260);
await sleep(3200);
// 6. Back to the pitch.
await go("index.html");
await page.waitForSelector(".ledger3d.is-3d", { timeout: 15000 });
await sleep(3500);

await rec.stop();
await browser.close();
console.log("recorded", outPath);
