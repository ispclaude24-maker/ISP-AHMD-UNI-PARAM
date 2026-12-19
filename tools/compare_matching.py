"""Matching on the five business samples with the Python engine, as JSON, for tools/check_agent_js.mjs."""
import json
import sys
from pathlib import Path

sys.path.insert(0, "src")
from agent.match_evidence import evidence_from_results  # noqa: E402
from matching import reconcile  # noqa: E402
from parsers import load_gstr2b, load_purchase_register  # noqa: E402

folder = Path(sys.argv[1])
out = {}
for reg in sorted(folder.glob("purchase_register_*.csv")):
    key = reg.name.split("_")[2]
    twob = next(folder.glob(f"GSTR2B_{key}_*.json"))
    results = reconcile(load_purchase_register(reg), load_gstr2b(twob))
    out[key] = [e.finding for e in evidence_from_results(results)]
print(json.dumps(out))
