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
        content={"detail": "AI provider service unavailable."}
    )


async def hasher_error_handler(request: Request, ext: exc.HasherError):
    return JSONResponse(
        status_code=500,
        content={"detail": "Internal server error during data processing."},
    )

async def invalid_credentials_handler(request: Request, ext: exc.InvalidCredentialsException):
    return JSONResponse(
        status_code=401,
        content={"detail": "Invalid username or password"}
    )


async def domain_validation_handler(request: Request, err: exc.DomainValidationError):
    return JSONResponse(
        status_code=422,
        content={"detail": str(err)},
    )


async def forbidden_handler(request: Request, err: exc.ForbiddenError):
    return JSONResponse(
        status_code=403,
        content={"detail": str(err) or "Insufficient permissions"},
    )


async def account_inactive_handler(request: Request, err: exc.AccountInactiveError):
    return JSONResponse(
        status_code=403,
        content={"detail": str(err) or "Account is deactivated"},
    )


async def rate_limit_handler(request: Request, err: exc.RateLimitExceededError):
    return JSONResponse(
        status_code=429,
        content={"detail": str(err)},
        headers={"Retry-After": str(err.retry_after)},
    )


def register_exception_handlers(app: FastAPI) -> None:
    app.add_exception_handler(exc.AlreadyExistsError, already_exists_handler)
    app.add_exception_handler(exc.NotFoundError, not_found_handler)
    app.add_exception_handler(exc.RepositoryError, repository_error_handler)
    app.add_exception_handler(exc.GeminiAPIError, gemini_api_error_handler)
    app.add_exception_handler(exc.HasherError, hasher_error_handler)
    app.add_exception_handler(exc.InvalidCredentialsException, invalid_credentials_handler)
    app.add_exception_handler(exc.DomainValidationError, domain_validation_handler)
    app.add_exception_handler(exc.ForbiddenError, forbidden_handler)
    app.add_exception_handler(exc.AccountInactiveError, account_inactive_handler)
    app.add_exception_handler(exc.RateLimitExceededError, rate_limit_handler)
