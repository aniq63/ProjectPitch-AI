from logging import getLogger
from typing import Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from src.agents.graph.workflow import run_workflow

router = APIRouter(prefix="/api/v1", tags=["project-description"])
logger = getLogger(__name__)


class ProjectDescriptionRequest(BaseModel):
    project_name: str = Field(min_length=1, max_length=200)
    job_role: str = Field(min_length=1, max_length=200)
    github_url: Optional[str] = None
    website_url: Optional[str] = None
    project_notes: Optional[str] = None


class ProjectDescriptionResponse(BaseModel):
    project_name: str
    description: str
    feedback: str


def _clean_optional(value: Optional[str]) -> Optional[str]:
    if not value:
        return None
    return value.strip() or None


@router.post("/generate-project-description", response_model=ProjectDescriptionResponse)
def generate_project_description(request: ProjectDescriptionRequest) -> ProjectDescriptionResponse:
    project_name = request.project_name.strip()
    try:
        result = run_workflow(
            project_name=project_name,
            job_role=request.job_role.strip(),
            github_url=_clean_optional(request.github_url),
            website_url=_clean_optional(request.website_url),
            project_notes=_clean_optional(request.project_notes),
        )
    except Exception as exc:
        logger.exception("Failed to generate project description")
        raise HTTPException(
            status_code=500,
            detail="Failed to generate project description",
        ) from exc

    return ProjectDescriptionResponse(
        project_name=project_name,
        description=result["optimized_project_description"],
        feedback=result.get("recruiter_feedback", ""),
    )
