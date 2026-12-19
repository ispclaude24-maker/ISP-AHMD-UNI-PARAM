"""Regenerates site/js/agent-data.js from the Python agent, so the website and the Python agent
share one prompt, one schema and one list of known patterns.  Run from the repo root:
    .venv\\Scripts\\python tools\\export_agent_data.py
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, "src")
from agent.analysis import INDEPENDENT_SOURCES, OUTPUT_SCHEMA, PASTE_INSTRUCTIONS, SYSTEM_PROMPT  # noqa: E402
from agent.rating import KNOWN_PATTERNS  # noqa: E402

data = {
    "SYSTEM_PROMPT": SYSTEM_PROMPT, "PASTE_INSTRUCTIONS": PASTE_INSTRUCTIONS, "OUTPUT_SCHEMA": OUTPUT_SCHEMA,
    "INDEPENDENT_SOURCES": list(INDEPENDENT_SOURCES),
    "KNOWN_PATTERNS": [{"id": p.id, "name": p.name, "description": p.description, "severity": p.severity}
                       for p in KNOWN_PATTERNS],
}
Path("site/js/agent-data.js").write_text(
    "// Generated from the Python agent (src/agent/analysis.py, rating.py). Do not edit by hand:\n"
    "// run tools/export_agent_data.py to regenerate.\nexport default " + json.dumps(data, indent=1, ensure_ascii=False) + ";\n",
    encoding="utf-8")

# The serverless function (site/api/investigate.js) holds its own copy of the prompt, so the browser
# can only send evidence, never a different instruction.
Path("site/api").mkdir(exist_ok=True)
Path("site/api/_agent.json").write_text(json.dumps(
    {"system": SYSTEM_PROMPT, "pasteInstructions": PASTE_INSTRUCTIONS, "schema": OUTPUT_SCHEMA},
    indent=1, ensure_ascii=False), encoding="utf-8")
