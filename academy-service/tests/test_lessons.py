import uuid


async def test_create_lesson_defaults(admin, module):
    r = await admin.post("/lessons", json={"title": "Урок", "module_id": module["id"]})
    assert r.status_code == 201
    data = r.json()
    assert data["order_index"] == 0
    assert data["is_interactive"] is False
    assert data["content"] is None and data["video_url"] is None and data["target_gesture"] is None


async def test_create_lesson_full(lesson):
    assert lesson["title"] == "Буква А"
    assert lesson["target_gesture"] == "A"
    assert lesson["is_interactive"] is True


async def test_auto_order_and_explicit_order(admin, module):
    a = (await admin.post("/lessons", json={"title": "A", "module_id": module["id"]})).json()
    b = (await admin.post("/lessons", json={"title": "B", "module_id": module["id"]})).json()
    c = (await admin.post("/lessons", json={"title": "C", "module_id": module["id"], "order_index": 9})).json()
    assert (a["order_index"], b["order_index"], c["order_index"]) == (0, 1, 9)


async def test_create_lesson_unknown_module_404(admin):
    r = await admin.post("/lessons", json={"title": "x", "module_id": str(uuid.uuid4())})
    assert r.status_code == 404
    assert "Module" in r.json()["detail"]


async def test_create_lesson_validation(admin, module):
    assert (await admin.post("/lessons", json={"title": "", "module_id": module["id"]})).status_code == 422
    assert (await admin.post("/lessons", json={"title": "x"})).status_code == 422
    r = await admin.post("/lessons", json={"title": "x", "module_id": module["id"], "target_gesture": "g" * 101})
    assert r.status_code == 422


async def test_list_filter_and_ordering(admin, module):
    for title, idx in (("C", 2), ("A", 0), ("B", 1)):
        await admin.post("/lessons", json={"title": title, "module_id": module["id"], "order_index": idx})
    items = (await admin.get("/lessons", params={"module_id": module["id"]})).json()
    assert [l["title"] for l in items] == ["A", "B", "C"]
    assert (await admin.get("/lessons", params={"module_id": str(uuid.uuid4())})).json() == []


async def test_get_detail_and_404(admin, lesson):
    r = await admin.get(f"/lessons/{lesson['id']}")
    assert r.status_code == 200 and r.json()["media"] == []
    assert (await admin.get(f"/lessons/{uuid.uuid4()}")).status_code == 404


async def test_patch_lesson(admin, lesson):
    r = await admin.patch(f"/lessons/{lesson['id']}", json={"title": "Новый", "order_index": 4})
    assert r.status_code == 200
    data = r.json()
    assert data["title"] == "Новый" and data["order_index"] == 4
    assert data["target_gesture"] == "A"  # untouched


async def test_patch_can_clear_nullable_but_not_required(admin, lesson):
    r = await admin.patch(f"/lessons/{lesson['id']}", json={"target_gesture": None})
    assert r.status_code == 200 and r.json()["target_gesture"] is None

    for field in ("title", "is_interactive", "order_index"):
        r = await admin.patch(f"/lessons/{lesson['id']}", json={field: None})
        assert r.status_code == 422, field


async def test_patch_404(admin):
    assert (await admin.patch(f"/lessons/{uuid.uuid4()}", json={"title": "x"})).status_code == 404


async def test_delete_lesson(admin, lesson):
    assert (await admin.delete(f"/lessons/{lesson['id']}")).status_code == 204
    assert (await admin.get(f"/lessons/{lesson['id']}")).status_code == 404
    assert (await admin.delete(f"/lessons/{lesson['id']}")).status_code == 404


# ------------------------------------------------------------------ media

async def test_add_media_default_type(admin, lesson):
    r = await admin.post(f"/lessons/{lesson['id']}/media", json={"media_url": "https://x/a.png"})
    assert r.status_code == 201
    data = r.json()
    assert data["media_type"] == "image"
    assert data["lesson_id"] == lesson["id"]


async def test_media_appears_in_lesson_detail(admin, lesson):
    await admin.post(f"/lessons/{lesson['id']}/media", json={"media_url": "https://x/a.png"})
    await admin.post(
        f"/lessons/{lesson['id']}/media", json={"media_url": "https://x/b.mp4", "media_type": "video"}
    )
    media = (await admin.get(f"/lessons/{lesson['id']}")).json()["media"]
    assert {m["media_type"] for m in media} == {"image", "video"}


async def test_add_media_validation_and_404(admin, lesson):
    assert (await admin.post(f"/lessons/{lesson['id']}/media", json={})).status_code == 422
    r = await admin.post(f"/lessons/{uuid.uuid4()}/media", json={"media_url": "https://x/a.png"})
    assert r.status_code == 404


async def test_delete_media(admin, lesson):
    media = (await admin.post(f"/lessons/{lesson['id']}/media", json={"media_url": "https://x/a.png"})).json()
    assert (await admin.delete(f"/lessons/{lesson['id']}/media/{media['id']}")).status_code == 204
    assert (await admin.get(f"/lessons/{lesson['id']}")).json()["media"] == []


async def test_delete_media_404_cases(admin, module, lesson):
    media = (await admin.post(f"/lessons/{lesson['id']}/media", json={"media_url": "https://x/a.png"})).json()
    other = (await admin.post("/lessons", json={"title": "Другой", "module_id": module["id"]})).json()

    assert (await admin.delete(f"/lessons/{lesson['id']}/media/{uuid.uuid4()}")).status_code == 404
    # media exists, but belongs to another lesson
    assert (await admin.delete(f"/lessons/{other['id']}/media/{media['id']}")).status_code == 404


async def test_deleting_lesson_removes_media(admin, lesson, db_engine):
    from sqlalchemy import text

    await admin.post(f"/lessons/{lesson['id']}/media", json={"media_url": "https://x/a.png"})
    await admin.delete(f"/lessons/{lesson['id']}")
    async with db_engine.connect() as conn:
        count = (await conn.execute(text("SELECT count(*) FROM lesson_media"))).scalar_one()
    assert count == 0


# ------------------------------------------------------------ permissions

async def test_student_can_read_but_not_write(student, lesson):
    assert (await student.get(f"/lessons/{lesson['id']}")).status_code == 200
    assert (await student.patch(f"/lessons/{lesson['id']}", json={"title": "x"})).status_code == 403
    assert (await student.delete(f"/lessons/{lesson['id']}")).status_code == 403
    r = await student.post(f"/lessons/{lesson['id']}/media", json={"media_url": "https://x/a.png"})
    assert r.status_code == 403
