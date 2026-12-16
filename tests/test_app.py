from streamlit.testing.v1 import AppTest

from conftest import ROOT


def test_page_investigates_the_clean_sample_without_claude():
    at = AppTest.from_file(str(ROOT / "src" / "app.py"), default_timeout=60).run()
    assert not at.exception
    assert at.header[0].value == "Investigate a borrower"
    at.selectbox[0].select("clean").run()
    at.button[0].click().run()
    assert not at.exception
    assert any("Risk rating" in m.value and "Low" in m.value for m in at.markdown)
