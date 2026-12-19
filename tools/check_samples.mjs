// Checks the sample list's "instant" flag against what the agent really does: a case is flagged instant only if
// nothing looks odd in it, so the agent rates it Low without any explanation step. Run: node tools/check_samples.mjs
import { readFileSync, existsSync } from "node:fs";
import { prepare } from "../site/js/agent.js";
const R = "site/samples/agent/", man = JSON.parse(readFileSync(R + "manifest.json", "utf8"));
let failed = 0;
for (const c of man) {
  const d = R + c.id + "/", rd = (f) => (f && existsSync(d + f) ? readFileSync(d + f, "utf8") : undefined);
  const p = prepare({ name: c.id, figures: rd(c.figures), evidence: rd(c.evidence), register: rd(c.register), gstr2b: c.scans ? undefined : rd(c.gstr2b) });
  const instant = !p.prompt, ok = instant === !!c.instant;
  console.log(`${ok ? "ok  " : "FAIL"} ${c.id}: ${instant ? "nothing odd, rated Low at once" : "red flags, explained by the built-in rules"}${ok ? "" : `, but the manifest says instant=${!!c.instant}`}`);
  if (!ok) failed++;
}
const firstSlow = man.findIndex((c) => !c.instant), lastInstant = man.map((c) => !!c.instant).lastIndexOf(true);
if (firstSlow !== -1 && lastInstant > firstSlow) { console.log("FAIL instant cases are not all at the top"); failed++; }
console.log(failed ? `\n${failed} failed` : "\nall checks passed"); process.exit(failed ? 1 : 0);
