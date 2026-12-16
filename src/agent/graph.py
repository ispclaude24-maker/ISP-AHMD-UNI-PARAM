"""The investigation as a LangGraph workflow:

    load -> measure -> match -> (red flags?) -> analyse -> rate -> report
                                    \\--- none -------------/

The match step runs only when the case has a purchase register and GSTR-2B. Claude is called
through the official Anthropic SDK inside the analyse step; LangGraph only orders the steps.
"""

from pathlib import Path
from typing import TypedDict

from langgraph.graph import END, START, StateGraph

from . import figures
from .analysis import DEFAULT_MODEL, Analysis, build_user_message, call_claude, check_and_enforce
from .data import Case, EvidenceItem, load_case
from .match_evidence import match_evidence
from .rating import NO_RED_FLAGS, Rating, rate
from .report import render


class State(TypedDict, total=False):
    folder: Path
    case: Case
    flags: list[str]
    evidence: list[EvidenceItem]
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
        if case.register is None:
            return {}
        return {"evidence": state["evidence"] + match_evidence(case.register, case.gstr2b)}

    def analyse(state: State) -> State:
        nonlocal client
        if client is None:
            import anthropic
            client = anthropic.Anthropic()
        message = build_user_message(state["case"].months, state["flags"], state["evidence"])
        raw = call_claude(client, message, model)
        return {"analysis": check_and_enforce(raw, state["evidence"])}

    def rate_step(state: State) -> State:
        analysis = state.get("analysis")
        return {"rating": rate(analysis.hypotheses) if analysis else NO_RED_FLAGS}

    def report(state: State) -> State:
        case = state["case"]
        return {"report": render(case.name, case.months, state["flags"], state["evidence"],
                                 state["rating"], state.get("analysis"))}

    g = StateGraph(State)
    for name, fn in [("load", load), ("measure", measure), ("match", match),
                     ("analyse", analyse), ("rate", rate_step), ("report", report)]:
        g.add_node(name, fn)
    g.add_edge(START, "load")
    g.add_edge("load", "measure")
    g.add_edge("measure", "match")
    # No red flags: rate Low without calling Claude.
    g.add_conditional_edges("match", lambda s: "analyse" if s["flags"] else "rate", ["analyse", "rate"])
    g.add_edge("analyse", "rate")
    g.add_edge("rate", "report")
    g.add_edge("report", END)
    return g.compile()
