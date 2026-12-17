"""
Integration tests for Step 3 (academy-service):
- Course category filtering & search (GET /courses?category=...&search=...)
- Course archiving / unarchiving (POST /courses/{id}/archive & /unarchive, StaffOnly RBAC)
- DB-backed lesson progress (POST/DELETE /progress/lessons/{id}, GET /progress, GET /progress/courses/{id})
"""
import uuid


async def test_course_search_and_category_filter(admin, student):
    r1 = await admin.post(
        "/courses",
        json={
            "title": "Казахский дактиль",
            "description": "Алфавит жестов",
            "category": "dactyl",
            "is_published": True,
        },
    )
    r2 = await admin.post(
        "/courses",
        json={
            "title": "Настройка умной перчатки",
            "description": "Калибровка датчиков",
            "category": "glove",
            "is_published": True,
        },
    )
    assert r1.status_code == 201 and r2.status_code == 201
    assert r1.json()["category"] == "dactyl"

    # Filter by category
    by_cat = await student.get("/courses", params={"category": "glove"})
    assert by_cat.status_code == 200
    assert [c["title"] for c in by_cat.json()] == ["Настройка умной перчатки"]

    # Search by keyword in title/description (case-insensitive)
    by_search = await student.get("/courses", params={"search": "алфавит"})
    assert by_search.status_code == 200
    assert [c["title"] for c in by_search.json()] == ["Казахский дактиль"]

    # Invalid category rejected with 422
    assert (await student.get("/courses", params={"category": "unknown_cat"})).status_code == 422


async def test_course_archive_and_unarchive(admin, student, course):
    # Student cannot archive -> 403
    assert (await student.post(f"/courses/{course['id']}/archive")).status_code == 403

    # Admin archives course -> unpublishes and hides from default GET /courses
    arch = await admin.post(f"/courses/{course['id']}/archive")
    assert arch.status_code == 200
    assert arch.json()["is_archived"] is True
    assert arch.json()["is_published"] is False

    default_list = (await student.get("/courses")).json()
    assert all(c["id"] != course["id"] for c in default_list)

    # Studio view with include_archived=true still returns it
    with_archived = (await admin.get("/courses", params={"include_archived": True})).json()
    assert any(c["id"] == course["id"] and c["is_archived"] for c in with_archived)

    # Admin restores from archive
    unarch = await admin.post(f"/courses/{course['id']}/unarchive")
    assert unarch.status_code == 200
    assert unarch.json()["is_archived"] is False


async def test_lesson_progress_persists_and_is_idempotent(client, admin, student, course, module, lesson):
    # Unauthenticated access rejected
    assert (await client.get("/progress")).status_code == 401
    assert (await client.post(f"/progress/lessons/{lesson['id']}")).status_code == 401

    # Add a second lesson so we can verify 50% -> 100% progress
    lesson2 = (
        await admin.post(
            "/lessons",
            json={"title": "Буква Б", "module_id": module["id"], "order_index": 2},
        )
    ).json()

    # Mark lesson 1 completed twice (idempotent)
    m1 = await student.post(f"/progress/lessons/{lesson['id']}")
    m2 = await student.post(f"/progress/lessons/{lesson['id']}")
    assert m1.status_code == 200 and m2.status_code == 200
    assert m1.json()["lesson_id"] == lesson["id"]

    # List progress returns exactly 1 entry with course metadata
    entries = (await student.get("/progress")).json()
    assert len(entries) == 1
    assert entries[0]["lesson_id"] == lesson["id"]
    assert entries[0]["course_id"] == course["id"]

    # Course progress summary shows 1/2 = 50%
    summary = (await student.get(f"/progress/courses/{course['id']}")).json()
    assert summary["total_lessons"] == 2
    assert summary["completed_lessons"] == 1
    assert summary["percent"] == 50

    # Complete second lesson -> 100%
    assert (await student.post(f"/progress/lessons/{lesson2['id']}")).status_code == 200
    summary2 = (await student.get(f"/progress/courses/{course['id']}")).json()
    assert summary2["percent"] == 100

    # Unmark lesson 1 -> 50%
    assert (await student.delete(f"/progress/lessons/{lesson['id']}")).status_code == 204
    summary3 = (await student.get(f"/progress/courses/{course['id']}")).json()
    assert summary3["completed_lessons"] == 1

    # Missing lesson returns 404
    assert (await student.post(f"/progress/lessons/{uuid.uuid4()}")).status_code == 404
