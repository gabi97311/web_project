import uuid


async def test_create_module_auto_order(admin, course):
    m1 = (await admin.post("/modules", json={"title": "M1", "course_id": course["id"]})).json()
    m2 = (await admin.post("/modules", json={"title": "M2", "course_id": course["id"]})).json()
    assert (m1["order_index"], m2["order_index"]) == (0, 1)
    assert m1["course_id"] == course["id"]


async def test_create_module_explicit_order(admin, course):
    r = await admin.post("/modules", json={"title": "M", "course_id": course["id"], "order_index": 7})
    assert r.status_code == 201 and r.json()["order_index"] == 7


async def test_create_module_unknown_course_404(admin):
    r = await admin.post("/modules", json={"title": "M", "course_id": str(uuid.uuid4())})
    assert r.status_code == 404
    assert "Course" in r.json()["detail"]


async def test_create_module_validation(admin, course):
    assert (await admin.post("/modules", json={"title": "", "course_id": course["id"]})).status_code == 422
    assert (await admin.post("/modules", json={"title": "M"})).status_code == 422
    r = await admin.post("/modules", json={"title": "M", "course_id": course["id"], "order_index": -1})
    assert r.status_code == 422


async def test_order_index_is_per_course(admin, course):
    other = (await admin.post("/courses", json={"title": "Другой"})).json()
    await admin.post("/modules", json={"title": "A", "course_id": course["id"]})
    r = await admin.post("/modules", json={"title": "B", "course_id": other["id"]})
    assert r.json()["order_index"] == 0


async def test_list_filter_and_ordering(admin, course):
    for idx in (5, 0, 2):
        await admin.post("/modules", json={"title": f"M{idx}", "course_id": course["id"], "order_index": idx})
    other = (await admin.post("/courses", json={"title": "Другой"})).json()
    await admin.post("/modules", json={"title": "foreign", "course_id": other["id"]})

    items = (await admin.get("/modules", params={"course_id": course["id"]})).json()
    assert [m["order_index"] for m in items] == [0, 2, 5]
    assert len((await admin.get("/modules")).json()) == 4


async def test_get_detail_contains_lessons_in_order(admin, module):
    for title, idx in (("Б", 1), ("А", 0)):
        await admin.post("/lessons", json={"title": title, "module_id": module["id"], "order_index": idx})

    r = await admin.get(f"/modules/{module['id']}")
    assert r.status_code == 200
    assert [l["title"] for l in r.json()["lessons"]] == ["А", "Б"]


async def test_get_detail_empty_lessons(admin, module):
    assert (await admin.get(f"/modules/{module['id']}")).json()["lessons"] == []


async def test_get_404(admin):
    assert (await admin.get(f"/modules/{uuid.uuid4()}")).status_code == 404


async def test_patch_module(admin, module):
    r = await admin.patch(f"/modules/{module['id']}", json={"title": "Новое", "order_index": 3})
    assert r.status_code == 200
    assert r.json()["title"] == "Новое" and r.json()["order_index"] == 3

    r = await admin.patch(f"/modules/{module['id']}", json={"title": "Только заголовок"})
    assert r.json()["order_index"] == 3  # untouched


async def test_patch_validation(admin, module):
    assert (await admin.patch(f"/modules/{module['id']}", json={"order_index": -1})).status_code == 422
    assert (await admin.patch(f"/modules/{module['id']}", json={"title": None})).status_code == 422
    assert (await admin.patch(f"/modules/{uuid.uuid4()}", json={"title": "x"})).status_code == 404


async def test_delete_module_cascades_to_lessons(admin, module, lesson):
    assert (await admin.delete(f"/modules/{module['id']}")).status_code == 204
    assert (await admin.get(f"/modules/{module['id']}")).status_code == 404
    assert (await admin.get(f"/lessons/{lesson['id']}")).status_code == 404


async def test_delete_course_cascades_to_modules(admin, course, module, lesson):
    assert (await admin.delete(f"/courses/{course['id']}")).status_code == 204
    assert (await admin.get(f"/modules/{module['id']}")).status_code == 404
    assert (await admin.get(f"/lessons/{lesson['id']}")).status_code == 404
