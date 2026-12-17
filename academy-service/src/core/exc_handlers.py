import logging

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from src.core import exceptions as exc

logger = logging.getLogger(__name__)


async def not_found_handler(request: Request, error: exc.NotFoundError):
    return JSONResponse(status_code=404, content={"detail": str(error)})


async def already_exists_handler(request: Request, error: exc.AlreadyExistsError):
    return JSONResponse(status_code=409, content={"detail": str(error)})


async def conflict_handler(request: Request, error: exc.ConflictError):
    return JSONResponse(status_code=409, content={"detail": str(error)})


async def forbidden_handler(request: Request, error: exc.ForbiddenError):
    return JSONResponse(status_code=403, content={"detail": str(error)})


async def domain_validation_handler(request: Request, error: exc.DomainValidationError):
    return JSONResponse(status_code=422, content={"detail": str(error)})


async def repository_error_handler(request: Request, error: exc.RepositoryError):
    logger.error("Repository error: %s", error, exc_info=error)
    return JSONResponse(status_code=500, content={"detail": "Internal server error"})


def register_exception_handlers(app: FastAPI) -> None:
    app.add_exception_handler(exc.NotFoundError, not_found_handler)
    app.add_exception_handler(exc.AlreadyExistsError, already_exists_handler)
    app.add_exception_handler(exc.ConflictError, conflict_handler)
    app.add_exception_handler(exc.ForbiddenError, forbidden_handler)
    app.add_exception_handler(exc.DomainValidationError, domain_validation_handler)
    app.add_exception_handler(exc.RepositoryError, repository_error_handler)
