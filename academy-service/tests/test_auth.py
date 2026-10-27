import uuid

from cryptography.hazmat.primitives.asymmetric import ec

from tests.helpers import make_token

BODY = {"title": "Новый курс"}


async def test_no_cookie_is_401(client):
    r = await client.post("/courses", json=BODY)
    assert r.status_code == 401


async def test_helper_client_with_valid_token_works(client_with_token):
    # control test: proves the negative tests below fail because of the token, not the setup
    cl = await client_with_token(make_token("admin"))
    assert (await cl.post("/courses", json=BODY)).status_code == 201


async def test_student_is_forbidden(student):
    r = await student.post("/courses", json=BODY)
    assert r.status_code == 403


async def test_instructor_and_admin_allowed(instructor, admin):
    assert (await instructor.post("/courses", json=BODY)).status_code == 201
    assert (await admin.post("/courses", json=BODY)).status_code == 201


async def test_refresh_token_rejected(client_with_token):
    cl = await client_with_token(make_token("admin", token_type="refresh"))
    assert (await cl.post("/courses", json=BODY)).status_code == 401


async def test_expired_token_rejected(client_with_token):
    cl = await client_with_token(make_token("admin", expires_in=-10))
    assert (await cl.post("/courses", json=BODY)).status_code == 401


async def test_garbage_token_rejected(client_with_token):
    cl = await client_with_token("not-a-jwt")
    assert (await cl.post("/courses", json=BODY)).status_code == 401


async def test_foreign_signature_rejected(client_with_token):
    other_key = ec.generate_private_key(ec.SECP256R1())
    cl = await client_with_token(make_token("admin", key=other_key))
    assert (await cl.post("/courses", json=BODY)).status_code == 401


async def test_invalid_sub_rejected(client_with_token):
    cl = await client_with_token(make_token("admin", sub="not-a-uuid"))
    assert (await cl.post("/courses", json=BODY)).status_code == 401


async def test_token_without_role_is_403(client_with_token):
    cl = await client_with_token(make_token(None))
    assert (await cl.post("/courses", json=BODY)).status_code == 403


async def test_str_of_enum_instead_of_value_is_403(client_with_token):
    # what you get with str(user.role) instead of user.role.value
    cl = await client_with_token(make_token("UserRole.ADMIN"))
    assert (await cl.post("/courses", json=BODY)).status_code == 403


async def test_reads_are_public(client, course, module, lesson):
    assert (await client.get("/courses")).status_code == 200
    assert (await client.get(f"/courses/{course['id']}")).status_code == 200
    assert (await client.get(f"/modules/{module['id']}")).status_code == 200
    assert (await client.get(f"/lessons/{lesson['id']}")).status_code == 200


async def test_all_write_endpoints_are_protected(client, course, module, lesson):
    fake = uuid.uuid4()
    calls = [
        client.post("/courses", json=BODY),
        client.patch(f"/courses/{course['id']}", json={"title": "x"}),
        client.delete(f"/courses/{course['id']}"),
        client.post("/modules", json={"title": "x", "course_id": course["id"]}),
        client.patch(f"/modules/{module['id']}", json={"title": "x"}),
        client.delete(f"/modules/{module['id']}"),
        client.post("/lessons", json={"title": "x", "module_id": module["id"]}),
        client.patch(f"/lessons/{lesson['id']}", json={"title": "x"}),
        client.delete(f"/lessons/{lesson['id']}"),
        client.post(f"/lessons/{lesson['id']}/media", json={"media_url": "https://x/a.png"}),
        client.delete(f"/lessons/{lesson['id']}/media/{fake}"),
    ]
    for call in calls:
        assert (await call).status_code == 401
