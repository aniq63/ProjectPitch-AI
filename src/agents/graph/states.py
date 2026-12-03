from typing import Optional, TypedDict
from typing_extensions import NotRequired

class ResumeProjectDescriptionState(TypedDict):
    # Inputs
    github_url: NotRequired[Optional[str]]
    website_url: NotRequired[Optional[str]]
    project_notes: NotRequired[Optional[str]]
    job_role: str
    project_name: str

    # Node outputs
    fetched_website_data: NotRequired[str]
    fetched_codebase: NotRequired[dict[str, str]]
    codebase_understanding: NotRequired[str]
    project_resources_report: NotRequired[str]
    description_planning: NotRequired[str]
    readme_content: NotRequired[str]
    optimized_project_description: NotRequired[str]
    recruiter_feedback: NotRequired[str]

    # Final output
    project_description_resume: NotRequired[str]