"""Reads a case folder: figures.csv (two years) and evidence.csv."""

import csv
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class Year:
    label: str
    sales: float
    owed_by_buyers: float


@dataclass(frozen=True)
class EvidenceItem:
    id: str
    source: str
    finding: str


def load_figures(path: Path) -> tuple[Year, Year]:
    """Returns (earlier year, later year), in file order."""
    with open(path, newline="", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    if len(rows) != 2:
        raise ValueError(f"{path}: expected exactly 2 years, found {len(rows)}")
    years = [
        Year(r["year"], float(r["sales"]), float(r["owed_by_customers"])) for r in rows
    ]
    for y in years:
        if y.sales <= 0:
            raise ValueError(f"{path}: sales must be positive for '{y.label}'")
    return years[0], years[1]


def load_evidence(path: Path) -> list[EvidenceItem]:
    with open(path, newline="", encoding="utf-8") as f:
        items = [
            EvidenceItem(r["id"].strip(), r["source"].strip(), r["finding"].strip())
            for r in csv.DictReader(f)
        ]
    ids = [i.id for i in items]
    if len(ids) != len(set(ids)):
        raise ValueError(f"{path}: evidence IDs must be unique")
    return items


def load_case(folder: Path) -> tuple[tuple[Year, Year], list[EvidenceItem]]:
    return load_figures(folder / "figures.csv"), load_evidence(folder / "evidence.csv")
