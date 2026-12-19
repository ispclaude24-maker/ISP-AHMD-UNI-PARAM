"""LedgerLens Streamlit front end: investigate a borrower.

Run from the repo root:  .venv\\Scripts\\streamlit run src\\app.py
"""

import tempfile
from pathlib import Path

import streamlit as st

from agent.analysis import DEFAULT_MODEL, AnalysisError
from agent.cli import CLAUDE_URL, finish, investigate, prepare

SAMPLES = Path(__file__).resolve().parent.parent / "data" / "sample" / "borrowers"
MODELS = [DEFAULT_MODEL, "claude-opus-5-5"]
COLOURS = {"High": "red", "Watch": "orange", "Low": "green"}
FREE, API = "Free: paste into claude.ai", "Automatic: Claude API (paid)"

st.set_page_config(page_title="LedgerLens", layout="wide")
st.sidebar.title("LedgerLens")
st.sidebar.caption("A detective for lenders checking an MSME borrower's GST input tax credit.")

st.header("Investigate a borrower")
st.caption("Read this before phoning the borrower or a supplier. What they say never counts as evidence.")

source = st.radio("Case", ["Sample case", "Upload my own files"], horizontal=True)
folder = None
if source == "Sample case":
    case = st.selectbox("Sample", sorted(p.name for p in SAMPLES.iterdir() if p.is_dir()))
    folder = SAMPLES / case
else:
    figs = st.file_uploader("figures.csv (month, itc_claimed_3b, itc_available_2b, output_tax, purchases)",
                            type="csv")
    ev = st.file_uploader("evidence.csv (id, source, finding)", type="csv")
    reg = st.file_uploader("Optional: purchase register (CSV or Excel)", type=["csv", "xlsx", "xls"])
    g2b = st.file_uploader("Optional: GSTR-2B JSON", type="json")
    scans = st.file_uploader("Optional: scanned supplier invoices (photos or PDF, read by OCR)",
                             type=["png", "jpg", "jpeg", "pdf"], accept_multiple_files=True,
                             help="Needs the GSTR-2B JSON too. OCR can misread digits, so the report lists "
                                  "every scan to check against the paper.")
    name = st.text_input("Borrower name", "uploaded_case")
    if figs and ev:
        folder = Path(tempfile.mkdtemp()) / (name.strip() or "uploaded_case")
        folder.mkdir()
        (folder / "figures.csv").write_bytes(figs.getvalue())
        (folder / "evidence.csv").write_bytes(ev.getvalue())
        if reg:
            (folder / f"purchase_register{Path(reg.name).suffix.lower()}").write_bytes(reg.getvalue())
        if g2b:
            (folder / "gstr2b.json").write_bytes(g2b.getvalue())
        if scans:
            (folder / "scans").mkdir()
            for n, f in enumerate(scans, 1):
                (folder / "scans" / f"{n:03d}_{Path(f.name).name}").write_bytes(f.getvalue())



def show(result):
    st.markdown(f"### Risk rating: :{COLOURS[result.rating.level]}[{result.rating.level}]")
    st.markdown(result.report)
    st.download_button("Download report", result.report, file_name=f"{folder.name}.md")


def attempt(fn, *args, **kwargs):
    try:
        return fn(*args, **kwargs)
    except (AnalysisError, ValueError, FileNotFoundError) as e:
        st.error(f"Could not finish: {e}")
    except Exception as e:  # missing credentials, network errors (API mode)
        st.error(f"Could not reach Claude: {e}. Use the free mode, or set ANTHROPIC_API_KEY.")
    st.stop()


mode = st.radio("How to ask Claude", [FREE, API], horizontal=True)
model = DEFAULT_MODEL
if mode == API:
    model = st.selectbox("Claude model", MODELS, help="Opus is slower and costs more; use it for hard cases.")

if st.button("Investigate", type="primary", disabled=folder is None):
    st.session_state.pop("prompt", None)
    if mode == API:
        with st.spinner("Testing explanations against the evidence..."):
            show(attempt(investigate, folder, model=model))
    else:
        prepared = attempt(prepare, folder)
        if prepared.result:
            show(prepared.result)
        else:
            st.session_state["prompt"] = prepared.prompt
            st.session_state["prompt_case"] = folder.name

if mode == FREE and folder is not None and st.session_state.get("prompt_case") == folder.name \
        and "prompt" in st.session_state:
    st.subheader("Ask Claude for free")
    st.markdown("1. Copy the question below (copy button at its top right).\n"
                "2. Open claude.ai, start a new chat and paste it as one message. The free plan works.\n"
                "3. Copy Claude's whole reply and paste it in the box below.")
    st.link_button("Open claude.ai", CLAUDE_URL)
    st.code(st.session_state["prompt"], language=None, height=250)
    answer = st.text_area("Claude's reply", height=200, placeholder='{"evidence_origins": ...}')
    if st.button("Finish report", disabled=not answer.strip()):
        show(attempt(finish, folder, answer))
