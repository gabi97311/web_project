"""Idempotent demo user seeder for auth-service (Qolqanat)."""

import asyncio
import json
import sys
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from src.core.config import settings
from src.user.model import User, UserRole
from src.utils.hash import hasher

DEMO_PASSWORD = "DemoPass123!"

DEMO_USERS = [
    {
        "username": "admin_demo",
        "email": "admin@qolqanat.kz",
        "first_name": "Айгерим",
        "last_name": "Нурланова",
        "role": UserRole.ADMIN,
        "is_verified": True,
        "is_active": True,
    },
    {
        "username": "instructor_demo",
        "email": "instructor@qolqanat.kz",
        "first_name": "Данияр",
        "last_name": "Сериков",
        "role": UserRole.INSTRUCTOR,
        "is_verified": True,
        "is_active": True,
    },
    {
        "username": "student_demo",
        "email": "student@qolqanat.kz",
        "first_name": "Алина",
        "last_name": "Касымова",
        "role": UserRole.STUDENT,
        "is_verified": True,
        "is_active": True,
    },
    {
        "username": "student_bek",
        "email": "bek@qolqanat.kz",
        "first_name": "Бекзат",
        "last_name": "Омаров",
        "role": UserRole.STUDENT,
        "is_verified": True,
        "is_active": True,
    },
    {
        "username": "student_mira",
        "email": "mira@qolqanat.kz",
        "first_name": "Мира",
        "last_name": "Тлеуова",
        "role": UserRole.STUDENT,
        "is_verified": False,
        "is_active": True,
    },
]


async def main() -> None:
    engine = create_async_engine(settings.AUTH_DATABASE_URL, echo=False)
    session_factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

    created = 0
    password_hash = await hasher.hash(DEMO_PASSWORD)

    async with session_factory() as session:
        for spec in DEMO_USERS:
            existing = await session.scalar(select(User).where(User.username == spec["username"]))
            if existing is None:
                user = User(
                    username=spec["username"],
                    email=spec["email"],
                    hashed_password=password_hash,
                    first_name=spec["first_name"],
                    last_name=spec["last_name"],
                    role=spec["role"],
                    is_verified=spec["is_verified"],
                    is_active=spec["is_active"],
                    totp_enabled=False,
                )
                session.add(user)
                created += 1
        await session.commit()

        rows = (await session.scalars(select(User))).all()
        user_map = {u.username: str(u.id) for u in rows}

    await engine.dispose()
    print(json.dumps({"created_users": created, "users": user_map}, ensure_ascii=False))


if __name__ == "__main__":
    if sys.platform.startswith("win"):
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    asyncio.run(main())
