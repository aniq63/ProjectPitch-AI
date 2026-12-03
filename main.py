import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from src.routes.project_routes import router as project_router

app = FastAPI(title="ProjectPitch-AI", version="0.1.0")

origins = [
    origin.strip()
    for origin in os.getenv(
        "FRONTEND_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173",
    ).split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(project_router)
