import json

from streamlit.testing.v1 import AppTest

from conftest import ROOT, fake_invoices_answer

APP = str(ROOT / "src" / "app.py")


def test_page_rates_the_clean_sample_without_claude():
    at = AppTest.from_file(APP, default_timeout=60).run()
    assert not at.exception
    assert at.header[0].value == "Investigate a borrower"
    at.selectbox[0].select("clean").run()
    at.button[0].click().run()
    assert not at.exception
    assert any("Risk rating" in m.value and "Low" in m.value for m in at.markdown)


def test_free_mode_paste_flow():
    at = AppTest.from_file(APP, default_timeout=60).run()
    at.selectbox[0].select("fake_invoices").run()
    at.button[0].click().run()                         # Investigate
    assert not at.exception
    assert "Reply with one JSON object" in at.code[0].value
    at.text_area[0].input("```json\n" + json.dumps(fake_invoices_answer()) + "\n```").run()
    [b for b in at.button if b.label == "Finish report"][0].click().run()
    assert not at.exception
    assert any("Risk rating" in m.value and "High" in m.value for m in at.markdown)
