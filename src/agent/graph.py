"""The investigation as a LangGraph workflow:

    load -> measure -> match -> (red flags?) -- none ------------------------------> rate -> report
                                     \\-> ask -> (answer pasted?) -> read_answer -> check -/
                                                 (paste mode, no answer yet: stop; prompt ready)
                                                 (API mode) ------> call_api ---/

The match step runs only when the case has a purchase register and GSTR-2B.
In paste mode (free) the analyst pastes `prompt` into claude.ai and runs the graph again with
`answer_text`; the deterministic steps simply run again. In API mode Claude is called through
the official Anthropic SDK. LangGraph only orders the steps.
"""

from pathlib import Path
from typing import TypedDict

from langgraph.graph import END, START, StateGraph

from . import figures
from .analysis import (DEFAULT_MODEL, Analysis, build_paste_prompt, build_user_message, call_claude,
                       check_and_enforce, parse_answer_text)
from .data import Case, EvidenceItem, load_case
from .match_evidence import match_evidence
from .rating import NO_RED_FLAGS, Rating, rate
from .report import render


class State(TypedDict, total=False):
    folder: Path
    paste: bool  # free mode: stop after preparing the prompt unless answer_text is given
    answer_text: str  # Claude's reply, pasted back from claude.ai
    case: Case
    flags: list[str]
    evidence: list[EvidenceItem]
    scan_notes: list[str]  # scanned invoices a person must check
    message: str
    prompt: str  # the full question for claude.ai
    raw: dict
    analysis: Analysis | None
    rating: Rating
    report: str


def build_graph(client=None, model: str = DEFAULT_MODEL):
    def load(state: State) -> State:
        case = load_case(state["folder"])
        return {"case": case, "evidence": list(case.evidence)}

    def measure(state: State) -> State:
        return {"flags": figures.red_flags(state["case"].months)}

    def match(state: State) -> State:
        case = state["case"]
        if case.gstr2b is None:
            return {}
        items, flags, notes = match_evidence(case.register, case.gstr2b, case.scans)
        return {"evidence": state["evidence"] + items, "flags": state["flags"] + flags, "scan_notes": notes}

    def ask(state: State) -> State:
        message = build_user_message(state["case"].months, state["flags"], state["evidence"])
        return {"message": message, "prompt": build_paste_prompt(message)}

    def read_answer(state: State) -> State:
        return {"raw": parse_answer_text(state["answer_text"])}

    def call_api(state: State) -> State:
        nonlocal client
        if client is None:
            import anthropic
            client = anthropic.Anthropic()
        return {"raw": call_claude(client, state["message"], model)}

    def check(state: State) -> State:
        return {"analysis": check_and_enforce(state["raw"], state["evidence"])}

    def rate_step(state: State) -> State:
        analysis = state.get("analysis")
        return {"rating": rate(analysis.hypotheses) if analysis else NO_RED_FLAGS}

    def report(state: State) -> State:
        case = state["case"]
        return {"report": render(case.name, case.months, state["flags"], state["evidence"],
                                 state["rating"], state.get("analysis"), state.get("scan_notes"))}

    def after_ask(state: State) -> str:
        if state.get("answer_text", "").strip():
            return "read_answer"
        return END if state.get("paste") else "call_api"

    g = StateGraph(State)
    for name, fn in [("load", load), ("measure", measure), ("match", match), ("ask", ask),
                     ("read_answer", read_answer), ("call_api", call_api), ("check", check),
                     ("rate", rate_step), ("report", report)]:
        g.add_node(name, fn)
    g.add_edge(START, "load")
    g.add_edge("load", "measure")
    g.add_edge("measure", "match")
    # No red flags: rate Low without asking Claude.
    g.add_conditional_edges("match", lambda s: "ask" if s["flags"] else "rate", ["ask", "rate"])
    g.add_conditional_edges("ask", after_ask, ["read_answer", "call_api", END])
    g.add_edge("read_answer", "check")
    g.add_edge("call_api", "check")
    g.add_edge("check", "rate")
    g.add_edge("rate", "report")
    g.add_edge("report", END)
    return g.compile()
