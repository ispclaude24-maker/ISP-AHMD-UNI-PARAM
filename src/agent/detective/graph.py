"""The investigation as a LangGraph workflow:

    load -> measure -> (red flags?) -> analyse -> rate -> report
                            \\--- none ----------------/

Claude is called through the official Anthropic SDK inside the analyse step;
LangGraph only orders the steps.
"""

from pathlib import Path
from typing import TypedDict

from langgraph.graph import END, START, StateGraph

from . import figures
from .analysis import DEFAULT_MODEL, Analysis, build_user_message, call_claude, check_and_enforce
from .data import EvidenceItem, Year, load_case
from .figures import Metrics
from .rating import NO_RED_FLAGS, Rating, rate
from .report import render


class State(TypedDict, total=False):
    folder: Path
    years: tuple[Year, Year]
    evidence: list[EvidenceItem]
    metrics: Metrics
    flags: list[str]
    analysis: Analysis | None
    rating: Rating
    report: str


def build_graph(client=None, model: str = DEFAULT_MODEL):
    def load(state: State) -> State:
        years, evidence = load_case(state["folder"])
        return {"years": years, "evidence": evidence}

    def measure(state: State) -> State:
        m = figures.compute(*state["years"])
        return {"metrics": m, "flags": figures.red_flags(m)}

    def analyse(state: State) -> State:
        nonlocal client
        if client is None:
            import anthropic
            client = anthropic.Anthropic()
        message = build_user_message(state["metrics"], state["flags"], state["evidence"])
        raw = call_claude(client, message, model)
        return {"analysis": check_and_enforce(raw, state["evidence"])}

    def rate_step(state: State) -> State:
        analysis = state.get("analysis")
        return {"rating": rate(analysis.hypotheses) if analysis else NO_RED_FLAGS}

    def report(state: State) -> State:
        return {"report": render(state["folder"].name, state["metrics"], state["flags"],
                                 state["evidence"], state["rating"], state.get("analysis"))}

    g = StateGraph(State)
    g.add_node("load", load)
    g.add_node("measure", measure)
    g.add_node("analyse", analyse)
    g.add_node("rate", rate_step)
    g.add_node("report", report)
    g.add_edge(START, "load")
    g.add_edge("load", "measure")
    # No red flags: rate Low without calling Claude.
    g.add_conditional_edges("measure", lambda s: "analyse" if s["flags"] else "rate",
                            ["analyse", "rate"])
    g.add_edge("analyse", "rate")
    g.add_edge("rate", "report")
    g.add_edge("report", END)
    return g.compile()
