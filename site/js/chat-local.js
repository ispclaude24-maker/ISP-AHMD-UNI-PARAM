// The chatbot's built-in answers: used when the online AI cannot be reached. No network and no page code.
// answerLocally(question, report) reads the report's own tables and lists, plus a short GST glossary. It never makes up
// a figure: when neither has the answer, it says so.
import { parseReport, plain } from "./report-view.js";

const GLOSSARY = [
  [/gstr-?\s?2b|\b2b\b/i, "**GSTR-2B** is the monthly statement on the GST portal showing the credit a business can take. It is built from what its suppliers reported, so the business cannot edit it."],
  [/gstr-?\s?3b|\b3b\b/i, "**GSTR-3B** is the monthly summary return where a business declares its sales, claims its credit and pays the tax due. The business fills it in itself, so its claim needs checking."],
  [/gstr-?\s?1\b/i, "**GSTR-1** is the return where a supplier lists its sales invoices. Those invoices then appear in the buyer's GSTR-2B."],
  [/revers(al|e|ed)|180 days/i, "**Reversal** means giving back credit already taken, for example on blocked items, or when the supplier has not been paid within 180 days."],
  [/block(ed)? credit|ineligible|17\s?\(5\)/i, "**Blocked credit** is tax a business paid but may not claim, listed in section 17(5) of the CGST Act. Examples are most motor cars, club memberships and food."],
  [/\bitc\b|input tax credit|tax credit/i, "**Input tax credit (ITC)** is the GST a business paid on its purchases, which it can subtract from the GST it owes on its sales."],
  [/output tax/i, "**Output tax** is the GST a business owes on its own sales, before any credit is subtracted."],
  [/gstin|gst number/i, "A **GSTIN** is a business's 15-character GST number: 2 digits for the state, the 10-character PAN, then 3 more characters. The last one is a check character that catches typing mistakes."],
  [/e-?\s?way/i, "An **e-way bill** is the electronic permit for moving goods, generally needed above Rs 50,000. If goods were really delivered, there should be one."],
  [/hsn/i, "An **HSN code** is the standard number for a type of goods. For example, 8703 is motor cars."],
  [/circular/i, "**Circular trading** is related businesses passing invoices around to inflate sales and purchases, with little or no real trade."],
  [/fake|bogus/i, "**Fake invoices** claim credit with no real goods or services behind them, often from shell or cancelled suppliers."],
  [/timing/i, "A **timing gap** means a supplier filed late, so the credit appears in a later month's GSTR-2B."],
  [/clerical|typ(o|ing)/i, "A **clerical error** is a typing or classification mistake, such as one wrong character in a supplier's GSTIN."],
  [/not filing|non-?filer/i, "**Supplier not filing** means a real supplier has stopped filing GST returns, so the buyer's credit is not backed."],
  [/reconcil/i, "**Reconciliation** is comparing the business's own purchase register with GSTR-2B, invoice by invoice, to find what does not match."],
  [/purchase register|\bbooks\b/i, "The **purchase register** is the business's own list of what it bought: supplier, invoice number, date and tax."],
  [/red flag/i, "A **red flag** is something unusual in the figures. It is a reason to check, not proof of fraud."],
  [/credit note/i, "A **credit note** is issued by a supplier to reduce an earlier invoice, for example after a return of goods. It lowers the credit too."],
  [/cgst|sgst|igst/i, "**CGST and SGST** are the central and state halves of GST on a sale within one state. **IGST** is the single tax on a sale between states."],
  [/\bgst\b/i, "**GST** is India's goods and services tax. A business charges it on sales and subtracts the GST it paid on purchases."],
  [/independent|statement/i, "**Independent evidence** comes from records the borrower cannot control, such as the GST portal, e-way bills or bank statements. A **statement** is something the borrower or a supplier says. It can raise a question but never settles one."],
  [/\bocr\b|scan(ned)?/i, "**OCR** reads the text from an invoice photo. It can misread characters, so doubtful fields are listed for a person to check."],
];
const PATTERNS = [["Fake invoices", /fake|bogus|fraud|genuine|shell/i], ["Circular trading", /circular|related part/i], ["Blocked or ineligible credit", /block|ineligible/i],
  ["Clerical error", /clerical|typo|typing|data entry/i], ["Supplier not filing", /not filing|non-?filer|stopped filing/i], ["Timing gap", /timing|filed? late|late fil|\b(later|next month)\b/i]];
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const MEANS = { High: "High means independent evidence supports a serious explanation.", Watch: "Watch means the figures look odd, but independent evidence does not support a serious explanation so far.",
  Low: "Low means nothing looks odd in the figures, or independent evidence contradicts every serious explanation." };
const STOP = new Set("the a an is are was were be been do does did of to in on for and or it its this that these those what which who whom whose why how when where can could should would will me my i you your we our they them he she there here with from by as at about any all some tell show give explain please report borrower company case say says much many have has had not no so if than then get got more most just also".split(" "));
const norm = (s) => String(s).toUpperCase().replace(/[^A-Z0-9]/g, "");
const stem = (w) => w.replace(/(ies)$/, "y").replace(/(ing|ed|es|s)$/, "");
const words = (s) => (String(s).toLowerCase().match(/[a-z0-9]+/g) || []).filter((w) => w.length > 2 && !STOP.has(w)).map(stem);
const bullets = (a) => a.map((x) => `- ${x}`).join("\n");
const cut = (s, n = 260) => (s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : s);

/** The report's own tables and lists as plain data. */
export function readReport(md) {
  const f = { name: "", level: "", reason: "", months: [], gap: "", flags: [], tests: [], evidence: [], checks: [], questions: [], measures: {}, suppliers: [], invoices: [] };
  let section = "", label = "";
  for (const b of parseReport(md)) {
    if (b.k === "h1") f.name = b.text.replace(/^LedgerLens report:\s*/i, "");
    else if (b.k === "h2") { section = b.text.toLowerCase(); label = ""; }
    else if (b.k === "label") label = b.text;
    else if (b.k === "p") {
      const t = plain(b.text), r = /^\*\*(\w+)\*\*:\s*(.+)$/.exec(b.text);
      if (/risk rating/.test(section) && r) { f.level = r[1]; f.reason = plain(r[2]); }
      if (/^Gap across/.test(t)) f.gap = t;
    } else if (b.k === "ul" && /looks odd/.test(section)) f.flags = b.items.map((x) => plain(x.text));
    else if (b.k === "ol" && /next checks/.test(section)) f.checks = b.items.map((x) => plain(x.replace(/\s*_Settles:.*?\._\s*/, " ")));
    else if (b.k === "ol" && /questions/.test(section)) f.questions.push({ who: label, list: b.items.map(plain) });
    else if (b.k === "table") {
      const rows = b.rows.map((r) => r.map(plain)), h = b.head.map(plain);
      if (h[0] === "Month") f.months = rows; else if (h[0] === "Explanation") f.tests = rows; else if (h[0] === "ID") f.evidence = rows;
      else if (h[0] === "Measure") f.measures = Object.fromEntries(rows); else if (h[0] === "Supplier") f.suppliers = rows; else if (h[0] === "Status") f.invoices = rows;
    }
  }
  return f;
}

const invoiceLine = (r) => `**${r[2]}** from ${r[1]}, dated ${r[3]}: ${r[0]}. Tax in the books ${r[4]}, in GSTR-2B ${r[5] === "-" ? "nothing" : r[5]}, at risk ${r[6]}.`;
const supplierLine = (r) => `**${r[0]}** (${r[1]}): ${r[2]} invoice${r[2] === "1" ? "" : "s"}, ${r[3]} at risk.`;
const testLine = (r) => `**${r[0]}**: ${r[2].toLowerCase()}. ${r[4]}`;
const monthLine = (r) => `In **${r[0]}**, credit claimed was Rs ${r[1]} and GSTR-2B backed Rs ${r[2]}. The gap was Rs ${r[3]} (${r[4]}).`;
const pct = (r) => parseFloat(r[4]) || (/all/i.test(r[4]) ? Infinity : 0);

export function answerLocally(question, report) {
  const q = String(question).trim(), f = readReport(report), n = norm(q), has = (re) => re.test(q);
  const define = has(/^\s*(what('?s| is| are| does| do)|define|explain|meaning)\b|\bmean(s|ing)?\b|stand for|full form/i), term = GLOSSARY.find(([re]) => re.test(q));
  const rating = f.level ? `**${f.name}** is rated **${f.level}**. ${f.reason}` : `The report does not show a rating for **${f.name}**.`;
  const supported = f.tests.filter((r) => /^supported/i.test(r[2]));
  const noInvoices = "This case has no purchase register, so the report has no supplier or invoice list. Add a purchase register and the GSTR-2B file, then run it again.";

  if (has(/^\s*(hi|hello|hey|namaste|good (morning|afternoon|evening))\b[\s!.,]*$/i)) return `Hello! Ask me about the report for **${f.name}**, or what a GST term means.`;
  if (has(/^\s*(thanks?|thank you|ok(ay)?|great|cool)\b[\s!.,]*(you)?[\s!.]*$/i)) return "You're welcome. Ask me anything else about this report.";
  if (has(/who (are|made|built) (you|this)|what (are|can) you|your name|^help\b/i)) return "I'm the LedgerLens assistant. I can explain the rating, the gap, each supplier or invoice, the evidence, what to check next, and GST terms.";

  // something named in the question: an invoice, a supplier, an evidence ID, a month
  const inv = f.invoices.filter((r) => n.includes(norm(r[2])) && norm(r[2]).length > 2);
  if (inv.length) return bullets(inv.map(invoiceLine));
  const asked = q.match(/\b[A-Z]{1,4}[-/]\d{2,}\b/i);
  if (asked && !/gstr|hsn/i.test(asked[0])) return f.measures["Invoices compared"] ? `Invoice **${asked[0].toUpperCase()}** is not among those that need attention. The report lists only invoices with a problem, so it either matched or is not in this case.` : noInvoices;
  const asks = ` ${(q.toLowerCase().match(/[a-z0-9]+/g) || []).join(" ")} `, names = [...new Set([...f.suppliers.map((r) => r[0]), ...f.questions.map((x) => x.who).filter((w) => w && !/^borrower$/i.test(w))])];
  const sup = names.filter((s) => { const w = s.toLowerCase().match(/[a-z0-9]+/g) || []; return asks.includes(` ${w.slice(0, 2).join(" ")} `) || (w[0]?.length > 4 && asks.includes(` ${w[0]} `)); });
  const byGstin = f.suppliers.filter((r) => n.includes(r[1])).map((r) => r[0]);
  for (const s of new Set([...sup, ...byGstin])) {
    const row = f.suppliers.find((r) => r[0] === s), ev = f.evidence.filter((r) => r[3].includes(s) && !/^M/.test(r[0])), rows = f.invoices.filter((r) => r[1] === s);
    return bullets([...(row ? [supplierLine(row)] : []), ...rows.map((r) => `Invoice ${r[2]}: ${r[0]}, ${r[6]} at risk.`), ...ev.map((r) => `${r[3]} (${r[0]}, ${r[1]}${/^Statement/.test(r[2]) ? ", a statement, so not proof" : ""})`)]);
  }
  const ids = (q.match(/\b[EM]\d{1,2}\b/gi) || []).map((x) => x.toUpperCase()), ev = f.evidence.filter((r) => ids.includes(r[0]));
  if (ev.length) return bullets(ev.map((r) => `**${r[0]}** (${r[1]}): ${r[3]}${/^Statement/.test(r[2]) ? " This is a statement, so it is not proof." : ""}`));
  const month = f.months.filter((r) => { const m = MONTHS[+r[0].slice(5) - 1]; return q.includes(r[0]) || (m === "may" ? /\bMay\b/.test(q) : new RegExp(`\\b(${m}|${m.slice(0, 3)})\\b`, "i").test(q)); });
  if (month.length) return bullets(month.map(monthLine));

  // questions a person must decide, and questions about proof
  if (has(/\b(approve|reject|sanction|grant|lend|give)\b.*\b(loan|credit line|money|them|him|her|it)\b|\bloan\b|should (we|i|the bank) (lend|approve|reject)/i))
    return `That decision belongs to a person, not to me. What the report shows: ${rating}${f.checks.length ? ` Before deciding, start with this check: ${cut(f.checks[0])}` : ""}`;
  if (has(/\b(proof|prove[ds]?|proven|guilty|fraud|crime|criminal|illegal|cheat\w*|trust)\b/i))
    return `The report does not prove fraud. A red flag is a reason to check. ${rating}${supported.length ? `\n\n${bullets(supported.map(testLine))}` : ""}`;

  if (define && term && !has(/red flags|\b(this|here|their|his|her|total|gap|worst|biggest|highest|status|at risk)\b/i)) return term[1];
  const hyp = PATTERNS.filter(([, re]) => re.test(q)).map(([name]) => f.tests.find((r) => r[0].startsWith(name))).filter(Boolean);
  if (hyp.length) return bullets(hyp.map(testLine));

  // what the independent records say about payment, delivery or registration
  const topics = [[/\b(pay|paid|pays|payments?|bank)\b/i, /payment|\bpaid\b/i], [/\b(deliver\w*|goods|e-?way|transport\w*|moved)\b/i, /e-?way|deliver/i], [/\b(cancel\w*|registered|registrations?|active)\b/i, /cancel|regist/i]];
  const about = f.evidence.filter((x) => !/^M/.test(x[0]) && !/^Statement/.test(x[2]) && topics.some(([ask, says]) => ask.test(q) && says.test(x[3])));
  if (about.length) return bullets(about.map((x) => `${x[3]} (${x[0]}, ${x[1]})`));
  if (has(/\b(next|first|check|verify|investigat\w*|do now|steps?|action|fix|solve|resolve)\b/i) && !has(/evidence|already|has been/i)) return f.checks.length ? `Check these, most serious first:\n\n${f.checks.map((c, i) => `${i + 1}. ${cut(c)}`).join("\n")}` : "The report lists no next checks, because nothing looks odd in the GST figures.";
  if (has(/\bquestions?\b|\bask\b/i)) return f.questions.length ? f.questions.map((x) => `**${x.who}**\n\n${bullets(x.list)}`).join("\n\n") : "The report lists no questions to ask, because nothing looks odd in the GST figures.";
  if (has(/\b(e-?mails?|write to|contact|follow.?up)\b/i)) return f.suppliers.length ? `These suppliers have invoices to follow up:\n\n${bullets(f.suppliers.map((r) => `**${r[0]}**: ${r[3]} at risk, suggested tone ${r[4]}.`))}\n\nThe drafts are in “Email the suppliers” on this page.` : "No supplier in this report needs an email.";
  if (has(/\b(summar\w*|overview|brief|in short|tl;?dr|overall|about this|key points?)\b/i)) return `${rating}\n\n${bullets([f.gap, ...f.flags.slice(0, 3), ...supported.map(testLine)].filter(Boolean))}`;
  if (has(/\b(rating|rated|risky?|score|level|high|low|watch|safe)\b/i) && !has(/at risk|highest|lowest/i)) return `${rating}${supported.length ? `\n\n${bullets(supported.map(testLine))}` : ""}${MEANS[f.level] ? `\n\n${MEANS[f.level]}` : ""}`;
  if (has(/\bsuppliers?|vendors?|part(y|ies)\b/i)) return f.suppliers.length ? `${f.suppliers.length} supplier${f.suppliers.length > 1 ? "s have" : " has"} credit at risk:\n\n${bullets(f.suppliers.map(supplierLine))}` : f.measures["Invoices compared"] ? "No supplier has credit at risk. Every invoice in the books matches GSTR-2B." : `${noInvoices}\n\nWhat the evidence says:\n\n${bullets(f.evidence.map((r) => `${r[3]} (${r[0]}, ${r[1]})`))}`;
  if (has(/\binvoices?|bills?\b|unmatched|mismatch|missing|matched/i)) {
    const m = f.measures; if (!m["Invoices compared"]) return noInvoices;
    return `${m["Invoices compared"]} invoices were compared and ${m.Matched} matched.${f.invoices.length ? `\n\n${bullets(f.invoices.slice(0, 8).map(invoiceLine))}${f.invoices.length > 8 ? `\n\n${f.invoices.length - 8} more are in the reconciliation table above.` : ""}` : ""}`;
  }
  if (has(/\b(evidence|records?|sources?)\b/i)) return bullets(f.evidence.filter((r) => !/^M/.test(r[0])).map((r) => `**${r[0]}** (${r[1]}): ${r[3]}`)) || "The report has no evidence items.";
  if (has(/\b(gap|worst|biggest|highest|amount|how much|money|rupees|at risk|backed|claimed|total|difference|month|trend|increas\w*|grow\w*)\b/i)) {
    const worst = [...f.months].sort((a, b) => pct(b) - pct(a))[0], m = f.measures;
    return bullets([f.gap, worst && pct(worst) > 0 ? `Widest month: ${monthLine(worst)}` : "", m["ITC at risk"] ? `Checked invoice by invoice: ${m["ITC in the books"]} in the books, ${m["ITC backed by GSTR-2B"]} backed, ${m["ITC at risk"]} at risk.` : ""].filter(Boolean));
  }
  if (has(/\b(flags?|odd|wrong|problems?|issues?|suspicious|unusual|concern\w*|alert)\b/i)) return f.flags.length ? bullets(f.flags) : "Nothing looks odd in the GST figures.";
  if (has(/\b(accura\w*|reliable|how (do|does) (you|it|ledgerlens)|work)\b/i)) return "LedgerLens compares credit claimed with what GSTR-2B backs, then tests six explanations against independent records. Fixed rules set the rating. It can be wrong, so a person should check the evidence before acting.";
  if (term) return term[1];

  // otherwise: the lines of the report that share the most words with the question
  const want = [...new Set(words(q))], pool = [...f.flags, ...f.tests.map(testLine), ...f.evidence.map((r) => `${r[3]} (${r[0]}, ${r[1]})`), ...f.checks, ...f.questions.flatMap((x) => x.list)];
  const hits = pool.map((t) => { const w = new Set(words(t)); return [want.filter((x) => w.has(x)).length, t]; }).filter(([s]) => s >= Math.min(2, Math.ceil(want.length / 2)) && s > 0).sort((a, b) => b[0] - a[0]).slice(0, 3);
  if (hits.length) return `The closest the report comes to that:\n\n${bullets(hits.map(([, t]) => cut(t)))}`;
  return "I can't answer that without the online AI. For now I can explain this report (its rating, gap, suppliers, invoices, evidence and next checks) and GST terms.";
}
