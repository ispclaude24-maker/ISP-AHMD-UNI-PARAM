"""Reads a case folder: figures.csv, evidence.csv and, optionally, the purchase register and GSTR-2B."""

import csv
import re
from dataclasses import dataclass
from pathlib import Path

MIN_MONTHS = 6
FIGURE_COLUMNS = ("month", "itc_claimed_3b", "itc_available_2b", "output_tax", "purchases")
EVIDENCE_COLUMNS = ("id", "source", "finding")
REGISTER_NAMES = ("purchase_register.csv", "purchase_register.xlsx", "purchase_register.xls")
GSTR2B_NAME = "gstr2b.json"
SCANS_DIR = "scans"


@dataclass(frozen=True)
class Month:
    label: str  # YYYY-MM
    itc_claimed: float  # in GSTR-3B
    itc_available: float  # in GSTR-2B
    output_tax: float
    purchases: float


@dataclass(frozen=True)
class EvidenceItem:
    id: str
    source: str
    finding: str


@dataclass(frozen=True)
class Case:
    name: str
    months: list[Month]
    evidence: list[EvidenceItem]
    register: Path | None
    gstr2b: Path | None
    scans: Path | None = None  # folder of scanned supplier invoices (images or PDFs)


def _read_csv(path: Path, columns: tuple[str, ...]) -> list[dict]:
    with open(path, newline="", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        header = [h.strip().lower() for h in reader.fieldnames or []]
        if missing := [c for c in columns if c not in header]:
            raise ValueError(f"{path.name}: missing columns {', '.join(missing)}")
        return [{k.strip().lower(): (v or "").strip() for k, v in row.items()} for row in reader]


def _number(path: Path, row: dict, column: str) -> float:
    try:
        return float(row[column].replace(",", ""))
    except ValueError:
        raise ValueError(f"{path.name}: {row['month']}: {column} is not a number") from None


def load_figures(path: Path) -> list[Month]:
    rows = _read_csv(path, FIGURE_COLUMNS)
    months = []
    for row in rows:
        if not re.fullmatch(r"\d{4}-\d{2}", row["month"]):
            raise ValueError(f"{path.name}: month {row['month']!r} must look like 2026-03")
        m = Month(row["month"], *(_number(path, row, c) for c in FIGURE_COLUMNS[1:]))
        if m.output_tax <= 0:
            raise ValueError(f"{path.name}: {m.label}: output_tax must be above zero")
        if min(m.itc_claimed, m.itc_available, m.purchases) < 0:
            raise ValueError(f"{path.name}: {m.label}: figures cannot be negative")
        months.append(m)
    labels = [m.label for m in months]
    if len(labels) != len(set(labels)):
        raise ValueError(f"{path.name}: a month appears twice")
    if len(months) < MIN_MONTHS:
        raise ValueError(f"{path.name}: needs at least {MIN_MONTHS} months, found {len(months)}")
    return sorted(months, key=lambda m: m.label)


def load_evidence(path: Path) -> list[EvidenceItem]:
    items = [EvidenceItem(r["id"], r["source"], r["finding"])
             for r in _read_csv(path, EVIDENCE_COLUMNS)]
    ids = [i.id for i in items]
    if len(ids) != len(set(ids)):
        raise ValueError(f"{path.name}: evidence IDs must be unique")
    if any(i.startswith("M") and i[1:].isdigit() for i in ids):
        raise ValueError(f"{path.name}: IDs M1, M2, ... are reserved for match results")
    return items


def load_case(folder: Path) -> Case:
    folder = Path(folder)
    register = next((folder / n for n in REGISTER_NAMES if (folder / n).exists()), None)
    gstr2b = folder / GSTR2B_NAME if (folder / GSTR2B_NAME).exists() else None
    scans = folder / SCANS_DIR if (folder / SCANS_DIR).is_dir() and any((folder / SCANS_DIR).iterdir()) else None
    if (register is not None or scans is not None) and gstr2b is None:
        raise ValueError(f"{folder.name}: give both the purchase register (or scanned invoices) and {GSTR2B_NAME}, or neither")
    if register is None and scans is None and gstr2b is not None:
        raise ValueError(f"{folder.name}: give both the purchase register (or scanned invoices) and {GSTR2B_NAME}, or neither")
    return Case(folder.name, load_figures(folder / "figures.csv"),
                load_evidence(folder / "evidence.csv"), register, gstr2b, scans)
