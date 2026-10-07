from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.user.scheme import UserCreate
from src.user.model import User

class UserRepo:
    def __init__(self, session: AsyncSession):
        self._session = session

    async def get_user_by_username(self, username: str) -> User:
        stmt = select(User).where(User.username == username)

    async def create(self, user_create: UserCreate): 
        pass
