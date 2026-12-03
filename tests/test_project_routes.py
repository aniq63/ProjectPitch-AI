from typing import Any

import pytest
from fastapi.testclient import TestClient

from main import app
from src.routes import project_routes

URL = "/api/v1/generate-project-description"

client = TestClient(app)


@pytest.fixture
def workflow_calls(monkeypatch: pytest.MonkeyPatch) -> dict[str, Any]:
    """Replace the real LangGraph run with a deterministic fake."""
    calls: dict[str, Any] = {}

    def fake_run_workflow(**kwargs: Any) -> dict[str, str]:
        calls.update(kwargs)
        return {
            "optimized_project_description": (
                "**Match Predictor** | FastAPI, Scikit-learn\n"
                "Web app that predicts match outcomes.\n"
                "- Reached [X]% accuracy by tuning an AdaBoost model."
            ),
            "recruiter_feedback": "- Replace [X]% with your real accuracy.",
        }

    monkeypatch.setattr(project_routes, "run_workflow", fake_run_workflow)
    return calls


def test_generate_project_description_success(workflow_calls: dict[str, Any]) -> None:
    response = client.post(
        URL,
        json={
            "project_name": "  Match Predictor  ",
            "job_role": "  Machine Learning Engineer  ",
            "github_url": "  https://github.com/example/match-predictor  ",
            "website_url": "   ",
            "project_notes": "  Trained an AdaBoost model on 10 seasons.  ",
        },
    )

    assert response.status_code == 200
    assert response.json() == {
        "project_name": "Match Predictor",
        "description": (
            "**Match Predictor** | FastAPI, Scikit-learn\n"
            "Web app that predicts match outcomes.\n"
            "- Reached [X]% accuracy by tuning an AdaBoost model."
        ),
        "feedback": "- Replace [X]% with your real accuracy.",
    }

    assert workflow_calls == {
        "project_name": "Match Predictor",
        "job_role": "Machine Learning Engineer",
        "github_url": "https://github.com/example/match-predictor",
        "website_url": None,
        "project_notes": "Trained an AdaBoost model on 10 seasons.",
    }


def test_generate_project_description_defaults_missing_feedback(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def fake_run_workflow(**_: Any) -> dict[str, str]:
        return {"optimized_project_description": "**Project** | Python"}

    monkeypatch.setattr(project_routes, "run_workflow", fake_run_workflow)

    response = client.post(
        URL,
        json={
            "project_name": "Project",
            "job_role": "Engineer",
            "project_notes": "Built a small tool.",
        },
    )

    assert response.status_code == 200
    assert response.json()["feedback"] == ""


def test_generate_project_description_returns_500_when_workflow_fails(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def failing_run_workflow(**_: Any) -> dict[str, str]:
        raise RuntimeError("pipeline exploded")

    monkeypatch.setattr(project_routes, "run_workflow", failing_run_workflow)

    response = client.post(
        URL,
        json={
            "project_name": "Project",
            "job_role": "Engineer",
            "project_notes": "Built a small tool.",
        },
    )

    assert response.status_code == 500
    assert response.json() == {"detail": "Failed to generate project description"}


def test_generate_project_description_validates_required_fields() -> None:
    response = client.post(URL, json={"project_name": "", "job_role": ""})

    assert response.status_code == 422
    invalid_fields = {error["loc"][-1] for error in response.json()["detail"]}
    assert {"project_name", "job_role"} <= invalid_fields
