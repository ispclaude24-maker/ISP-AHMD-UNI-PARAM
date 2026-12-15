"""LedgerLens Streamlit front end.

Run from the repo root:  .venv\\Scripts\\streamlit run src\\app.py
"""

import tempfile
from pathlib import Path

import streamlit as st

from agent.detective.analysis import DEFAULT_MODEL, AnalysisError
from agent.detective.cli import investigate

SAMPLES = Path(__file__).resolve().parent.parent / "data" / "sample" / "detective"
MODELS = [DEFAULT_MODEL, "claude-opus-5-5"]

st.set_page_config(page_title="LedgerLens", layout="wide")
st.sidebar.title("LedgerLens")
page = st.sidebar.radio("Module", ["Borrower Detective", "ITC Reconciliation"])

if page == "ITC Reconciliation":
    st.header("ITC Reconciliation")
    st.info("Not built yet. See the roadmap in the README.")
    st.stop()

st.header("Borrower Detective")
st.caption("Read this before phoning the owner. Owner claims never count as evidence.")

source = st.radio("Case", ["Sample case", "Upload my own files"], horizontal=True)
folder = None
if source == "Sample case":
    case = st.selectbox("Sample", sorted(p.name for p in SAMPLES.iterdir() if p.is_dir()))
    folder = SAMPLES / case
else:
    fig = st.file_uploader("figures.csv (year, sales, owed_by_customers)", type="csv")
    ev = st.file_uploader("evidence.csv (id, source, finding)", type="csv")
    name = st.text_input("Borrower name", "uploaded_case")
    if fig and ev:
        folder = Path(tempfile.mkdtemp()) / (name.strip() or "uploaded_case")
        folder.mkdir()
        (folder / "figures.csv").write_bytes(fig.getvalue())
        (folder / "evidence.csv").write_bytes(ev.getvalue())

model = st.selectbox("Claude model", MODELS, help="Opus is slower and costs more; use it for hard cases.")

if st.button("Investigate", type="primary", disabled=folder is None):
    with st.spinner("Testing explanations against the evidence..."):
        try:
            result = investigate(folder, model=model)
        except (AnalysisError, ValueError, KeyError) as e:
            st.error(f"Could not finish: {e}")
            st.stop()
        except Exception as e:  # missing credentials, network errors
            st.error(f"Could not reach Claude: {e}. Run `ant auth login` or set ANTHROPIC_API_KEY.")
            st.stop()
    colour = {"High": "red", "Watch": "orange", "Low": "green"}[result.rating.level]
    st.markdown(f"### Risk rating: :{colour}[{result.rating.level}]")
    st.markdown(result.report)
    st.download_button("Download report", result.report, file_name=f"{folder.name}.md")
