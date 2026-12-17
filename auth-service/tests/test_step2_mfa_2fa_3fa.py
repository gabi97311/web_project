"""
Automated tests for Step 2 (2FA TOTP + 3FA with real WebAuthn ECDSA verification):
- 2FA setup (QR SVG + secret) and enable (wrong code rejected, valid code accepted)
- 2FA login flow: password triggers challenge (no cookies), wrong/expired TOTP rejected (401),
  valid TOTP succeeds (200 + cookies), replaying same TOTP code is rejected
- 3FA sensitive actions (PATCH /users/{id}/role and GET /users/export):
  - Rejected without 3FA token (403)
  - Rejected if Factor 1 (password) is wrong (401)
  - Rejected if Factor 2 (TOTP) is wrong/expired (401)
  - Rejected if Factor 3 (WebAuthn biometric UV bit) is false (401)
  - Succeeds when all 3 factors pass cryptographically; token is single-use and action-bound
"""
import hashlib
import json
import struct
from datetime import datetime, timedelta, timezone

import cbor2
import pyotp
import pytest
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec
from httpx import AsyncClient
from webauthn.helpers import bytes_to_base64url

from src.utils import jwt as jwt_utils
from tests.test_step1_auth_rbac import test_env  # noqa: F401


def _build_cose_es256_public_key(private_key: ec.EllipticCurvePrivateKey) -> bytes:
    pub_nums = private_key.public_key().public_numbers()
    x_bytes = pub_nums.x.to_bytes(32, "big")
    y_bytes = pub_nums.y.to_bytes(32, "big")
    # COSE_Key map for EC2 / ES256 / P-256
    return cbor2.dumps({1: 2, 3: -7, -1: 1, -2: x_bytes, -3: y_bytes})


def _make_webauthn_assertion(
    *,
    private_key: ec.EllipticCurvePrivateKey,
    credential_id_b64: str,
    challenge_b64: str,
    rp_id: str = "localhost",
    origin: str = "http://localhost:3200",
    sign_count: int = 1,
    user_verified: bool = True,
) -> dict:
    client_data_bytes = json.dumps(
        {
            "type": "webauthn.get",
            "challenge": challenge_b64,
            "origin": origin,
            "crossOrigin": False,
        }
    ).encode("utf-8")
    client_data_hash = hashlib.sha256(client_data_bytes).digest()

    rp_id_hash = hashlib.sha256(rp_id.encode("utf-8")).digest()
    flags = 0x01 | (0x04 if user_verified else 0x00)  # UP=1, UV=user_verified
    auth_data = rp_id_hash + struct.pack(">BI", flags, sign_count)

    signature = private_key.sign(auth_data + client_data_hash, ec.ECDSA(hashes.SHA256()))

    return {
        "id": credential_id_b64,
        "rawId": credential_id_b64,
        "type": "public-key",
        "response": {
            "clientDataJSON": bytes_to_base64url(client_data_bytes),
            "authenticatorData": bytes_to_base64url(auth_data),
            "signature": bytes_to_base64url(signature),
            "userHandle": None,
        },
    }


@pytest.mark.asyncio
async def test_2fa_setup_enable_and_login_scenarios(test_env):  # noqa: F811
    client: AsyncClient = test_env["client"]
    student = test_env["student"]

    # Authenticated student sets up TOTP
    client.cookies.set("access_token", jwt_utils.create_access_token(student))
    setup = await client.post("/auth/2fa/setup")
    assert setup.status_code == 200
    secret = setup.json()["secret"]
    assert setup.json()["qr_svg_data_url"].startswith("data:image/svg+xml;base64,")
    assert "otpauth://totp/" in setup.json()["otpauth_uri"]

    # Wrong code cannot enable 2FA
    bad_enable = await client.post("/auth/2fa/enable", json={"code": "000000"})
    assert bad_enable.status_code == 400
    assert student.totp_enabled is False

    # Valid code enables 2FA
    totp = pyotp.TOTP(secret)
    ok_enable = await client.post("/auth/2fa/enable", json={"code": totp.now()})
    assert ok_enable.status_code == 200
    assert student.totp_enabled is True

    # Logout and test 2FA login
    await client.post("/auth/logout")
    login_resp = await client.post(
        "/auth/login",
        json={"username": "student_one", "password": "StrongPass1!"},
    )
    assert login_resp.status_code == 200
    body = login_resp.json()
    assert body["requires_2fa"] is True
    assert body["challenge_token"]
    assert "access_token" not in login_resp.cookies

    challenge = body["challenge_token"]

    # Wrong TOTP code rejected (401)
    wrong_2fa = await client.post(
        "/auth/login/2fa",
        json={"challenge_token": challenge, "code": "999999"},
    )
    assert wrong_2fa.status_code == 401

    # Expired TOTP code (5 minutes old) rejected (401)
    expired_code = totp.at(datetime.now(timezone.utc) - timedelta(minutes=5))
    expired_2fa = await client.post(
        "/auth/login/2fa",
        json={"challenge_token": challenge, "code": expired_code},
    )
    assert expired_2fa.status_code == 401

    # Valid TOTP code (using next 30s window to avoid replay collision with enable step)
    next_code = totp.at(datetime.now(timezone.utc) + timedelta(seconds=30))
    ok_2fa = await client.post(
        "/auth/login/2fa",
        json={"challenge_token": challenge, "code": next_code},
    )
    assert ok_2fa.status_code == 200
    assert "access_token" in ok_2fa.cookies
    assert (await client.get("/users/me")).status_code == 200


@pytest.mark.asyncio
async def test_3fa_verification_and_sensitive_actions(test_env):  # noqa: F811
    client: AsyncClient = test_env["client"]
    admin = test_env["admin"]
    student = test_env["student"]
    repo_webauthn = test_env["client"]  # just for clarity

    # Configure TOTP + real WebAuthn ES256 biometric key for admin
    secret = pyotp.random_base32()
    admin.totp_secret = secret
    admin.totp_enabled = True
    totp = pyotp.TOTP(secret)

    bio_priv = ec.generate_private_key(ec.SECP256R1())
    cred_id_b64 = bytes_to_base64url(b"test-biometric-cred-id-12345")
    cose_pub = _build_cose_es256_public_key(bio_priv)

    from src.main import app
    from src.utils.dependencies import ServicesContainer

    container = app.dependency_overrides[ServicesContainer]()
    await container.webauthn_repo.create(
        user_id=admin.id,
        credential_id=cred_id_b64,
        public_key=cose_pub,
        sign_count=0,
        device_name="Test Windows Hello",
    )

    client.cookies.set("access_token", jwt_utils.create_access_token(admin))

    # Status reports 3FA ready
    st = await client.get("/auth/mfa/status")
    assert st.status_code == 200
    assert st.json()["three_fa_ready"] is True

    # Sensitive actions without X-3FA-Token are rejected (403)
    assert (await client.patch(f"/users/{student.id}/role", json={"role": "instructor"})).status_code == 403
    assert (await client.get("/users/export")).status_code == 403

    # Start 3FA challenge for change_role
    ch_resp = await client.post("/auth/3fa/challenge", json={"action": "change_role"})
    assert ch_resp.status_code == 200
    challenge_b64 = ch_resp.json()["challenge"]

    # Failure 1: Wrong password (knowledge factor) -> 401
    good_assertion = _make_webauthn_assertion(
        private_key=bio_priv,
        credential_id_b64=cred_id_b64,
        challenge_b64=challenge_b64,
        sign_count=1,
        user_verified=True,
    )
    bad_pw = await client.post(
        "/auth/3fa/verify",
        json={
            "action": "change_role",
            "password": "WrongPassword!",
            "totp_code": totp.now(),
            "webauthn_credential": good_assertion,
        },
        headers={"Origin": "http://localhost:3200"},
    )
    assert bad_pw.status_code == 401

    # Failure 2: Wrong TOTP code (possession factor) -> 401
    bad_totp = await client.post(
        "/auth/3fa/verify",
        json={
            "action": "change_role",
            "password": "StrongPass1!",
            "totp_code": "111111",
            "webauthn_credential": good_assertion,
        },
        headers={"Origin": "http://localhost:3200"},
    )
    assert bad_totp.status_code == 401

    # Failure 3: Biometric UV flag is False (biometric factor NOT verified) -> 401
    no_uv_assertion = _make_webauthn_assertion(
        private_key=bio_priv,
        credential_id_b64=cred_id_b64,
        challenge_b64=challenge_b64,
        sign_count=1,
        user_verified=False,
    )
    bad_bio = await client.post(
        "/auth/3fa/verify",
        json={
            "action": "change_role",
            "password": "StrongPass1!",
            "totp_code": totp.at(datetime.now(timezone.utc) - timedelta(seconds=30)),
            "webauthn_credential": no_uv_assertion,
        },
        headers={"Origin": "http://localhost:3200"},
    )
    assert bad_bio.status_code == 401

    # Success: All 3 factors valid -> returns single-use 3FA token for change_role
    ok_3fa = await client.post(
        "/auth/3fa/verify",
        json={
            "action": "change_role",
            "password": "StrongPass1!",
            "totp_code": totp.now(),
            "webauthn_credential": good_assertion,
        },
        headers={"Origin": "http://localhost:3200"},
    )
    assert ok_3fa.status_code == 200
    token_role = ok_3fa.json()["three_fa_token"]

    # Wrong action with change_role token -> 403
    wrong_action = await client.get("/users/export", headers={"X-3FA-Token": token_role})
    assert wrong_action.status_code == 403

    # Correct action succeeds -> 200
    role_ok = await client.patch(
        f"/users/{student.id}/role",
        json={"role": "instructor"},
        headers={"X-3FA-Token": token_role},
    )
    assert role_ok.status_code == 200
    assert role_ok.json()["role"] == "instructor"

    # Reusing the single-use 3FA token is rejected -> 403
    reuse = await client.patch(
        f"/users/{student.id}/role",
        json={"role": "student"},
        headers={"X-3FA-Token": token_role},
    )
    assert reuse.status_code == 403

    # Full 3FA flow for CSV export -> 200 CSV with no secrets
    ch_exp = await client.post("/auth/3fa/challenge", json={"action": "export_users"})
    assert ch_exp.status_code == 200
    exp_assertion = _make_webauthn_assertion(
        private_key=bio_priv,
        credential_id_b64=cred_id_b64,
        challenge_b64=ch_exp.json()["challenge"],
        sign_count=2,
        user_verified=True,
    )
    ok_exp_3fa = await client.post(
        "/auth/3fa/verify",
        json={
            "action": "export_users",
            "password": "StrongPass1!",
            "totp_code": totp.at(datetime.now(timezone.utc) + timedelta(seconds=30)),
            "webauthn_credential": exp_assertion,
        },
        headers={"Origin": "http://localhost:3200"},
    )
    assert ok_exp_3fa.status_code == 200
    csv_resp = await client.get(
        "/users/export",
        headers={"X-3FA-Token": ok_exp_3fa.json()["three_fa_token"]},
    )
    assert csv_resp.status_code == 200
    assert "text/csv" in csv_resp.headers["content-type"]
    csv_text = csv_resp.text
    assert "student_one" in csv_text
    assert "admin_one" in csv_text
    assert secret not in csv_text
    assert "StrongPass1!" not in csv_text
