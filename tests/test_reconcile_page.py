from streamlit.testing.v1 import AppTest

from conftest import FakeClient
from test_reconcile_agent import good_answer

SCRIPT = """
import sys
sys.path[:0] = ["src", "tests"]
import functools
import agent.reconcile.cli as cli
from conftest import FakeClient
from test_reconcile_agent import good_answer
import reconcile_page
real = cli.run
reconcile_page.run = functools.partial(real, client=FakeClient(good_answer()))
reconcile_page.show()
"""


def test_summary_unlocks_only_after_every_draft_is_decided():
    at = AppTest.from_string(SCRIPT, default_timeout=30).run()
    assert not at.exception
    at.button[0].click().run()                      # Reconcile
    assert not at.exception
    assert any("unlocks once every draft is decided" in i.value for i in at.info)
    for i in range(3):  # each draft keeps its own Approve button
        [b for b in at.button if b.label == "Approve"][i].click().run()
    assert not at.exception
    assert any("ITC reconciliation summary" in m.value for m in at.markdown)
