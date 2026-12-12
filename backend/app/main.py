from __future__ import annotations

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes import router
from app.core.config import settings
from app.core.logging import logger

app = FastAPI(
    title="Edalysis API",
    description="Automated CSV Data Cleaning, Exploratory Data Analysis, Insights, and PDF Reporting API",
    version="1.0.0",
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    openapi_url="/api/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition"],
)


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    logger.exception("Unhandled error on %s: %s", request.url.path, str(exc))
    return JSONResponse(
        status_code=500,
        content={"detail": "An unexpected internal error occurred while processing your request."},
    )


app.include_router(router)


@app.get("/")
def root() -> dict:
    return {"name": settings.APP_NAME, "tagline": "CSV analysis workspace", "docs": "/api/docs"}
