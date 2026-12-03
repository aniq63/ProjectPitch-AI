"""Graph nodes that gather project evidence and write a recruiter-ready entry."""

import io
import os
import re
import time
import zipfile
from collections import deque
from pathlib import PurePosixPath
from typing import Annotated, Optional
from urllib.parse import urldefrag, urljoin, urlparse

import requests
from bs4 import BeautifulSoup
from dotenv import load_dotenv

from src.agents.graph.states import ResumeProjectDescriptionState
from src.agents.llm.model import llm

load_dotenv()

# Optional token; without it GitHub's unauthenticated rate limit applies.
GITHUB_TOKEN = os.getenv("GITHUB_TOKEN")

# Source files kept when a repository is downloaded.
CODE_EXTENSIONS = {
    ".py", ".js", ".ts", ".jsx", ".tsx", ".java", ".c", ".h", ".cpp", ".hpp",
    ".cs", ".go", ".rs", ".rb", ".php", ".swift", ".kt", ".scala", ".sh",
    ".html", ".css", ".scss", ".sql", ".r", ".lua", ".dart", ".vue",
    ".json", ".yaml", ".yml", ".toml", ".md", ".ipynb", ".txt",
}
SKIP_DIRS = {"node_modules", ".git", "dist", "build", "__pycache__", "venv", ".venv"}
KEY_FILES = ("readme", "requirements", "pyproject", "package.json", "setup.py",
             "dockerfile", "docker-compose", "main", "app", "index", "server")
README_NAMES = ("readme.md", "readme.rst", "readme.txt", "readme")

# Website crawler settings: prioritize explanation pages, skip noise, detect metrics.
HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; ProjectInfoBot/1.0)"}
SKIP_EXT = (".pdf", ".jpg", ".jpeg", ".png", ".gif", ".svg", ".webp", ".zip",
            ".mp4", ".mp3", ".css", ".js", ".ico", ".xml", ".json")
PRIORITY_WORDS = ("feature", "how-it-works", "how_it_works", "overview", "about",
                  "product", "solution", "use-case", "usecase", "architecture",
                  "tech", "stack", "docs", "documentation", "api", "demo",
                  "case-stud", "result", "impact", "benchmark", "performance",
                  "integration", "security", "faq", "blog", "changelog")
SKIP_WORDS = ("login", "signin", "signup", "register", "cart", "checkout",
              "privacy", "terms", "cookie", "legal", "careers", "jobs",
              "unsubscribe", "account", "password", "tag/", "author/")
TECH_KEYWORDS = (
    # tech
    "python", "javascript", "typescript", "react", "node.js", "fastapi", "flask",
    "django", "docker", "kubernetes", "aws", "azure", "gcp", "postgresql", "mysql",
    "mongodb", "redis", "tensorflow", "pytorch", "scikit-learn", "langchain",
    "langgraph", "openai", "llm", "rag", "nlp", "machine learning", "pandas",
    "spark", "ci/cd", "terraform", "firebase", "supabase",
    # non-tech tools & skills
    "excel", "power bi", "tableau", "google analytics", "seo", "sem", "hubspot",
    "salesforce", "sap", "quickbooks", "jira", "notion", "figma", "canva",
    "photoshop", "adobe", "wordpress", "shopify", "mailchimp", "meta ads",
    "google ads", "crm", "a/b testing", "market research", "financial modeling",
    "budgeting", "forecasting", "content strategy", "social media", "ux research",
)
METRIC_PATTERN = re.compile(
    r"(\$|€|£|rs\.?\s?)?\d[\d,.]*\s?(%|x\b|k\b|m\b|\+|ms\b|seconds?\b|minutes?\b|hours?\b|"
    r"days?\b|weeks?\b|months?\b|users?\b|customers?\b|clients?\b|leads?\b|"
    r"downloads?\b|followers?\b|subscribers?\b|requests?\b|records?\b|"
    r"accuracy|faster|reduction|increase|growth|revenue|savings?|roi|conversion)",
    re.I,
)


# ---------- Shared helpers ----------

def ask(system: str, user: str) -> str:
    """Send one system/user pair to the LLM and flatten its response to text."""
    res = llm.invoke([("system", system), ("human", user)]).content
    if isinstance(res, list):
        return "".join(block.get("text", "") if isinstance(block, dict) else str(block) for block in res)
    return str(res)


def _clean(value: Optional[str]) -> str:
    return (value or "").strip()


def _file_priority(path: str) -> int:
    name = path.lower()
    if any(k in name.split("/")[-1] for k in KEY_FILES):
        return 0
    return 1 + name.count("/")  # shallower files first


def build_codebase_digest(codebase: dict[str, str],
                          per_file: int = 3000, total: int = 24000) -> str:
    """Fit the most relevant source files into a bounded prompt snippet."""
    parts, used = [], 0
    for path in sorted(codebase, key=_file_priority):
        chunk = f"### {path}\n{codebase[path][:per_file]}\n"
        if used + len(chunk) > total:
            break
        parts.append(chunk)
        used += len(chunk)
    tree = "\n".join(sorted(codebase))[:4000]
    return f"FILE TREE:\n{tree}\n\nKEY FILE CONTENTS:\n" + "\n".join(parts)


def _find_readme(codebase: dict[str, str]) -> str:
    # Root README first, then the shallowest nested one.
    candidates = [p for p in codebase if p.split("/")[-1].lower() in README_NAMES]
    if not candidates:
        return ""
    best = min(candidates, key=lambda p: p.count("/"))
    return codebase[best][:10000]


# ---------- GitHub source ----------

def extract_github(state: ResumeProjectDescriptionState):
    """Download a GitHub repo zip and keep text files for later analysis."""
    repo_url = _clean(state.get("github_url"))
    if not repo_url:
        return {"fetched_codebase": {}, "readme_content": ""}

    match = re.match(
        r"https?://github\.com/([^/]+)/([^/#?]+?)(?:\.git)?(?:/tree/([^/#?]+))?/?$",
        repo_url,
    )
    if not match:
        return {"fetched_codebase": {}, "readme_content": ""}
    owner, repo, branch = match.groups()

    api_url = f"https://api.github.com/repos/{owner}/{repo}/zipball/{branch or 'HEAD'}"
    headers = {"Accept": "application/vnd.github+json"}
    if GITHUB_TOKEN:
        headers["Authorization"] = f"Bearer {GITHUB_TOKEN}"

    try:
        response = requests.get(api_url, headers=headers, timeout=60)
        response.raise_for_status()
    except requests.RequestException:
        return {"fetched_codebase": {}, "readme_content": ""}

    codebase: dict[str, str] = {}
    with zipfile.ZipFile(io.BytesIO(response.content)) as zf:
        for info in zf.infolist():
            if info.is_dir() or info.file_size > 500_000:
                continue
            # GitHub zip entries include a top-level "<owner>-<repo>-<sha>/" folder.
            path = PurePosixPath(*PurePosixPath(info.filename).parts[1:])
            if any(part in SKIP_DIRS for part in path.parts):
                continue
            if path.suffix.lower() not in CODE_EXTENSIONS and path.name.lower() not in README_NAMES:
                continue
            try:
                codebase[str(path)] = zf.read(info).decode("utf-8")
            except UnicodeDecodeError:
                continue

    return {"fetched_codebase": codebase, "readme_content": _find_readme(codebase)}


# ---------- Website source ----------

def _normalize(url: str) -> str:
    url, _ = urldefrag(url)
    return url.rstrip("/")


def _same_site(url: str, base_netloc: str) -> bool:
    n = urlparse(url).netloc.lower().replace("www.", "")
    return n == base_netloc.lower().replace("www.", "")


def _priority(url: str) -> int:
    path = urlparse(url).path.lower()
    return 0 if any(w in path for w in PRIORITY_WORDS) else 1


def _is_useful(url: str) -> bool:
    low = url.lower()
    return not low.endswith(SKIP_EXT) and not any(w in low for w in SKIP_WORDS)


def _fetch(url: str, timeout: int):
    try:
        r = requests.get(url, headers=HEADERS, timeout=timeout)
        if r.status_code == 200 and "text/html" in r.headers.get("Content-Type", ""):
            return r.text
    except requests.RequestException:
        pass
    return None


def _parse_page(html: str, url: str) -> dict:
    try:
        soup = BeautifulSoup(html, "lxml")
    except Exception:
        soup = BeautifulSoup(html, "html.parser")

    # Collect links first, before removing nav/footer blocks that hold many links.
    links = set()
    for a in soup.find_all("a", href=True):
        href = a["href"].strip()
        if href.startswith(("mailto:", "tel:", "#", "javascript:")):
            continue
        links.add(_normalize(urljoin(url, href)))

    meta = {}
    for tag in soup.find_all("meta"):
        key = tag.get("name") or tag.get("property")
        if key in ("description", "og:description", "og:title", "keywords"):
            meta[key] = (tag.get("content") or "").strip()

    # Drop scripts and page chrome so only project content is analyzed.
    for t in soup(["script", "style", "noscript", "svg", "iframe", "form",
                   "nav", "footer", "header", "aside"]):
        t.decompose()
    for t in soup.select('[class*="cookie"], [id*="cookie"], [class*="banner"]'):
        t.decompose()

    text = soup.get_text(" ", strip=True)
    sentences = re.split(r"(?<=[.!?])\s+", text)
    metrics = [s.strip() for s in sentences
               if METRIC_PATTERN.search(s) and 20 < len(s) < 250]

    low = text.lower()
    tech = {k for k in TECH_KEYWORDS
            if re.search(r"(?<![\w])" + re.escape(k) + r"(?![\w])", low)}

    headings = [(h.name.upper(), h.get_text(" ", strip=True))
                for h in soup.find_all(["h1", "h2", "h3"]) if h.get_text(strip=True)]
    paragraphs = [p.get_text(" ", strip=True) for p in soup.find_all("p")
                  if len(p.get_text(strip=True)) > 40]
    bullets = [li.get_text(" ", strip=True) for li in soup.find_all("li")
               if 15 < len(li.get_text(strip=True)) < 300]

    return {
        "title": soup.title.get_text(strip=True) if soup.title else "",
        "meta": meta, "headings": headings, "paragraphs": paragraphs,
        "bullets": bullets, "metrics": metrics, "tech": tech, "links": links,
    }


def extract_project_web_info(
    website_url: Annotated[str, "The website / demo / docs URL of the project."],
    project_name: Annotated[str, "Name of the project (for the report header)."] = "",
    max_pages: Annotated[int, "Maximum number of pages to crawl."] = 8,
    timeout: Annotated[int, "Request timeout in seconds."] = 10,
    delay: Annotated[float, "Delay between requests in seconds."] = 0.3,
    max_chars: Annotated[int, "Max characters in the returned report."] = 15000,
) -> str:
    """Crawl a project's website (same domain only) and report what it does,
    how it works, the tech used, and any measurable results."""
    if not website_url.startswith(("http://", "https://")):
        website_url = "https://" + website_url
    start = _normalize(website_url)
    base_netloc = urlparse(start).netloc

    queue, seen, pages = deque([start]), {start}, []
    all_tech, all_metrics = set(), []

    while queue and len(pages) < max_pages:
        url = queue.popleft()
        html = _fetch(url, timeout)
        if not html:
            continue
        data = _parse_page(html, url)
        data["url"] = url
        pages.append(data)
        all_tech |= data["tech"]
        for m in data["metrics"]:
            if m not in all_metrics:
                all_metrics.append(m)

        for link in data["links"]:
            if link not in seen and _same_site(link, base_netloc) and _is_useful(link):
                seen.add(link)
                queue.append(link)
        queue = deque(sorted(queue, key=_priority))  # priority pages first
        time.sleep(delay)

    if not pages:
        return f"Could not fetch any content from {website_url}."

    home = pages[0]
    out = ["=" * 60,
           f"PROJECT WEBSITE REPORT: {project_name or base_netloc}",
           "=" * 60,
           f"Site         : {base_netloc}",
           f"Pages crawled: {len(pages)}",
           f"Homepage     : {home['title']}"]
    for k, v in home["meta"].items():
        out.append(f"{k:<13}: {v}")

    out.append("\n--- TECH MENTIONED ---")
    out.append(", ".join(sorted(all_tech)) or "None detected")

    out.append("\n--- METRICS / NUMBERS FOUND (use for Results) ---")
    if all_metrics:
        out.extend(f"  - {m}" for m in all_metrics[:15])
    else:
        out.append("  None found")

    seen_text = set()
    for i, page in enumerate(pages, 1):
        out.append(f"\n--- PAGE {i}: {page['title'] or '(no title)'} | {page['url']} ---")
        if page["headings"]:
            hs = [t for _, t in page["headings"] if t not in seen_text]
            seen_text.update(hs)
            if hs:
                out.append("Headings: " + " | ".join(hs[:12]))
        paras = [t for t in page["paragraphs"] if t not in seen_text][:10]
        seen_text.update(paras)
        if paras:
            out.append("Content:")
            out.extend(f"  {t}" for t in paras)
        bl = [t for t in page["bullets"] if t not in seen_text][:12]
        seen_text.update(bl)
        if bl:
            out.append("Key points:")
            out.extend(f"  • {t}" for t in bl)

    report = "\n".join(out)
    return report[:max_chars]


# ---------- Graph nodes ----------

def extract_web(state: ResumeProjectDescriptionState):
    url = _clean(state.get("website_url"))
    if not url:
        return {"fetched_website_data": "not provided"}
    try:
        data = extract_project_web_info(url, project_name=state["project_name"])
    except Exception as e:
        data = f"Website extraction failed: {e}"
    return {"fetched_website_data": data[:15000]}


def understand_codebase(state: ResumeProjectDescriptionState):
    codebase = state.get("fetched_codebase") or {}
    readme = state.get("readme_content") or ""
    if not codebase and not readme:
        return {"codebase_understanding": "not provided"}
    system = (
        "You are a senior engineer. Using the README first, then the code, report: "
        "1) what the project does in plain English and who it is for, "
        "2) user-facing features, 3) tech stack and libraries, 4) architecture, "
        "5) every measurable fact (accuracy, F1, latency, dataset size, trials, "
        "users, test counts) with the file it came from. Never invent facts."
    )
    user = f"README:\n{readme or 'not found'}\n\n{build_codebase_digest(codebase)}"
    return {"codebase_understanding": ask(system, user)}


# Merge README, website, code and user notes into one factual source of truth.
def project_resources_report(state: ResumeProjectDescriptionState):
    system = (
        "Merge all available sources into one factual 'Project Resources Report'. "
        "Use EXACTLY these sections:\n"
        "1. WHAT IT IS: one plain-English sentence a non-technical recruiter "
        "understands (product type + who it is for + what it does). "
        "Example: 'Chrome extension that summarizes Play Store app reviews into "
        "sentiment and topics for app owners'.\n"
        "2. PROBLEM IT SOLVES\n"
        "3. USER-FACING FEATURES\n"
        "4. TECH / TOOLS / SKILLS USED\n"
        "5. KEY ACTIONS (what the person built or did)\n"
        "6. VERIFIED METRICS: search README, notebooks, config and MLflow/Optuna logs for "
        "accuracy, F1, precision, latency, dataset size, trial counts, cache TTLs, "
        "user counts. List each with the file it came from.\n"
        "7. ENGINEERING PRACTICES (testing, CI/CD, deployment, monitoring)\n"
        "USER NOTES are the most trusted source. Some sources may be "
        "'not provided', which is normal. The project may be non-technical, so "
        "do not assume software. Write 'not stated' for anything unverified. "
        "Never invent anything."
    )
    user = (
        f"PROJECT: {state['project_name']}\n\n"
        f"USER NOTES:\n{_clean(state.get('project_notes')) or 'not provided'}\n\n"
        f"WEBSITE DATA:\n{state.get('fetched_website_data', 'not provided')}\n\n"
        f"CODEBASE ANALYSIS:\n{state.get('codebase_understanding', 'not provided')}\n\n"
        f"README (verbatim, high trust):\n{state.get('readme_content') or 'not provided'}\n\n"
    )
    return {"project_resources_report": ask(system, user)}


def description_planning(state: ResumeProjectDescriptionState):
    system = (
        "You are a resume strategist. Produce a plan with:\n"
        "A) ONE-LINER: <=20 words, plain English, says what the project is and who "
        "it is for. No jargon the recruiter would not know.\n"
        "B) STACK LINE: max 5 tools/skills most relevant to the target role.\n"
        "C) EXACTLY 3 bullets, each Result first, then Action (RA framework), each "
        "with a different job:\n"
        "   - Bullet 1 (PRODUCT IMPACT): what the user gets or what changed, then how "
        "it was built. Most relevant to the target role.\n"
        "   - Bullet 2 (CORE TECHNIQUE): the main method/skill (model, analysis, "
        "strategy, design system) and the outcome it produced.\n"
        "   - Bullet 3 (ENGINEERING / PROCESS RIGOR): reliability, automation, "
        "testing, deployment, scalability, or for non-tech: process, tools, "
        "stakeholder coordination.\n"
        "For each bullet list the verified fact it rests on and 2-3 ATS keywords from "
        "the report that match the role. Prefer user-visible results over internal "
        "details. A dataset or batch size is NOT a result unless it shows scale. "
        "If no real metric exists, plan a qualitative result and put "
        "[add real number: what to measure] where a number would help. "
        "Never invent facts."
    )
    user = (
        f"JOB ROLE: {state['job_role']}\nPROJECT: {state['project_name']}\n\n"
        f"REPORT:\n{state['project_resources_report']}"
    )
    return {"description_planning": ask(system, user)}


# Few-shot examples cover technical and non-technical projects, including no metrics.
EXAMPLES = """
EXAMPLE 1 (ML / data role)
**ReviewPulse** | Python, FastAPI, scikit-learn, Docker
*Chrome extension that turns app-store reviews into sentiment and topic insights for product teams.*
- Cut manual review analysis from hours to seconds by serving a sentiment classifier through a FastAPI backend with cached results.
- Surfaced recurring complaint themes across thousands of reviews by clustering text embeddings into labeled topics.
- Kept models current without manual work by automating retraining and deployment with CI/CD pipelines.

EXAMPLE 2 (software / backend role)
**TaskFlow API** | Node.js, PostgreSQL, Redis, AWS
*REST API for a team task-management app supporting real-time updates.*
- Sustained 2,000+ concurrent users with sub-200 ms responses by adding Redis caching and database indexing.
- Reduced production bugs by gating merges behind automated tests and a CI pipeline.
- Enabled zero-downtime releases by containerizing services and deploying on AWS.

EXAMPLE 3 (non-technical: marketing)
**Campus Fest Social Campaign** | Canva, Meta Ads, Google Analytics
*Social media campaign promoting a university cultural festival to students and local residents.*
- Grew event attendance 40% over the prior year by launching a 3-week Instagram and Meta Ads campaign targeted by age and location.
- Lifted Instagram engagement 2.5x by creating a content calendar and short-form videos in Canva.
- Improved ad spend efficiency by tracking click-through rates in Google Analytics and shifting budget to top-performing posts.

EXAMPLE 4 (non-technical: finance / business analyst)
**Retail Sales Dashboard** | Excel, Power BI, SQL
*Interactive dashboard that shows a retail chain's sales, margins and stock levels by store.*
- Cut weekly reporting time from 6 hours to 30 minutes by automating data refresh from SQL into Power BI.
- Identified three underperforming product lines by analyzing 2 years of sales data, informing a restocking decision.
- Standardized KPI definitions with store managers, ending conflicting spreadsheet versions.

EXAMPLE 5 (no metrics available)
**Portfolio Website** | React, Tailwind CSS, Vercel
*Personal portfolio site showcasing design and development projects.*
- Delivered a fast, mobile-friendly portfolio that [add real number: page speed score or visitors] by building reusable React components with Tailwind CSS.
- Improved discoverability by adding SEO metadata and semantic HTML.
- Enabled automatic updates by deploying through Vercel with Git-based continuous deployment.

STYLE RULES:
- A result must be a number found in the plan OR the literal placeholder [add real number: what to measure]. Never use "from X to Y" comparisons unless both values appear in the plan.
- Banned words: robust, seamless, end-to-end, high-performance, ensured, minimized, leveraged, cutting-edge.
- One idea per bullet. Never join two unrelated achievements with "and".
- Put a blank line between the title line and the one-liner.
"""


def write_resume_description(state: ResumeProjectDescriptionState):
    system = (
        "Write the final resume project entry from the plan.\n\n"
        "FORMAT (exactly):\n"
        "**<Project Name>** | <stack line, max 5 items>\n"
        "*<one-line summary: what it is and who it is for>*\n"
        "- <bullet 1>\n- <bullet 2>\n- <bullet 3>\n\n"
        "RULES:\n"
        "- Each bullet is 1-2 lines, starts with the RESULT then the ACTION "
        "('Cut X by Y by doing Z using A and B').\n"
        "- The one-liner must make sense to someone who has never seen the project.\n"
        "- Start verbs in past tense, plain text, no first person, no fluff words like "
        "'robust', 'seamless', 'ensured high'.\n"
        "- Keep jargon only if it is a keyword the target role would search for.\n"
        "- Do NOT invent metrics. Use the plan's [add real number: ...] placeholder "
        "if no verified number exists.\n"
        "- Do NOT copy numbers or facts from the examples; they only show style.\n"
        "- Output only the entry, nothing else.\n\n"
        f"STYLE EXAMPLES:\n{EXAMPLES}"
    )
    user = (
        f"JOB ROLE: {state['job_role']}\nPROJECT: {state['project_name']}\n\n"
        f"PLAN:\n{state['description_planning']}"
    )
    return {"project_description_resume": ask(system, user)}


# Final pass: a recruiter-style rewrite plus notes on numbers to verify.
def recruiter_optimizer(state: ResumeProjectDescriptionState):
    system = (
        "You are a senior technical recruiter with 15 years of experience screening "
        f"resumes for the role: {state['job_role']}. You spend 6 seconds per project "
        "entry. Review the draft and rewrite it to pass that screen.\n\n"
        "CHECKLIST (fix every failure):\n"
        "1. One-liner: understandable to a non-expert, under 20 words.\n"
        "2. Exactly 3 bullets, each at most 25 words, 1-2 lines.\n"
        "3. Each bullet starts with the RESULT, then the ACTION.\n"
        "4. Each bullet carries ONE idea. Split or cut extra ideas, "
        "and keep at most 2 tools per bullet.\n"
        "5. Results must be concrete. Replace vague claims ('instantly', 'stable', "
        "'without manual work') with a real number from the REPORT, or the "
        "placeholder [add real number: what to measure]. Never invent numbers.\n"
        "6. Strong past-tense verbs (Cut, Reduced, Automated, Built, Deployed). "
        "Ban: enabled, maintained, ensured, robust, seamless, end-to-end, "
        "leveraged, minimized.\n"
        "7. Keywords that matter for the target role appear naturally for ATS.\n"
        "8. Bullets together show: product impact, core skill, engineering rigor.\n\n"
        "OUTPUT FORMAT (exactly):\n"
        "<the rewritten entry: title line, blank line, italic one-liner, 3 bullets>\n"
        "---FEEDBACK---\n"
        "<2-4 short lines: what you fixed, and which numbers the candidate should "
        "fill in or verify before applying>"
    )
    user = (
        f"JOB ROLE: {state['job_role']}\n\n"
        f"DRAFT:\n{state['project_description_resume']}\n\n"
        f"VERIFIED FACTS (the only allowed source of numbers):\n"
        f"{state['project_resources_report']}"
    )
    raw = ask(system, user)
    entry, _, feedback = raw.partition("---FEEDBACK---")
    return {
        "optimized_project_description": entry.strip(),
        "recruiter_feedback": feedback.strip(),
    }
