"""LedgerLens Streamlit front end: investigate a borrower.

Run from the repo root:  .venv\\Scripts\\streamlit run src\\app.py
"""

import tempfile
from pathlib import Path

import streamlit as st

from agent.analysis import DEFAULT_MODEL, AnalysisError
from agent.cli import investigate

SAMPLES = Path(__file__).resolve().parent.parent / "data" / "sample" / "borrowers"
MODELS = [DEFAULT_MODEL, "claude-opus-5-5"]
COLOURS = {"High": "red", "Watch": "orange", "Low": "green"}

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

model = st.selectbox("Claude model", MODELS, help="Opus is slower and costs more; use it for hard cases.")

if st.button("Investigate", type="primary", disabled=folder is None):
    with st.spinner("Testing explanations against the evidence..."):
        try:
            result = investigate(folder, model=model)
        except (AnalysisError, ValueError, FileNotFoundError) as e:
            st.error(f"Could not finish: {e}")
            st.stop()
        except Exception as e:  # missing credentials, network errors
            st.error(f"Could not reach Claude: {e}. Run `ant auth login` or set ANTHROPIC_API_KEY.")
            st.stop()
    st.markdown(f"### Risk rating: :{COLOURS[result.rating.level]}[{result.rating.level}]")
    st.markdown(result.report)
    st.download_button("Download report", result.report, file_name=f"{folder.name}.md")
