// Signed-in LedgerLens persistence and Supabase Edge Function bridge.
import { getClient } from "./auth.js";
import { loadRegister, loadGstr2b } from "./agent.js";

const fail = (error, where) => { if (error) throw new Error(`${where}: ${error.message || error}`); };
const sourceKey = (v) => [v.gstin || "", v.number || "", v.date || ""].join("|").toUpperCase();

export async function syncCaseToSupabase(prepared, rawFiles) {
  const client = await getClient();
  if (!client) throw new Error("Supabase is not configured. Check site/js/config.js.");
  const { data: auth, error: authError } = await client.auth.getUser();
  fail(authError, "Sign-in check failed");
  const user = auth?.user;
  if (!user) throw new Error("Sign in to save this borrower and run the connected LedgerLens agent.");

  const gstrText = rawFiles.gstr2b?.text;
  const buyerGstin = gstrText ? (() => { try { return JSON.parse(gstrText)?.data?.gstin?.trim()?.toUpperCase() || null; } catch { return null; } })() : null;
  let borrowerQuery = client.from("borrowers").select("id").eq("owner_id", user.id);
  borrowerQuery = buyerGstin ? borrowerQuery.eq("gstin", buyerGstin) : borrowerQuery.eq("business_name", prepared.name);
  const { data: existing, error: lookupError } = await borrowerQuery.limit(1);
  fail(lookupError, "Borrower lookup failed");
  let borrowerId = existing?.[0]?.id;
  if (borrowerId) {
    const { error } = await client.from("borrowers").update({ business_name: prepared.name, gstin: buyerGstin }).eq("id", borrowerId);
    fail(error, "Borrower update failed");
  } else {
    const { data, error } = await client.from("borrowers").insert({ owner_id: user.id, business_name: prepared.name, gstin: buyerGstin }).select("id").single();
    fail(error, "Borrower creation failed");
    borrowerId = data.id;
  }

  const figures = prepared.months.map(m => ({
    borrower_id: borrowerId, month: `${m.label}-01`,
    itc_claimed_3b: m.itcClaimed, itc_available_2b: m.itcAvailable,
    output_tax: m.outputTax, purchases: m.purchases,
  }));
  if (figures.length) {
    const { error } = await client.from("monthly_figures").upsert(figures, { onConflict: "borrower_id,month" });
    fail(error, "Monthly GST figures could not be saved");
  }

  const evidenceRows = prepared.evidence.map((e, i) => ({
    borrower_id: borrowerId, evidence_code: String(e.id || `E-${i + 1}`).slice(0, 80),
    source: String(e.source || "Uploaded evidence"), finding: String(e.finding || ""),
    origin: "statement", origin_reason: "User-uploaded evidence; provenance has not yet been independently verified.", source_file: rawFiles.evidence?.name || "evidence.csv",
  }));
  if (evidenceRows.length) {
    const { error } = await client.from("evidence").upsert(evidenceRows, { onConflict: "borrower_id,evidence_code" });
    fail(error, "Evidence could not be saved");
  }

  let books = [], portal = [];
  try { if (rawFiles.register?.text) books = loadRegister(rawFiles.register.text); } catch (e) { throw new Error(`Purchase register parsing failed: ${e.message}`); }
  try { if (gstrText) portal = loadGstr2b(gstrText); } catch (e) { throw new Error(`GSTR-2B parsing failed: ${e.message}`); }

  const suppliersByGstin = new Map();
  for (const inv of [...books, ...portal]) if (inv.gstin) {
    const prev = suppliersByGstin.get(inv.gstin);
    if (!prev) suppliersByGstin.set(inv.gstin, { borrower_id: borrowerId, gstin: inv.gstin, supplier_name: inv.name || inv.gstin });
  }
  const supplierRows = [...suppliersByGstin.values()];
  if (supplierRows.length) {
    const { error } = await client.from("suppliers").upsert(supplierRows, { onConflict: "borrower_id,gstin" });
    fail(error, "Suppliers could not be saved");
  }
  const { data: storedSuppliers, error: supplierReadError } = await client.from("suppliers").select("id,gstin").eq("borrower_id", borrowerId);
  fail(supplierReadError, "Supplier lookup failed");
  const supplierIds = new Map((storedSuppliers || []).map(s => [s.gstin, s.id]));

  if (books.length) {
    const rows = books.map(v => ({
      borrower_id: borrowerId, supplier_id: supplierIds.get(v.gstin) || null,
      invoice_no: v.number, invoice_date: v.date, taxable_value: v.taxable, tax_amount: v.tax,
      supplier_name_snapshot: v.name, supplier_gstin: v.gstin, source_key: sourceKey(v),
      matching_status: "pending", metadata: { imported_from: rawFiles.register?.name || "purchase register" },
    }));
    const { error } = await client.from("invoices").upsert(rows, { onConflict: "borrower_id,source_key" });
    fail(error, "Purchase invoices could not be saved");
  }
  if (portal.length) {
    const rows = portal.map(v => ({
      borrower_id: borrowerId, supplier_name: v.name, supplier_gstin: v.gstin,
      invoice_no: v.number, invoice_date: v.date, taxable_value: v.taxable, tax_amount: v.tax,
      source_key: sourceKey(v), source_file: rawFiles.gstr2b?.name || "GSTR-2B JSON",
    }));
    const { error } = await client.from("gstr2b_invoices").upsert(rows, { onConflict: "borrower_id,source_key" });
    fail(error, "GSTR-2B invoices could not be saved");
  }
  return { client, borrowerId, userId: user.id };
}

export async function askSupabaseAgent(client, borrowerId, question) {
  const { data, error } = await client.functions.invoke("ledgerlens-agent", {
    body: { borrower_id: borrowerId, question },
  });
  if (error) throw new Error(error.message || "Could not reach the LedgerLens Supabase agent.");
  if (data?.error) throw new Error(data.setup || data.error);
  if (!data?.answer) throw new Error("The LedgerLens backend returned no answer.");
  return data.answer;
}

export async function saveAnalysis(client, borrowerId, prepared, result) {
  const { data: run, error } = await client.from("analysis_runs").insert({
    borrower_id: borrowerId, status: "completed", risk_rating: String(result.rating.level).toLowerCase(),
    period_start: prepared.months[0] ? `${prepared.months[0].label}-01` : null,
    period_end: prepared.months.at(-1) ? `${prepared.months.at(-1).label}-01` : null,
    model: "claude-sonnet-5-5", summary: { flags: prepared.flags, reason: result.rating.reason },
    report: { markdown: result.report }, completed_at: new Date().toISOString(),
  }).select("id").single();
  fail(error, "Investigation report could not be saved");
  const results = prepared.results || [];
  if (results.length) {
    const { data: books, error: bookError } = await client.from("invoices").select("id,source_key").eq("borrower_id", borrowerId);
    fail(bookError, "Saved purchase invoices could not be read");
    const { data: portal, error: portalError } = await client.from("gstr2b_invoices").select("id,source_key").eq("borrower_id", borrowerId);
    fail(portalError, "Saved GSTR-2B invoices could not be read");
    const bookIds = new Map((books || []).map(v => [v.source_key, v.id]));
    const portalIds = new Map((portal || []).map(v => [v.source_key, v.id]));
    const matches = results.map(m => ({
      analysis_run_id: run.id, borrower_id: borrowerId,
      book_invoice_id: m.book ? (bookIds.get(sourceKey(m.book)) || null) : null,
      gstr2b_invoice_id: m.portal ? (portalIds.get(sourceKey(m.portal)) || null) : null,
      classification: m.classification, itc_at_risk: Number(m.itcAtRisk || 0), reason: m.reason,
    })).filter(m => m.book_invoice_id || m.gstr2b_invoice_id);
    if (matches.length) {
      const { error: matchError } = await client.from("invoice_matches").insert(matches);
      fail(matchError, "Invoice reconciliation could not be saved");
    }
  }
  return run.id;
}
