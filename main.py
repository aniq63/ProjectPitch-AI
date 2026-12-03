from fastapi import FastAPI

from routes.project_routes import router as project_router

app = FastAPI(title="ProjectPitch-AI", version="0.1.0")
app.include_router(project_router)
