from datetime import datetime, timezone
from uuid import UUID

from sqlalchemy import delete, select, update
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.exceptions import RepositoryError
from src.mfa.model import WebAuthnCredential


class WebAuthnCredentialRepo:
    def __init__(self, session: AsyncSession):
        self._session = session

    async def list_for_user(self, user_id: UUID) -> list[WebAuthnCredential]:
        stmt = (
            select(WebAuthnCredential)
            .where(WebAuthnCredential.user_id == user_id)
            .order_by(WebAuthnCredential.created_at.desc())
        )
        result = await self._session.execute(stmt)
        return list(result.scalars().all())

    async def get_by_credential_id(
        self, user_id: UUID, credential_id: str
    ) -> WebAuthnCredential | None:
        stmt = select(WebAuthnCredential).where(
            WebAuthnCredential.user_id == user_id,
            WebAuthnCredential.credential_id == credential_id,
        )
        result = await self._session.execute(stmt)
        return result.scalar_one_or_none()

    async def create(
        self,
        *,
        user_id: UUID,
        credential_id: str,
        public_key: bytes,
        sign_count: int,
        device_name: str,
        transports: str | None = None,
    ) -> WebAuthnCredential:
        cred = WebAuthnCredential(
            user_id=user_id,
            credential_id=credential_id,
            public_key=public_key,
            sign_count=sign_count,
            device_name=device_name,
            transports=transports,
        )
        self._session.add(cred)
        try:
            await self._session.commit()
            await self._session.refresh(cred)
            return cred
        except SQLAlchemyError as e:
            await self._session.rollback()
            raise RepositoryError(f"Failed to store WebAuthn credential: {e}") from e

    async def update_usage(self, cred_pk: UUID, new_sign_count: int) -> None:
        stmt = (
            update(WebAuthnCredential)
            .where(WebAuthnCredential.id == cred_pk)
            .values(
                sign_count=new_sign_count,
                last_used_at=datetime.now(timezone.utc),
            )
        )
        try:
            await self._session.execute(stmt)
            await self._session.commit()
        except SQLAlchemyError as e:
            await self._session.rollback()
            raise RepositoryError(f"Failed to update WebAuthn usage: {e}") from e

    async def delete_for_user(self, user_id: UUID, cred_pk: UUID) -> bool:
        stmt = delete(WebAuthnCredential).where(
            WebAuthnCredential.id == cred_pk,
            WebAuthnCredential.user_id == user_id,
        )
        try:
            res = await self._session.execute(stmt)
            await self._session.commit()
            return (res.rowcount or 0) > 0
        except SQLAlchemyError as e:
            await self._session.rollback()
            raise RepositoryError(f"Failed to delete WebAuthn credential: {e}") from e
