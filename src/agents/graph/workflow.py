"""LangGraph workflow used to generate a recruiter-ready project description.

Import `run_workflow` (or `arun_workflow` from an async FastAPI route) instead of
using a module-level compiled graph, so importing this module has no side effects.
"""

from typing import Any, Optional

from langgraph.graph import END, START, StateGraph

from src.agents.graph.nodes import (
    description_planning,
    extract_github,
    extract_web,
    project_resources_report,
    recruiter_optimizer,
    understand_codebase,
    write_resume_description,
)
from src.agents.graph.states import ResumeProjectDescriptionState

# Compiled once and reused across requests; state is passed in per invocation.
_workflow = None


def build_workflow():
    """Wire the nodes together and return a compiled LangGraph graph."""
    builder = StateGraph(ResumeProjectDescriptionState)

    builder.add_node("extract_web", extract_web)
    builder.add_node("extract_github", extract_github)
    builder.add_node("understand_codebase", understand_codebase)
    builder.add_node("project_resources_report", project_resources_report)
    builder.add_node("description_planning", description_planning)
    builder.add_node("write_resume_description", write_resume_description)
    builder.add_node("recruiter_optimizer", recruiter_optimizer)

    # Parallel fan-out: website scraping and GitHub download run independently.
    builder.add_edge(START, "extract_web")
    builder.add_edge(START, "extract_github")
    builder.add_edge("extract_github", "understand_codebase")

    # Fan-in: LangGraph waits for both branches before building the report.
    builder.add_edge("extract_web", "project_resources_report")
    builder.add_edge("understand_codebase", "project_resources_report")

    builder.add_edge("project_resources_report", "description_planning")
    builder.add_edge("description_planning", "write_resume_description")
    builder.add_edge("write_resume_description", "recruiter_optimizer")
    builder.add_edge("recruiter_optimizer", END)

    return builder.compile()


def get_workflow():
    """Return the cached compiled graph, creating it on first use."""
    global _workflow
    if _workflow is None:
        _workflow = build_workflow()
    return _workflow


def _initial_state(
    project_name: str,
    job_role: str,
    github_url: Optional[str],
    website_url: Optional[str],
    project_notes: Optional[str],
) -> ResumeProjectDescriptionState:
    return ResumeProjectDescriptionState(
        project_name=project_name,
        job_role=job_role,
        github_url=github_url,
        website_url=website_url,
        project_notes=project_notes,
    )


def run_workflow(
    project_name: str,
    job_role: str,
    github_url: Optional[str] = None,
    website_url: Optional[str] = None,
    project_notes: Optional[str] = None,
) -> dict[str, Any]:
    """Run the full pipeline synchronously and return the final graph state.

    FastAPI usage: `result = run_workflow(...)` then read
    `result["optimized_project_description"]` and `result["recruiter_feedback"]`.
    """
    state = _initial_state(project_name, job_role, github_url, website_url, project_notes)
    return get_workflow().invoke(state)


async def arun_workflow(
    project_name: str,
    job_role: str,
    github_url: Optional[str] = None,
    website_url: Optional[str] = None,
    project_notes: Optional[str] = None,
) -> dict[str, Any]:
    """Async variant for FastAPI `async def` endpoints."""
    state = _initial_state(project_name, job_role, github_url, website_url, project_notes)
    return await get_workflow().ainvoke(state)


def visualize_workflow() -> None:
    """Optional notebook diagram; never called during import or API startup."""
    from IPython.display import Image, display

    display(Image(get_workflow().get_graph().draw_mermaid_png()))
