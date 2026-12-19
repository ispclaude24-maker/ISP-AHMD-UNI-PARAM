// Builds a proper text PDF (not a screenshot) from the report blocks. The PDF libraries load from a CDN
// the first time the button is used, so the page stays light. Nothing is uploaded.
import { parseReport, parseInline, plain } from "./report-view.js";

const JSPDF = "https://cdn.jsdelivr.net/npm/jspdf@2.5.2/+esm";
const AUTOTABLE = "https://cdn.jsdelivr.net/npm/jspdf-autotable@3.8.4/+esm";

export async function loadPdfLibs() {
  const [a, b] = await Promise.all([import(JSPDF), import(AUTOTABLE)]);
  // the CDN's module wrappers differ in shape, so take the first callable
  const pick = (...c) => c.find((f) => typeof f === "function");
  const jsPDF = pick(a.jsPDF, a.default?.jsPDF, a.default);
  const autoTable = pick(b.autoTable, b.default?.autoTable, b.default?.default, b.default);
  if (typeof jsPDF !== "function" || typeof autoTable !== "function") throw new Error("the PDF library did not load");
  return { jsPDF, autoTable };
}

// The built-in PDF fonts only hold Western characters; swap the rest for plain ones.
const MAP = { "₹": "Rs ", "→": "->", "←": "<-", "–": "-", "—": "-", "‘": "'", "’": "'", "“": '"', "”": '"', "•": "-", "…": "...", "✓": "ok", "≥": ">=", "≤": "<=", "×": "x", " ": " ", " ": " " };
const ascii = (s) => String(s).replace(/[^\x00-\xff]/g, (c) => MAP[c] ?? "?").replace(/[₹→←–—‘’“”•…✓≥≤×  ]/g, (c) => MAP[c] ?? c);

const INK = [24, 22, 20], MUTED = [112, 106, 98], BRASS = [176, 124, 40], LINE = [214, 208, 196];
const TONE = { good: [34, 120, 80], bad: [180, 52, 40], warn: [160, 110, 20], mute: [112, 106, 98] };

export function buildPdf(markdown, meta, { jsPDF, autoTable }) {
  const blocks = parseReport(markdown);
  const doc = new jsPDF({ unit: "pt", format: "a4", compress: true });
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 48, CW = W - 2 * M, BOTTOM = H - 56;
  let y = M + 6;
  doc.setProperties({ title: ascii(meta.title || "LedgerLens report"), subject: "GST input tax credit investigation", creator: "LedgerLens" });

  const need = (h) => { if (y + h > BOTTOM) { doc.addPage(); y = M; } };
  const font = (size, style = "normal", color = INK) => { doc.setFont("helvetica", style); doc.setFontSize(size); doc.setTextColor(...color); };

  // a paragraph of mixed bold / italic runs, wrapped by hand so styles survive the line breaks
  function runsBlock(runs, x, width, size, color = INK, lead = 1.45) {
    const words = [];
    for (const r of runs) for (const w of ascii(r.t).split(/(\s+)/)) if (w) words.push({ w, style: r.b ? "bold" : r.i ? "italic" : "normal" });
    let line = [], lw = 0; const lines = [];
    const flush = () => { while (line.length && /^\s+$/.test(line[line.length - 1].w)) line.pop(); if (line.length) lines.push(line); line = []; lw = 0; };
    for (const t of words) {
      doc.setFont("helvetica", t.style); doc.setFontSize(size);
      const tw = doc.getTextWidth(t.w);
      if (lw + tw > width && line.length && !/^\s+$/.test(t.w)) flush();
      if (/^\s+$/.test(t.w) && !line.length) continue;
      line.push(t); lw += tw;
    }
    flush();
    const lh = size * lead;
    for (const ln of lines) {
      need(lh);
      // one string per style, so the viewer spaces the words from the font itself
      const segs = [];
      for (const t of ln) { const last = segs[segs.length - 1]; if (last && last.style === t.style) last.w += t.w; else segs.push({ ...t }); }
      let cx = x;
      for (const t of segs) { doc.setFont("helvetica", t.style); doc.setFontSize(size); doc.setTextColor(...color); doc.text(t.w, cx, y + size); cx += doc.getTextWidth(t.w); }
      y += lh;
    }
  }
  const heading = (text, size, gap, color = INK, rule = false) => {
    need(size + gap + 40);
    y += gap; font(size, "bold", color); doc.text(ascii(text), M, y + size); y += size + 6;
    if (rule) { doc.setDrawColor(...LINE); doc.setLineWidth(0.7); doc.line(M, y, W - M, y); y += 8; }
  };

  // ---- title block
  doc.setFillColor(...BRASS); doc.rect(M, y, 34, 3, "F"); y += 16;
  font(11, "bold", BRASS); doc.text("LEDGERLENS", M, y + 8); y += 20;
  const title = String(meta.title || "report").replace(/^LedgerLens report:?\s*/i, "") || "report";
  font(26, "bold"); const tl = doc.splitTextToSize(ascii(title), CW); doc.text(tl, M, y + 26); y += 26 * tl.length + 8;
  font(10, "normal", MUTED); doc.text(ascii(`GST input tax credit investigation. Generated ${meta.date || new Date().toISOString().slice(0, 10)} in the browser. Synthetic prototype, not financial advice.`), M, y + 10, { maxWidth: CW }); y += 30;

  // ---- the rating, boxed
  if (meta.level) {
    const rl = doc.splitTextToSize(ascii(meta.reason || ""), CW - 175);
    const bh = Math.max(64, 24 + rl.length * 14);
    doc.setDrawColor(...BRASS); doc.setLineWidth(1.2); doc.rect(M, y, CW, bh);
    font(10, "normal", MUTED); doc.text("Risk rating", M + 16, y + 20);
    font(30, "bold", BRASS); doc.text(ascii(meta.level), M + 16, y + 52);
    font(11, "normal", INK); doc.text(rl, M + 150, y + 22);
    y += bh + 8;
  }

  // ---- the body
  for (const b of blocks) {
    if (b.k === "h1") continue; // already the title
    if (b.k === "h2") heading(b.text, 16, 20, INK, true);
    else if (b.k === "label") heading(b.text, 11.5, 10, BRASS);
    else if (b.k === "p") { runsBlock(parseInline(b.text), M, CW, 10.5); y += 6; }
    else if (b.k === "ol") {
      b.items.forEach((t, i) => { need(30); font(10.5, "bold", BRASS); doc.text(`${i + 1}.`, M, y + 10.5); runsBlock(parseInline(t), M + 20, CW - 20, 10.5); y += 4; });
      y += 4;
    } else if (b.k === "ul") {
      for (const it of b.items) {
        need(30); doc.setFillColor(...BRASS); doc.rect(M + 2, y + 5, 4, 4, "F");
        runsBlock(parseInline(it.text), M + 16, CW - 16, 10.5); y += 1;
        for (const sub of it.sub) { need(18); font(10, "normal", MUTED); doc.text("-", M + 18, y + 10); runsBlock(parseInline(sub), M + 30, CW - 30, 10, INK); }
        y += 4;
      }
      y += 4;
    } else if (b.k === "table") {
      const n = b.head.length, small = n > 4;
      const cells = b.rows.map((r) => r.map((c) => { const bold = /^\*\*.+\*\*$/.test(c.trim()); return { content: ascii(plain(c)), bold }; }));
      autoTable(doc, {
        startY: y, margin: { left: M, right: M, bottom: 64 },
        head: [b.head.map((h) => ascii(h))],
        body: cells.map((r) => r.map((c) => c.content)),
        theme: "grid", rowPageBreak: "avoid", tableLineColor: LINE, tableLineWidth: 0.5,
        styles: { font: "helvetica", fontSize: small ? 8 : 9, cellPadding: small ? 4 : 5, textColor: INK, lineColor: LINE, lineWidth: 0.4, valign: "top", overflow: "linebreak" },
        headStyles: { fillColor: [244, 239, 228], textColor: INK, fontStyle: "bold", lineColor: LINE },
        alternateRowStyles: { fillColor: [251, 249, 244] },
        columnStyles: small ? { 0: { cellWidth: 78, fontStyle: "bold" } } : { 0: { fontStyle: "bold" } },
        didParseCell: (d) => {
          if (d.section !== "body") return;
          const c = cells[d.row.index]?.[d.column.index], v = String(d.cell.raw).toLowerCase();
          if (c?.bold) d.cell.styles.fontStyle = "bold";
          const t = { supported: "good", contradicted: "mute", "not yet tested": "mute", serious: "bad", watch: "warn", benign: "good" }[v];
          if (t) { d.cell.styles.textColor = TONE[t]; d.cell.styles.fontStyle = "bold"; }
        },
      });
      y = doc.lastAutoTable.finalY + 14;
    }
  }

  // ---- footers
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p); font(8.5, "normal", MUTED);
    doc.setDrawColor(...LINE); doc.setLineWidth(0.5); doc.line(M, H - 40, W - M, H - 40);
    doc.text(ascii(`LedgerLens report: ${title}`), M, H - 26);
    doc.text(`Page ${p} of ${pages}`, W - M, H - 26, { align: "right" });
  }
  return doc;
}

/** The button's job: load the libraries, build the PDF, save it. */
export async function downloadPdf(markdown, meta, fileName, libs) {
  const doc = buildPdf(markdown, meta, libs || (await loadPdfLibs()));
  doc.save(fileName);
  return doc;
}
