<p align="center">
	<img src="https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white" alt="Python 3.12" />
	<img src="https://img.shields.io/badge/FastAPI-Backend-009688?logo=fastapi&logoColor=white" alt="FastAPI" />
	<img src="https://img.shields.io/badge/LangGraph-Agent%20workflow-1C3C3C?logo=langchain&logoColor=white" alt="LangGraph" />
	<img src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black" alt="React 19" />
	<img src="https://img.shields.io/badge/Docker-Container-2496ED?logo=docker&logoColor=white" alt="Docker" />
</p>

<h1 align="center">ProjectPitch-AI</h1>

<p align="center">
	Turn a GitHub repository, project website, or your own notes into a role-tailored resume project entry.
</p>

<p align="center">
	ProjectPitch-AI gathers evidence about a project, drafts a concise three-bullet description, and flags metrics you should verify before applying.
</p>

## Screenshots

### Landing page

![ProjectPitch-AI landing page](images/1.PNG)

### Project workspace

![Project details and generation workflow](images/2.PNG)

### Generated resume entry and recruiter feedback

![Generated project description and recruiter review](images/3.PNG)

## What It Does

Provide a project name, the job role you are targeting, and at least one source: a GitHub repository, a project website, or your own notes. The application gathers available project details and generates:

- A project title and concise technology or skills line.
- A plain-language summary tailored to the target role.
- Three result-first resume bullets covering product impact, core skills, and engineering or process rigor.
- Recruiter feedback that calls out claims or missing numbers to verify.

The system is designed to avoid inventing project metrics. When source material does not support a number, the generated entry can include a placeholder for you to replace with a verified result.

## Workflow Architecture

The LangGraph pipeline collects website and repository evidence in parallel. Repository analysis follows the GitHub download, and both evidence paths join before the report, planning, writing, and review stages.

```mermaid
flowchart TD
		START([Start]) --> WEB[Extract website content]
		START --> GITHUB[Download GitHub repository]
		GITHUB --> CODE[Understand codebase and README]
		WEB --> REPORT[Build project resources report]
		CODE --> REPORT
		REPORT --> PLAN[Plan role-specific entry]
		PLAN --> WRITE[Write resume description]
		WRITE --> REVIEW[Recruiter optimization and feedback]
		REVIEW --> END([Return result])
```

1. **Collect sources:** Crawl useful pages on the supplied website and download supported text files from the GitHub repository.
2. **Analyze the codebase:** Summarize the README, source files, architecture, tools, and verifiable metrics.
3. **Combine evidence:** Build a report from user notes, website content, and repository analysis. User notes are treated as the most trusted source.
4. **Plan for the role:** Select relevant skills and plan three distinct bullets around impact, core technique, and engineering or process rigor.
5. **Draft and review:** Write the entry, then have a recruiter-focused pass check clarity, length, result-first wording, and unsupported numbers.

Website and GitHub extraction run as parallel graph branches. The graph is compiled once and reused by the API; each request supplies its own state.

## Technology

- **Backend:** Python 3.12, FastAPI, Pydantic, Uvicorn
- **Workflow and LLM:** LangGraph, LangChain, Google Gemini (`gemini-3.5-flash-lite`)
- **Source extraction:** GitHub repository archives, Requests, Beautiful Soup, and lxml
- **Frontend:** React 19, TypeScript, and Vite
- **Tests:** pytest and FastAPI TestClient
- **Container:** Docker

## Run Locally

### Requirements

- Python 3.12 or later
- Node.js and npm
- A Google AI Studio API key for Gemini

### Start the backend

From the repository root, create a `.env` file and set your API key:

```dotenv
GOOGLE_API_KEY=your_google_api_key
```

Then install the Python dependencies and start FastAPI:

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

On Windows PowerShell, activate the environment with `.venv\Scripts\Activate.ps1`.

The API is available at `http://127.0.0.1:8000`. Interactive API documentation is at `http://127.0.0.1:8000/docs`.

### Start the frontend

In a second terminal:

```bash
cd frontend
npm ci
npm run dev
```

Open the Vite URL shown in the terminal, usually `http://localhost:5173`. Vite proxies `/api` requests to the local backend on port `8000`. To use another backend, set `VITE_API_BASE_URL` in the frontend environment to its base URL.

## Run the Backend with Docker

Pull the published backend image:

```bash
docker pull aniqramzan/projectpitch-backend:latest
```

Run the API container and provide the Google API key at runtime:

```bash
docker run --rm --name projectpitch-backend \
	-p 8000:8000 \
	-e GOOGLE_API_KEY=your_google_api_key \
	aniqramzan/projectpitch-backend:latest
```

The container exposes the backend on port `8000`; it does not serve the frontend. Start the frontend separately using the steps above. The default CORS configuration allows the local Vite origins `http://localhost:5173` and `http://127.0.0.1:5173`. Set `FRONTEND_ORIGINS` on the container to a comma-separated list when serving the frontend from other origins.

## API

### `POST /api/v1/generate-project-description`

Required fields are `project_name` and `job_role`. Include at least one of `github_url`, `website_url`, or `project_notes` to provide project evidence.

Example request:

```json
{
	"project_name": "Match Predictor",
	"job_role": "Machine Learning Engineer",
	"github_url": "https://github.com/example/match-predictor",
	"website_url": "https://example.com/match-predictor",
	"project_notes": "Trained and evaluated a match prediction model."
}
```

Example response:

```json
{
	"project_name": "Match Predictor",
	"description": "**Match Predictor** | Python, FastAPI, scikit-learn\n*Project summary tailored to the target role.*\n- Result-first bullet one.\n- Result-first bullet two.\n- Result-first bullet three.",
	"feedback": "Verify any bracketed metrics before applying."
}
```

## Configuration

| Variable | Purpose |
| --- | --- |
| `GOOGLE_API_KEY` | Required API key used by the Google Gemini model. |
| `GITHUB_TOKEN` | Optional GitHub token for authenticated API requests and higher rate limits. |
| `FRONTEND_ORIGINS` | Optional comma-separated list of allowed browser origins; defaults to the two local Vite origins. |
| `VITE_API_BASE_URL` | Optional frontend API base URL; leave unset when using the Vite development proxy. |

Keep API keys out of source control and provide them through a local environment file or your deployment platform's secret manager.

## Tests

Run the backend tests from the repository root:

```bash
pytest
```

Build the frontend:

```bash
cd frontend
npm ci
npm run build
```

## License

See [LICENSE](LICENSE).
