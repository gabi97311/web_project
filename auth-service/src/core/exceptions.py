class AppError(Exception):
    """Base application exception."""
    pass

class DomainError(AppError):
    """Base domain exception."""
    pass

class NotFoundError(DomainError):
    def __init__(self, entity: str, entity_id: int | str):
        super().__init__(f"{entity} with id '{entity_id}' not found.")
        self.entity = entity
        self.entity_id = entity_id

class AlreadyExistsError(DomainError):
    pass

class InvalidCredentialsException(DomainError):
    pass

class DomainValidationError(DomainError):
    pass

class ForbiddenError(DomainError):
    pass

class AccountInactiveError(DomainError):
    pass

class RateLimitExceededError(DomainError):
    def __init__(self, retry_after: int, detail: str | None = None):
        self.retry_after = max(1, int(retry_after))
        super().__init__(
            detail or f"Too many failed login attempts. Try again in {self.retry_after} seconds."
        )

class InfrastructureError(AppError):
    """Base infrastructure and external service exception."""
    pass

class RepositoryError(InfrastructureError):
    pass

class ExternalServiceError(InfrastructureError):
    pass

class GeminiAPIError(ExternalServiceError):
    pass

class HasherError(InfrastructureError):
    pass

