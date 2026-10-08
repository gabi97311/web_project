import asyncio
from argon2 import PasswordHasher as Argon2Hasher
from argon2.exceptions import VerifyMismatchError, HashingError

from src.core.exceptions import HasherError

class PasswordHasher:
    def __init__(self, time_cost: int = 3, memory_cost: int = 65536, parallelism: int = 4):

        self._hasher = Argon2Hasher(
            time_cost=time_cost,
            memory_cost=memory_cost,
            parallelism=parallelism
        )

    async def hash(self, password: str) -> str:
        try:
            return await asyncio.to_thread(self._hasher.hash(password))
        except HashingError as e:
            raise HasherError from e

    
    async def verify(self, hashed_password: str, plain_password: str) -> bool:
        try:
            await asyncio.to_thread(self._hasher.verify, hashed_password, plain_password )
            return True
        except VerifyMismatchError:
            raise HasherError()

    async def needs_rehash(self, hashed_password: str) -> bool:
            return self._hasher.check_needs_rehash(hashed_password)

hasher = PasswordHasher()