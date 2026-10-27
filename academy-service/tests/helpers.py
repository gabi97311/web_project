"""Shared test helpers. Imported (never re-executed) by conftest and the tests."""
import datetime as dt
import uuid

import jwt
from cryptography.hazmat.primitives.asymmetric import ec

# One key pair for the whole test run. conftest registers its public half in the service.
PRIVATE_KEY = ec.generate_private_key(ec.SECP256R1())


def make_token(
    role: str | None = "instructor",
    *,
    token_type: str = "access",
    expires_in: int = 900,
    sub: str | None = None,
    key=PRIVATE_KEY,
) -> str:
    """Build a JWT like auth-service does. role=None -> token without the `role` claim."""
    payload = {
        "sub": sub or str(uuid.uuid4()),
        "type": token_type,
        "exp": dt.datetime.now(dt.timezone.utc) + dt.timedelta(seconds=expires_in),
    }
    if role is not None:
        payload["role"] = role
    return jwt.encode(payload, key, algorithm="ES256")
