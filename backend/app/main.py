"""FastAPI entry point: `uvicorn app.main:create_app --factory --reload`."""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes import VERSION, api, public
from app.config import Settings, get_settings
from app.core.orchestrator import RushCore
from app.providers.base import AIProvider, ProviderError
from app.providers.registry import build_provider
from app.storage.repository import Repository, build_repository

log = logging.getLogger("rush_jr")


def create_app(
    settings: Settings | None = None,
    provider: AIProvider | None = None,
    repo: Repository | None = None,
) -> FastAPI:
    logging.basicConfig(level=logging.INFO)
    settings = settings or get_settings()
    owns_repo = repo is None
    db_url = settings.database_url.get_secret_value() if settings.database_url else None
    repo = repo or build_repository(db_url, settings.database_path)
    provider = provider or build_provider(settings)

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        if not settings.ai_configured:
            log.warning("ANTHROPIC_API_KEY is not set: /api/v1/chat will return 503.")
        yield
        if owns_repo:
            repo.close()

    app = FastAPI(title="RUSH JR. Backend", version=VERSION, lifespan=lifespan)
    app.state.settings = settings
    app.state.repo = repo
    app.state.core = RushCore(provider, repo, settings.history_window)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        allow_headers=["Authorization", "Content-Type"],
    )

    # Every error leaves the server as {"error": code, "message": safe text}.
    @app.exception_handler(ProviderError)
    async def _provider_error(_: Request, exc: ProviderError):
        return JSONResponse({"error": exc.code, "message": exc.user_message}, status_code=exc.status_code)

    @app.exception_handler(HTTPException)
    async def _http_error(_: Request, exc: HTTPException):
        return JSONResponse({"error": "http_error", "message": str(exc.detail)}, status_code=exc.status_code)

    @app.exception_handler(RequestValidationError)
    async def _validation_error(_: Request, exc: RequestValidationError):
        first = exc.errors()[0] if exc.errors() else {}
        field = ".".join(str(p) for p in first.get("loc", []) if p != "body")
        msg = f"{field}: {first.get('msg', 'invalid input')}" if field else "Invalid input."
        return JSONResponse({"error": "invalid_request", "message": msg}, status_code=422)

    @app.exception_handler(Exception)
    async def _unhandled(_: Request, exc: Exception):
        log.exception("Unhandled error", exc_info=exc)
        return JSONResponse({"error": "internal", "message": "Something went wrong on the server."}, status_code=500)

    app.include_router(public)
    app.include_router(api)
    return app
