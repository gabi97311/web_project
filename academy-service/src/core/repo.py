from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.exceptions import RepositoryError


class BaseRepo:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def _commit(self, action: str) -> None:
        """Commit the transaction; roll back and wrap DB errors in RepositoryError."""
        try:
            await self._session.commit()
        except SQLAlchemyError as e:
            await self._session.rollback()
            raise RepositoryError(f"Failed to {action}: {e}") from e
