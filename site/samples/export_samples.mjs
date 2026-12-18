// Writes each business demo's purchase register (CSV) and GSTR-2B (JSON) to disk,
// using the business prototype's own generator so the files match what it expects.
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import { join, dirname } from "node:path";
import { writeFileSync, mkdirSync } from "node:fs";

const [ , , pageUrl, outDir] = process.argv;
const req = createRequire(join(dirname(execSync("npm root -g", { encoding: "utf8" }).trim()), "node_modules", "noop.js"));
const puppeteer = (await import("file:///" + req.resolve("puppeteer-core").replace(/\\/g, "/"))).default;
const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
const page = await browser.newPage();
await page.goto(pageUrl, { waitUntil: "load" });
const files = await page.evaluate(() => Object.keys(DEMOS).map((k) => {
  const s = sampleFor(k), c = DEMOS[k].company;
  return { key: k, name: c.name, gstin: c.gstin, csv: s.csv, json: s.json };
}));
mkdirSync(outDir, { recursive: true });
for (const f of files) {
  const slug = f.name.split(" ")[0].toLowerCase();
  writeFileSync(join(outDir, `purchase_register_${slug}_nov2026.csv`), f.csv + "\n");
  writeFileSync(join(outDir, `GSTR2B_${f.gstin}_112026.json`), f.json + "\n");
  console.log(f.key, f.name, f.gstin, f.csv.split("\n").length - 1, "rows");
}
await browser.close();
