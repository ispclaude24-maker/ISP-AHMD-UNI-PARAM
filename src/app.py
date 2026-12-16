"""LedgerLens Streamlit front end.

Run from the repo root:  .venv\\Scripts\\streamlit run src\\app.py
"""

import streamlit as st

import reconcile_page

st.set_page_config(page_title="LedgerLens", layout="wide")
st.sidebar.title("LedgerLens")
reconcile_page.show()
