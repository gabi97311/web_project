from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from src.core import exceptions as exc

async def already_exists_handler(request: Request, exc: exc.AlreadyExistsError):
    return JSONResponse(status_code=409, content={"detail": str(exc)})


async def not_found_handler(request: Request, exc: exc.NotFoundError):
    return JSONResponse(status_code=404, content={"detail": str(exc)})


async def repository_error_handler(request: Request, exc: exc.RepositoryError):
    return JSONResponse(status_code=500, content={"detail": "Internal server error"})

async def gemini_api_error_handler(request: Request, exc: exc.GeminiAPIError):
    return JSONResponse(
        status_code=502,
        content={"detail": f"Gemini API error: {str(exc)}"},
    )

def register_exception_handlers(app: FastAPI) -> None:
    app.add_exception_handler(exc.AlreadyExistsError, already_exists_handler)
    app.add_exception_handler(exc.NotFoundError, not_found_handler)
    app.add_exception_handler(exc.RepositoryError, repository_error_handler)
    app.add_exception_handler(exc.GeminiAPIError,gemini_api_error_handler)