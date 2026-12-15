"""Streamlit page for the ITC reconciliation. Every draft needs a person's decision."""

import tempfile
from pathlib import Path

import streamlit as st

from agent.reconcile.cli import run
from agent.reconcile.drafting import DEFAULT_MODEL, DraftError
from agent.reconcile.report import PendingApproval, render

SAMPLES = Path(__file__).resolve().parent.parent / "data" / "sample" / "itc"
MODELS = [DEFAULT_MODEL, "claude-opus-5-5"]
COLOURS = {"matched": "green", "amount mismatch": "orange", "missing in 2B": "red",
           "missing in books": "blue", "wrong GSTIN": "violet"}


def _rs(x) -> str:
    return f"Rs {x:,.2f}"


def show():
    st.header("ITC Reconciliation")
    st.caption("Matches your purchase register against GSTR-2B. Nothing is sent: you approve every email.")

    source = st.radio("Files", ["Sample month", "Upload my own files"], horizontal=True)
    register = gstr2b = None
    period = ""
    if source == "Sample month":
        case = st.selectbox("Sample", sorted(p.name for p in SAMPLES.iterdir() if p.is_dir()))
        register, gstr2b, period = (SAMPLES / case / "purchase_register.csv", SAMPLES / case / "gstr2b.json",
                                    case.replace("_", " ").title())
    else:
        reg_file = st.file_uploader("Purchase register (CSV or Excel)", type=["csv", "xlsx"])
        b_file = st.file_uploader("GSTR-2B JSON", type="json")
        period = st.text_input("Period", "this month")
        if reg_file and b_file:
            tmp = Path(tempfile.mkdtemp())
            register, gstr2b = tmp / reg_file.name, tmp / "gstr2b.json"
            register.write_bytes(reg_file.getvalue())
            gstr2b.write_bytes(b_file.getvalue())
    company = st.text_input("Your company name (used in the emails)")
    model = st.selectbox("Claude model", MODELS)

    if st.button("Reconcile", type="primary", disabled=register is None):
        with st.spinner("Matching invoices and drafting supplier emails..."):
            try:
                st.session_state.itc = (period, run(register, gstr2b, company, model=model))
            except (DraftError, ValueError, KeyError) as e:
                st.error(f"Could not finish: {e}")
                st.stop()
            except Exception as e:  # missing credentials, network errors
                st.error(f"Could not reach Claude: {e}. Run `ant auth login` or set ANTHROPIC_API_KEY.")
                st.stop()

    if "itc" not in st.session_state:
        return
    period, result = st.session_state.itc
    s = result.summary

    cols = st.columns(4)
    cols[0].metric("ITC in books", _rs(s.itc_in_books))
    cols[1].metric("Claim this month", _rs(s.itc_claimable))
    cols[2].metric("Defer", _rs(s.itc_deferred))
    cols[3].metric("ITC at risk", _rs(s.itc_at_risk))

    st.subheader("Invoices")
    rows = []
    for f in result.findings:
        inv = f.book or f.portal
        rows.append({"Supplier": inv.supplier_name, "Invoice": inv.number, "Result": f.classification,
                     "Claim": float(f.itc_claimable), "Defer": float(f.itc_deferred), "Why": f.reason})
    st.dataframe(rows, width="stretch", hide_index=True)

    st.subheader("Supplier emails to approve")
    if not result.drafts:
        st.success("No supplier needs chasing.")
    for i, d in enumerate(result.drafts):
        with st.expander(f"[{d.priority}] {d.supplier}: {d.decision}", expanded=d.decision == "pending"):
            st.write(d.explanation)
            d.subject = st.text_input("Subject", d.subject, key=f"subj{i}")
            d.body = st.text_area("Email", d.body, height=220, key=f"body{i}")
            a, r, _ = st.columns([1, 1, 4])
            if a.button("Approve", key=f"ok{i}"):
                d.decision = "approved"
                st.rerun()
            if r.button("Reject", key=f"no{i}"):
                d.decision = "rejected"
                st.rerun()

    st.subheader("ITC summary")
    try:
        summary = render(period, result.findings, s, result.drafts)
    except PendingApproval as e:
        st.info(f"The summary unlocks once every draft is decided. {e}")
        return
    st.markdown(summary)
    st.download_button("Download summary", summary, file_name="itc_summary.md")
