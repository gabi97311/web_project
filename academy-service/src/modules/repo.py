from sqlalchemy.ext.asyncio import AsyncSession

from src.modules.model import Module

class ModuleRepo:
    def __init__(self, session: AsyncSession):
        self._session = session
