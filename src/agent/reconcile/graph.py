"""load -> match -> (anything to chase?) -> draft -> done.  Claude is called only in `draft`."""

from pathlib import Path
from typing import TypedDict

from langgraph.graph import END, START, StateGraph

from matching import Finding, Summary, reconcile, summarize
from parsers import Invoice, load_gstr2b, load_purchase_register

from . import drafting
from .drafting import DEFAULT_MODEL, Draft


class State(TypedDict, total=False):
    register: Path
    gstr2b: Path
    company: str
    books: list[Invoice]
    portal: list[Invoice]
    findings: list[Finding]
    summary: Summary
    drafts: list[Draft]


def build_graph(client=None, model: str = DEFAULT_MODEL):
    def load(state: State) -> State:
        return {"books": load_purchase_register(state["register"]), "portal": load_gstr2b(state["gstr2b"])}

    def match(state: State) -> State:
        findings = reconcile(state["books"], state["portal"])
        return {"findings": findings, "summary": summarize(findings)}

    def draft(state: State) -> State:
        nonlocal client
        if client is None:
            import anthropic
            client = anthropic.Anthropic()
        groups = drafting.group_by_supplier(state["findings"])
        message = drafting.build_user_message(groups, state.get("company") or "our company")
        return {"drafts": drafting.check(drafting.call_claude(client, message, model), groups)}

    g = StateGraph(State)
    g.add_node("load", load)
    g.add_node("match", match)
    g.add_node("draft", draft)
    g.add_edge(START, "load")
    g.add_edge("load", "match")
    # Nothing to chase: skip Claude entirely.
    g.add_conditional_edges(
        "match", lambda s: "draft" if drafting.group_by_supplier(s["findings"]) else END, ["draft", END])
    g.add_edge("draft", END)
    return g.compile()
