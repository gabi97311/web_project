class DomainError(Exception):
    """Базовый класс для всех доменных ошибок приложения."""
    pass

class NotFoundError(DomainError):
    """Базовый класс для ошибок 'не найдено'."""
    pass

class AlreadyExistsError(DomainError):
    """Базовый класс для ошибок 'уже существует'."""
    pass

class ValidationError(DomainError):
    """Базовый класс для доменных ошибок валидации (не путать с pydantic)."""
    pass

class RepositoryError(Exception):
    """Базовая ошибка уровня репозитория/инфраструктуры."""
    pass

class GeminiAPIError(Exception):
    pass