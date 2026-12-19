"""OCR for scanned supplier invoices (photos and PDFs), turned into Invoice records.

OCR runs on the analyst's own machine (RapidOCR, no cloud, no API key). It is never trusted
blindly: every field is checked, and anything unsure is listed for a person to look at.
An invoice is only used for matching when every field the matcher needs was found; one that was
read but looks doubtful is used and flagged; one that is incomplete is left out and listed.

Install the extra first:  pip install "ledgerlens[ocr]"
"""

import re
import sys
from dataclasses import dataclass, field
from decimal import Decimal
from pathlib import Path

from .invoice import Invoice, parse_date, parse_money

SCAN_SUFFIXES = (".png", ".jpg", ".jpeg", ".bmp", ".tif", ".tiff", ".webp", ".pdf")
MIN_CONFIDENCE = 0.85      # OCR confidence below this means a person should look
TOLERANCE = Decimal("1")   # rupees: taxable + tax must equal the total within this
GSTIN_RE = re.compile(r"\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b")
_B36 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"
_MONTHS = "jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec"
DATE_RE = re.compile(
    rf"\b(\d{{1,2}}[-/.]\d{{1,2}}[-/.]\d{{2,4}}|\d{{4}}[-/]\d{{1,2}}[-/]\d{{1,2}}"
    rf"|\d{{1,2}}[- ](?:{_MONTHS})[a-z]*[- ,]*\d{{2,4}})\b", re.I)
NUM = r"(?:₹|rs\.?|inr)?\s*(\d[\d,]*(?:\.\d{1,2})?)"
_LABELS = {
    "taxable": r"taxable\s*(value|amount|amt)|sub\s*-?\s*total|total\s*before\s*tax|assessable",
    "cgst": r"\bcgst", "sgst": r"\b(sgst|utgst)", "igst": r"\bigst", "cess": r"\bcess",
    "total": r"grand\s*total|invoice\s*(total|value|amount)|total\s*(invoice\s*)?(amount|value)|net\s*payable|\btotal\b",
}


class OcrUnavailable(RuntimeError):
    """The OCR package is not installed."""


@dataclass(frozen=True)
class Line:
    text: str
    confidence: float  # 0 to 1; 1.0 for text read straight from a PDF's text layer


@dataclass
class ScanResult:
    path: Path
    lines: list[Line]
    invoice: Invoice | None            # None when a field the matcher needs is missing
    warnings: list[str] = field(default_factory=list)

    @property
    def needs_review(self) -> bool:
        return self.invoice is None or bool(self.warnings)


# ---------------------------------------------------------------- reading text

_engine = None


def _ocr_engine():
    global _engine
    if _engine is None:
        try:
            from rapidocr import RapidOCR
        except ImportError:
            raise OcrUnavailable(
                "OCR is not installed. Run: pip install \"ledgerlens[ocr]\" "
                "(or: pip install rapidocr onnxruntime pypdfium2 pillow)") from None
        _engine = RapidOCR()
    return _engine


def _group_rows(boxes, texts, scores) -> list[Line]:
    """OCR returns scattered boxes; join the ones on the same row so 'CGST ... 9,000' stay together."""
    items = []
    for box, text, score in zip(boxes, texts, scores):
        ys = [p[1] for p in box]
        xs = [p[0] for p in box]
        items.append(((min(ys) + max(ys)) / 2, max(ys) - min(ys), min(xs), str(text), float(score)))
    items.sort()
    rows: list[list] = []
    for it in items:
        if rows and abs(it[0] - rows[-1][-1][0]) < 0.5 * max(it[1], rows[-1][-1][1]):
            rows[-1].append(it)
        else:
            rows.append([it])
    return [Line("   ".join(i[3] for i in sorted(r, key=lambda i: i[2])), min(i[4] for i in r))
            for r in rows]


def _ocr_image(image) -> list[Line]:
    import numpy as np
    out = _ocr_engine()(np.asarray(image.convert("RGB")))
    if out.txts is None:
        return []
    return _group_rows(out.boxes, out.txts, out.scores)


def read_lines(path) -> list[Line]:
    """Text lines of a scanned image or PDF. A PDF with a real text layer needs no OCR."""
    path = Path(path)
    suffix = path.suffix.lower()
    if suffix not in SCAN_SUFFIXES:
        raise ValueError(f"{path.name}: not an image or PDF ({', '.join(SCAN_SUFFIXES)})")
    if suffix == ".pdf":
        import pypdfium2 as pdfium
        doc = pdfium.PdfDocument(str(path))
        lines: list[Line] = []
        for page in doc:
            text = page.get_textpage().get_text_range()
            if len(text.strip()) > 20:
                lines += [Line(t.strip(), 1.0) for t in text.splitlines() if t.strip()]
            else:
                lines += _ocr_image(page.render(scale=2.5).to_pil())
        return lines
    from PIL import Image, ImageOps
    with Image.open(path) as img:
        return _ocr_image(ImageOps.exif_transpose(img))


# ------------------------------------------------------------ reading fields

def gstin_checksum_ok(g: str) -> bool:
    total = 0
    for i, c in enumerate(g[:14]):
        p = _B36.index(c) * (1 if i % 2 == 0 else 2)
        total += p // 36 + p % 36
    return _B36[(36 - total % 36) % 36] == g[14]


def _fix_gstin(token: str) -> str:
    """Repair the O/0, I/1, S/5, B/8 swaps OCR makes, using the GSTIN layout 99AAAAA9999A9Z9."""
    digit = {"O": "0", "Q": "0", "D": "0", "I": "1", "L": "1", "S": "5", "B": "8", "Z": "2"}
    alpha = {v: k for k, v in {"O": "0", "I": "1", "S": "5", "B": "8", "Z": "2"}.items()}
    chars = list(token.upper())
    for i, c in enumerate(chars[:15]):
        if i in (0, 1, 7, 8, 9, 10) and c in digit:
            chars[i] = digit[c]
        elif i in (2, 3, 4, 5, 6, 11) and c in alpha:
            chars[i] = alpha[c]
        elif i == 13 and c in "127IL":
            chars[i] = "Z"  # the 14th character of a GSTIN is always Z
    return "".join(chars)


def _amount(line: str) -> Decimal | None:
    """The last rupee amount on a line, ignoring tax rates such as '@ 9%'."""
    clean = re.sub(r"@?\s*\d+(?:\.\d+)?\s*%", " ", line)
    found = re.findall(NUM, clean, re.I)
    return parse_money(found[-1]) if found else None


def _find_gstins(lines: list[Line], skip: str | None) -> list[tuple[str, float]]:
    found: list[tuple[str, float]] = []
    for ln in lines:
        # OCR splits and garbles GSTINs ("24HHHPH8888H 174"): slide a 15-character window over the
        # letters and digits after the word GSTIN and repair each one before testing its layout.
        up = ln.text.upper()
        at = up.find("GST")
        run = re.sub(r"[^A-Z0-9]", "", up[at:] if at >= 0 else up)
        for i in range(len(run) - 14):
            fixed = _fix_gstin(run[i:i + 15])
            if GSTIN_RE.fullmatch(fixed) and fixed != skip and fixed not in [f for f, _ in found]:
                found.append((fixed, ln.confidence))
    return found


def extract_invoice(lines: list[Line], path: Path | None = None, buyer_gstin: str | None = None) -> ScanResult:
    """Pick the fields an Invoice needs out of OCR lines. Every doubt becomes a warning."""
    path = path or Path("scan")
    warnings: list[str] = []
    used_conf: list[float] = []
    buyer = buyer_gstin.strip().upper() if buyer_gstin else None

    gstins = _find_gstins(lines, buyer)
    gstin = None
    if gstins:
        gstin, conf = gstins[0]
        used_conf.append(conf)
        if len(gstins) > 1:
            warnings.append(f"Two GSTINs found besides the borrower's ({gstins[0][0]}, {gstins[1][0]}); "
                            "check which one is the supplier.")
        if not gstin_checksum_ok(gstin):
            warnings.append(f"Supplier GSTIN {gstin} fails the GSTIN check digit: a misread, or not a real GSTIN.")
    else:
        warnings.append("No supplier GSTIN found.")

    number = None
    for ln in lines:
        m = re.search(r"(?:invoice|inv|bill|tax\s*invoice)\s*(?:no|number|num|#)\b\.?\s*[:\-#]?\s*([A-Z0-9][A-Z0-9/\-]*)",
                      ln.text.replace("N0", "No"), re.I)
        if m:
            number = m.group(1).strip("-/")
            used_conf.append(ln.confidence)
            break
    if not number:
        warnings.append("No invoice number found.")

    inv_date = None
    for ln in lines:
        m = DATE_RE.search(ln.text)
        if m:
            try:
                inv_date = parse_date(m.group(1))
                used_conf.append(ln.confidence)
                break
            except ValueError:
                continue
    if not inv_date:
        warnings.append("No invoice date found (a full day, month and year is needed).")

    vals: dict[str, Decimal] = {}
    for key, pattern in _LABELS.items():
        hits = [(a, ln.confidence) for ln in lines if re.search(pattern, ln.text, re.I)
                and (a := _amount(re.split(pattern, ln.text, maxsplit=1, flags=re.I)[-1] if key != "total"
                                  else ln.text)) is not None]
        if hits:
            a, conf = max(hits) if key == "total" else hits[0]
            vals[key] = a
            used_conf.append(conf)
    taxable, total = vals.get("taxable"), vals.get("total")
    parts = [vals[k] for k in ("cgst", "sgst", "igst", "cess") if k in vals]
    tax = sum(parts, Decimal(0)) if parts else None
    if tax is None and taxable is not None and total is not None and total >= taxable:
        tax = total - taxable
        warnings.append("No CGST, SGST or IGST line found; tax taken as total minus taxable value.")
    if taxable is None and tax is not None and total is not None:
        taxable = total - tax
        warnings.append("No taxable value line found; taken as total minus tax.")
    if taxable is None:
        warnings.append("No taxable value found.")
    if tax is None:
        warnings.append("No tax amount found.")
    if taxable is not None and tax is not None and total is not None and abs(taxable + tax - total) > TOLERANCE:
        warnings.append(f"Taxable value {taxable:,.2f} + tax {tax:,.2f} is not the total {total:,.2f}: "
                        "a digit was probably misread.")
    if "cgst" in vals and "sgst" in vals and abs(vals["cgst"] - vals["sgst"]) > TOLERANCE:
        warnings.append("CGST and SGST differ; they should be equal on an in-state sale.")

    if used_conf and min(used_conf) < MIN_CONFIDENCE:
        warnings.append(f"Low OCR confidence ({min(used_conf):.0%}) on a line used; check against the scan.")

    name = next((ln.text.split(":", 1)[-1].strip() for ln in lines
                 if re.match(r"\s*(from|supplier|sold\s*by|seller)\b", ln.text, re.I)), "")
    invoice = None
    if gstin and number and inv_date and taxable is not None and tax is not None:
        invoice = Invoice(gstin, name, number, inv_date, taxable, tax)
    return ScanResult(path, lines, invoice, warnings)


def scan_invoice(path, buyer_gstin: str | None = None) -> ScanResult:
    path = Path(path)
    return extract_invoice(read_lines(path), path, buyer_gstin)


def scan_folder(folder, buyer_gstin: str | None = None) -> list[ScanResult]:
    folder = Path(folder)
    return [scan_invoice(p, buyer_gstin)
            for p in sorted(folder.iterdir()) if p.suffix.lower() in SCAN_SUFFIXES]


def describe(results: list[ScanResult]) -> list[str]:
    """Report lines for scans a person must check or that could not be used."""
    out = []
    for r in results:
        if not r.needs_review:
            continue
        status = "left out of matching" if r.invoice is None else "used in matching"
        out.append(f"{r.path.name} ({status}): " + " ".join(r.warnings))
    return out


def main(argv: list[str] | None = None) -> int:
    """ledgerlens-scan FILE...  : show what OCR read from each invoice, and what to check."""
    args = sys.argv[1:] if argv is None else argv
    if not args:
        print("usage: ledgerlens-scan INVOICE.jpg|pdf ...", file=sys.stderr)
        return 2
    try:
        for a in args:
            r = scan_invoice(a)
            print(f"== {r.path.name}")
            if r.invoice:
                i = r.invoice
                print(f"   GSTIN {i.gstin}  no {i.number}  date {i.date}  taxable {i.taxable_value:,.2f}  tax {i.tax:,.2f}")
            for w in r.warnings:
                print(f"   CHECK: {w}")
            if not r.invoice:
                print("   Not used: a person must type this invoice into the purchase register.")
    except (OcrUnavailable, ValueError, OSError) as e:
        print(f"error: {e}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
