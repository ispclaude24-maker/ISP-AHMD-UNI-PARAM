// The built-in analyst: answers a case on the spot, with no AI and no network.
// It does what the Claude prompt asks, with fixed rules: sort the evidence into independent records and
// statements, test the six known explanations against the independent records and the matching results,
// and list next checks and questions. The answer has the same shape as Claude's, so it goes through the same
// checks (a statement can never support or contradict anything) and the same rating rules.
//
// It reads evidence text for known signs, so it is only as good as the wording it is given. It never invents
// evidence, and when the signs are thin it says "untested" rather than guessing. Claude is the optional,
// deeper second opinion.
import DATA from "./agent-data.js";
import { MATCHED, MISSING_IN_2B, AMOUNT_MISMATCH, WRONG_GSTIN } from "./agent.js";

export const BY_RULES = "LedgerLens's built-in rules";
const INDEPENDENT_SOURCES = DATA.INDEPENDENT_SOURCES;

const SIGNS = {
  late: /(fil(ed|ing|e)|returns?)\b[^.]{0,60}\b(late|after the due date|delayed)|late(ly)?[- ]fil|will (now )?appear[^.]{0,50}(next|later|following|january|february|march|april|may|june)|appear(s|ed)? in[^.]{0,50}gstr-?2b[^.]{0,40}(next|later|following|january|february|march|april|may|june)/i,
  stoppedFiling: /no gstr-?1\b[^.]{0,40}since|fil(ed|ing)? no (gstr|returns?)|(have|has|had) not filed|not filing|stopped filing|returns? (are|is|were) overdue|overdue[^.]{0,20}return|non-?filer|defaulter|gstr-?3b[^.]{0,40}overdue/i,
  cancelled: /cancel+ed|suspended|revoked|struck off|registration (was )?(withdrawn|surrendered)/i,
  noEway: /\bno e-?way bills?\b|e-?way bills?[^.]{0,40}\b(were|was|are|is) not\b|without (any )?e-?way|no e-?way|\b(zero|nil|not a single) e-?way/i,
  ewayExist: /e-?way bills? (exist|exists|were generated|are available|match|matched|raised|were raised)|e-?way bills? for (every|all|each)|vehicle numbers? (and dates )?match/i,
  noPay: /\bno payments?\b[^.]{0,70}(appear|found|made|seen|traced|to|from)|never paid|nothing (was )?paid|no (bank )?transfers?\b/i,
  paid: /payments?[^.]{0,70}(cleared|matched|received|rtgs|neft|upi|cheque|registered account)|paid (by|through|via|using) (rtgs|neft|upi|cheque|bank)|(rtgs|neft)[^.]{0,30}(cleared|paid)/i,
  activeFiling: /fil(ed|e|es)[^.]{0,30}\bon time\b|filing (is |was )?(regular|on time)|registrations? (is |are |remain )?(active|valid)|(active|valid) registrations?/i,
  sharedDir: /same (two |three |four |\d )?directors?|common directors?|same registered address|shared (directors?|address)|same (pan|phone number|email|ip address)|\bshare[sd]?\b[^.]{0,30}\b(one|the same|a single|an?)\b[^.]{0,20}(registered )?(address|director)|\bone director\b/i,
  roundTrip: /(returns?|comes? back|goes? back|sent back|flows? back)[^.]{0,50}(customer|same (party|account)|origin)|round[- ]?trip|circular|almost the same amount[^.]{0,60}(leaves|returns|paid|sent)|same amount[^.]{0,40}(leaves|returns)/i,
  sameVehicle: /same (two |three |\d )?vehicles?( numbers?)?|same vehicle numbers?/i,
  lowCash: /cash (gst|tax)( paid)?[^.]{0,40}(under|below|less than|only)\s*\d+\s*%|almost no (gst|tax)[^.]{0,30}cash|(gst|tax) paid in cash[^.]{0,30}(under|below|less than)/i,
  blocked: /\bhsn\s*(8703|8702|8711|9963|9965)\b|motor (cars?|vehicles?)|\bclub\b|membership|\bhotel\b|restaurant|food and beverage|outdoor catering|beauty|health (club|service)|life insurance|personal (use|consumption)|\bgifts?\b|free samples|section 17\(5\)|blocked credit/i,
  claimedBlocked: /credit|itc|claimed|invoice|gstr-?2b|availed|taken/i,
  noReversal: /no (itc )?reversal|not reversed|reversal[^.]{0,30}(not|never) (made|shown|done|reported)|180 days/i,
  eligibleCue: /(all|every)[^.]{0,20}(credit|itc)[^.]{0,20}(is |are )?(eligible|allowed|valid)|no blocked|nothing (is )?blocked|reversals? (is |are |was |were )?(shown|made|reported|done)|has been reversed/i,
  noOverlap: /no (common|shared|same) (directors?|address|vehicles?)|unrelated (parties|businesses)|independent (parties|businesses)|arm'?s[- ]length/i,
  typo: /typo|clerical|keying|mis-?typed|wrong gstin|one[- ]character|mis-?classif|misclassif/i,
};

const inr = (n) => "Rs " + Math.round(n).toLocaleString("en-IN");
const uniq = (a) => [...new Set(a)];
const ids = (items) => items.map((e) => e.id);

const EXPECT = {
  timing_gap: ["The suppliers' GSTR-1 filing dates fall after the due date", "The same invoices show up in a later month's GSTR-2B", "E-way bills and bank payments exist for the goods"],
  clerical_error: ["Unbacked invoices have a near match in GSTR-2B: one wrong character in the GSTIN or invoice number, or a small amount difference", "The supplier's amended filing, or the borrower's corrected entry, closes the gap"],
  supplier_not_filing: ["The suppliers' GSTR-1 and GSTR-3B filings are missing for several months", "E-way bills exist for the goods", "Payments cleared to the suppliers' registered bank accounts"],
  ineligible_credit: ["GSTR-2B shows invoices in blocked categories: motor cars (HSN 8703), food, club or hotel services", "No reversal in GSTR-3B Table 4(B)", "Payments older than 180 days with no reversal"],
  fake_invoices: ["The suppliers' registrations are new, or cancelled soon after", "No e-way bills for goods invoices over Rs 50,000", "No matching payments in the bank statements"],
  circular_trading: ["The same directors or registered addresses across suppliers and customers", "Money returning to its origin within days of a large receipt", "The same vehicles on e-way bills for sales and purchases", "Almost no cash GST paid against large output tax"],
};

const CHECKS = {
  fake_invoices: ["Search each unbacked supplier's registration on the GST portal (status and registration date), pull the e-way bills for invoices above Rs 50,000, and trace the bank payment for each invoice.", "Fake invoices are the most damaging explanation and these three records settle it quickly."],
  circular_trading: ["Pull MCA records for the directors and registered addresses of the five largest suppliers and customers, map the bank flows around large receipts, and compare the vehicle numbers on e-way bills.", "Related parties passing invoices around show up in these records, and they are hard to fake."],
  ineligible_credit: ["Ask for the purchase register by HSN code and expense head, compare it with the section 17(5) blocked list, and check GSTR-3B Table 4(B) for reversals and payments older than 180 days.", "Blocked credit is a matter of record, so the register and the return settle it."],
  supplier_not_filing: ["Check each unbacked supplier's GSTR-1 and GSTR-3B filing history on the GST portal, and ask the borrower for proof of payment to them.", "It separates real suppliers who are only late from suppliers who have gone."],
  timing_gap: ["Look up the GSTR-1 filing date of each unbacked supplier on the GST portal, and check whether the invoices appear in the next month's GSTR-2B.", "If they do, the gap is only timing."],
  clerical_error: ["Compare each unbacked invoice with the supplier's copy and the GSTR-2B line, and ask the supplier to amend GSTR-1 or send a corrected invoice.", "A near match means a typing or classification slip, which a corrected entry fixes."],
};

const ASKS = {
  fake_invoices: "Please send the bank statement line, the e-way bill number and the delivery proof for each invoice from your newest suppliers.",
  circular_trading: "Who are your five largest customers and suppliers, and are any of them related to you or to each other by ownership, directors or address?",
  ineligible_credit: "Did the business buy any cars, food, club memberships or hotel services this year, and was the credit on them reversed?",
  supplier_not_filing: "Have you paid every unbacked supplier, and what did they say about their pending returns?",
  timing_gap: "Which suppliers told you they filed late, and when did they say the invoices would appear?",
  clerical_error: "Did anyone change a supplier's GSTIN or invoice number in the books after the invoice was entered?",
};

/** The answer, in Claude's answer format, for `prepared` (the result of prepare()). */
export function analyseLocally(prepared) {
  const evidence = prepared.evidence, results = prepared.results;
  const independent = (e) => /^M\d+$/.test(e.id) || INDEPENDENT_SOURCES.some((s) => e.source.toLowerCase().includes(s));
  const origins = evidence.map((e) => ({
    id: e.id, origin: independent(e) ? "independent" : "statement",
    why: independent(e) ? (/^M\d+$/.test(e.id) ? "Produced by the matching engine from GST records." : `From an outside record: ${e.source}.`)
      : `Source '${e.source}' is said or written by the borrower or a supplier, not an outside record.`,
  }));
  const indep = evidence.filter(independent);
  const hit = (re) => indep.filter((e) => re.test(e.finding) && !/^M\d+$/.test(e.id));
  // a sign counts only when the sentence is not also saying the opposite ("no e-way bills" is not "e-way bills exist")
  const s = {
    late: hit(SIGNS.late), stopped: hit(SIGNS.stoppedFiling), cancelled: hit(SIGNS.cancelled), noEway: hit(SIGNS.noEway),
    ewayExist: hit(SIGNS.ewayExist).filter((e) => !SIGNS.noEway.test(e.finding)), noPay: hit(SIGNS.noPay),
    paid: hit(SIGNS.paid).filter((e) => !SIGNS.noPay.test(e.finding)),
    active: hit(SIGNS.activeFiling).filter((e) => !SIGNS.stoppedFiling.test(e.finding) && !SIGNS.cancelled.test(e.finding)),
    dir: hit(SIGNS.sharedDir), round: hit(SIGNS.roundTrip), vehicle: hit(SIGNS.sameVehicle), lowCash: hit(SIGNS.lowCash),
    blocked: hit(SIGNS.blocked).filter((e) => SIGNS.claimedBlocked.test(e.finding)), noRev: hit(SIGNS.noReversal),
    eligible: hit(SIGNS.eligibleCue), noOverlap: hit(SIGNS.noOverlap), typo: hit(SIGNS.typo),
  };
  const mItems = (re) => evidence.filter((e) => /^M\d+$/.test(e.id) && re.test(e.finding));
  const rows = results || [];
  const unbacked = rows.filter((r) => r.book && r.itcAtRisk > 0);
  const nearMatch = unbacked.filter((r) => r.classification === WRONG_GSTIN || r.classification === AMOUNT_MISMATCH);
  const missing = unbacked.filter((r) => r.classification === MISSING_IN_2B);
  const mMissing = mItems(/^Missing in 2b/i), mNear = mItems(/^(Wrong gstin|Amount mismatch)/i);

  const H = [];
  const add = (id, verdict, evidenceIds, reasoning) => H.push({ id, name: DATA.KNOWN_PATTERNS.find((p) => p.id === id).name, severity: DATA.KNOWN_PATTERNS.find((p) => p.id === id).severity,
    expectations: EXPECT[id], verdict, evidence_ids: uniq(evidenceIds), reasoning });
  const list = (items) => ids(items).join(", ");
  const text = (items) => items[0] ? ` (${items[0].id}: ${items[0].finding.length > 110 ? items[0].finding.slice(0, 107) + "..." : items[0].finding})` : "";

  // timing_gap
  if (s.late.length && !s.stopped.length && !s.cancelled.length)
    add("timing_gap", "supported", [...ids(s.late), ...ids(s.ewayExist), ...ids(s.paid)], `Independent records say the suppliers filed late${text(s.late)}.${s.ewayExist.length || s.paid.length ? " E-way bills or payments back the trade." : ""}`);
  else if ((s.stopped.length || s.cancelled.length) && !s.late.length)
    add("timing_gap", "contradicted", [...ids(s.stopped), ...ids(s.cancelled)], `A late filing catches up within a month or two. Independent records show filings stopped or registrations cancelled${text([...s.stopped, ...s.cancelled])}.`);
  else add("timing_gap", "untested", [], s.late.length ? "Independent records point both ways on filing, so this is left open." : "No independent record yet shows when the unbacked suppliers filed.");

  // clerical_error
  if (nearMatch.length || s.typo.length)
    add("clerical_error", "supported", [...ids(mNear), ...ids(s.typo)], `${nearMatch.length} unbacked invoice(s) have a near match in GSTR-2B (a wrong GSTIN, a different invoice number or a small amount difference)${s.typo.length ? ", and an independent record mentions a typing slip" : ""}.`);
  else if (rows.length && unbacked.length && missing.length)
    add("clerical_error", "contradicted", ids(mMissing), `None of the ${unbacked.length} unbacked invoice(s) has a near match in GSTR-2B, so a typing slip does not explain them.`);
  else add("clerical_error", "untested", [], rows.length ? "No unbacked invoice to test." : "No purchase register and GSTR-2B were added, so near matches could not be checked.");

  // supplier_not_filing
  if (s.noEway.length || s.noPay.length)
    add("supplier_not_filing", "contradicted", [...ids(s.noEway), ...ids(s.noPay)], `This explanation needs real trade behind the invoices, but independent records show ${s.noEway.length ? "no e-way bills" : ""}${s.noEway.length && s.noPay.length ? " and " : ""}${s.noPay.length ? "no payments" : ""}.`);
  else if (s.stopped.length && (s.ewayExist.length || s.paid.length))
    add("supplier_not_filing", "supported", [...ids(s.stopped), ...ids(s.ewayExist), ...ids(s.paid)], `Independent records show the suppliers stopped filing${text(s.stopped)}, while e-way bills or payments show the goods were real.`);
  else add("supplier_not_filing", "untested", [], s.stopped.length ? "Filings have stopped, but no independent record yet shows the goods or the payments were real." : "No independent record yet shows the suppliers' filing history.");

  // ineligible_credit
  if (s.blocked.length)
    add("ineligible_credit", "supported", [...ids(s.blocked), ...ids(s.noRev)], `Independent records show credit on blocked categories${text(s.blocked)}${s.noRev.length ? ", with no reversal" : ""}.`);
  else if (s.eligible.length)
    add("ineligible_credit", "contradicted", ids(s.eligible), `An independent record shows reversals made or nothing blocked${text(s.eligible)}.`);
  else add("ineligible_credit", "untested", [], "No independent record yet shows what the credit was taken on.");

  // fake_invoices
  const fakeSigns = [s.cancelled, s.noEway, s.noPay].filter((x) => x.length), realSigns = [s.ewayExist, s.paid, s.active].filter((x) => x.length);
  if (fakeSigns.length >= 2)
    add("fake_invoices", "supported", [...s.cancelled, ...s.noEway, ...s.noPay].map((e) => e.id).concat(ids(mMissing)), `${fakeSigns.length} independent signs agree: ${[s.cancelled.length && "cancelled registrations", s.noEway.length && "no e-way bills", s.noPay.length && "no payments in the bank statements"].filter(Boolean).join(", ")}.`);
  else if (realSigns.length >= 2 && !fakeSigns.length)
    add("fake_invoices", "contradicted", [...s.ewayExist, ...s.paid, ...s.active].map((e) => e.id), `${realSigns.length} independent records show real trade: ${[s.ewayExist.length && "e-way bills exist", s.paid.length && "payments cleared", s.active.length && "the suppliers are active"].filter(Boolean).join(", ")}.`);
  else add("fake_invoices", "untested", fakeSigns.length ? [...s.cancelled, ...s.noEway, ...s.noPay].map((e) => e.id) : [], fakeSigns.length ? "One sign is not enough. Another independent record is needed either way." : "No independent record yet shows whether the goods moved or the suppliers were paid.");

  // circular_trading
  const circSigns = [s.dir, s.round, s.vehicle, s.lowCash].filter((x) => x.length);
  if (circSigns.length >= 2)
    add("circular_trading", "supported", [...s.dir, ...s.round, ...s.vehicle, ...s.lowCash].map((e) => e.id), `${circSigns.length} independent signs agree: ${[s.dir.length && "shared directors or addresses", s.round.length && "money returning to its origin", s.vehicle.length && "the same vehicles on both sides", s.lowCash.length && "almost no cash GST paid"].filter(Boolean).join(", ")}.`);
  else if (s.noOverlap.length && !circSigns.length)
    add("circular_trading", "contradicted", ids(s.noOverlap), `An independent record shows the parties are unrelated${text(s.noOverlap)}.`);
  else add("circular_trading", "untested", circSigns.length ? [...s.dir, ...s.round, ...s.vehicle, ...s.lowCash].map((e) => e.id) : [], circSigns.length ? "One sign is not enough. Another independent record is needed." : "No independent record yet shows who the suppliers and customers are or where the money goes.");

  // next checks, the most damaging first; questions for the borrower and the biggest unbacked suppliers
  const order = { serious: 0, watch: 1, benign: 2 }, open = H.filter((h) => h.verdict !== "contradicted");
  open.sort((a, b) => (a.verdict === "supported" ? 0 : 1) - (b.verdict === "supported" ? 0 : 1) || order[a.severity] - order[b.severity]);
  const nextChecks = open.map((h) => ({ check: CHECKS[h.id][0], settles: [h.id], why: CHECKS[h.id][1] }));
  if (!nextChecks.length) nextChecks.push({ check: "Keep the independent records on file and re-run next month's figures.", settles: [], why: "Every explanation is ruled out by independent evidence." });
  const questions = open.slice(0, 5).map((h) => ({ ask: "borrower", question: ASKS[h.id] }));
  const bySup = new Map();
  for (const r of unbacked) bySup.set(r.book.gstin, { name: r.book.name || r.book.gstin, rows: [...(bySup.get(r.book.gstin)?.rows ?? []), r] });
  for (const [g, sup] of [...bySup].sort((a, b) => b[1].rows.reduce((x, r) => x + r.itcAtRisk, 0) - a[1].rows.reduce((x, r) => x + r.itcAtRisk, 0)).slice(0, 3))
    questions.push({ ask: sup.name, question: `Did you file ${sup.rows.map((r) => r.book.number).join(", ")} (${inr(sup.rows.reduce((x, r) => x + r.itcAtRisk, 0))} of tax) in GSTR-1 under the borrower's GSTIN, and on what date? Please send the filing acknowledgement.` });
  if (!questions.length) questions.push({ ask: "borrower", question: "Please send the e-way bills and bank payment proof for your three largest purchases this period." });

  return { evidence_origins: origins, hypotheses: H, next_checks: nextChecks, questions };
}
