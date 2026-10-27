import uuid


async def test_create_course(admin):
    r = await admin.post("/courses", json={"title": "Жесты", "description": "d"})
    assert r.status_code == 201
    data = r.json()
    assert data["title"] == "Жесты"
    assert data["is_published"] is False
    assert {"id", "created_at", "updated_at"} <= data.keys()


async def test_create_validation(admin):
    assert (await admin.post("/courses", json={"title": ""})).status_code == 422
    assert (await admin.post("/courses", json={})).status_code == 422
    assert (await admin.post("/courses", json={"title": "x" * 201})).status_code == 422


async def test_get_by_id_and_404(admin, course):
    r = await admin.get(f"/courses/{course['id']}")
    assert r.status_code == 200 and r.json()["id"] == course["id"]

    r = await admin.get(f"/courses/{uuid.uuid4()}")
    assert r.status_code == 404
    assert "not found" in r.json()["detail"]


async def test_invalid_uuid_is_422(admin):
    assert (await admin.get("/courses/123")).status_code == 422


async def test_list_filter_and_pagination(admin):
    for i in range(3):
        await admin.post("/courses", json={"title": f"pub{i}", "is_published": True})
    await admin.post("/courses", json={"title": "draft"})

    assert len((await admin.get("/courses")).json()) == 4
    published = (await admin.get("/courses", params={"is_published": True})).json()
    assert len(published) == 3 and all(c["is_published"] for c in published)
    drafts = (await admin.get("/courses", params={"is_published": False})).json()
    assert [c["title"] for c in drafts] == ["draft"]

    page = (await admin.get("/courses", params={"limit": 2, "skip": 1})).json()
    assert len(page) == 2

    assert (await admin.get("/courses", params={"limit": 0})).status_code == 422
    assert (await admin.get("/courses", params={"limit": 101})).status_code == 422
    assert (await admin.get("/courses", params={"skip": -1})).status_code == 422


async def test_patch_is_partial(admin, course):
    r = await admin.patch(f"/courses/{course['id']}", json={"description": "new"})
    assert r.status_code == 200
    data = r.json()
    assert data["description"] == "new"
    assert data["title"] == course["title"]  # untouched
    assert data["is_published"] is True      # untouched


async def test_patch_null_in_required_field_is_422(admin, course):
    assert (await admin.patch(f"/courses/{course['id']}", json={"title": None})).status_code == 422
    assert (await admin.patch(f"/courses/{course['id']}", json={"is_published": None})).status_code == 422


async def test_patch_can_clear_nullable_field(admin, course):
    await admin.patch(f"/courses/{course['id']}", json={"description": "x"})
    r = await admin.patch(f"/courses/{course['id']}", json={"description": None})
    assert r.status_code == 200 and r.json()["description"] is None


async def test_patch_404(admin):
    r = await admin.patch(f"/courses/{uuid.uuid4()}", json={"title": "x"})
    assert r.status_code == 404


async def test_delete_course(admin, course):
    assert (await admin.delete(f"/courses/{course['id']}")).status_code == 204
    assert (await admin.get(f"/courses/{course['id']}")).status_code == 404
    assert (await admin.delete(f"/courses/{course['id']}")).status_code == 404
