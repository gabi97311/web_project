"""
Integration tests for Step 5 (2 Creative features):
1. Interactive Analytics: filterable by time period (days), category, and scope (me vs platform).
2. Activity History & Undo: records who changed what & when, supports reverting updates/archives,
   rejects double-undo (409) and unauthorized access (403).
"""


async def test_interactive_analytics_filters_by_time_category_and_scope(admin, student):
    # Create two courses in different categories
    c_dactyl = (
        await admin.post(
            "/courses",
            json={"title": "Дактиль А-Я", "category": "dactyl", "is_published": True},
        )
    ).json()
    m_dactyl = (
        await admin.post("/modules", json={"title": "Модуль 1", "course_id": c_dactyl["id"]})
    ).json()
    l1 = (
        await admin.post("/lessons", json={"title": "Буква А", "module_id": m_dactyl["id"]})
    ).json()
    l2 = (
        await admin.post("/lessons", json={"title": "Буква Б", "module_id": m_dactyl["id"]})
    ).json()

    c_glove = (
        await admin.post(
            "/courses",
            json={"title": "Калибровка перчатки", "category": "glove", "is_published": True},
        )
    ).json()
    m_glove = (
        await admin.post("/modules", json={"title": "Сенсоры", "course_id": c_glove["id"]})
    ).json()
    l3 = (
        await admin.post("/lessons", json={"title": "Датчики изгиба", "module_id": m_glove["id"]})
    ).json()

    # Student completes 1/2 dactyl lessons and 1/1 glove lesson
    assert (await student.post(f"/progress/lessons/{l1['id']}")).status_code == 200
    assert (await student.post(f"/progress/lessons/{l3['id']}")).status_code == 200
    assert l2["id"]  # remains uncompleted

    # Unfiltered 7-day student analytics
    s7 = await student.get("/analytics/summary", params={"days": 7})
    assert s7.status_code == 200
    data7 = s7.json()
    assert data7["scope"] == "me"
    assert len(data7["daily_activity"]) == 7
    assert data7["lessons_completed_in_period"] == 2
    assert data7["active_days"] == 1
    assert data7["current_streak_days"] >= 1
    assert data7["courses_started"] == 2
    assert data7["courses_completed"] == 1

    # Filtered by category='dactyl' (30 days)
    sd = await student.get("/analytics/summary", params={"days": 30, "category": "dactyl"})
    assert sd.status_code == 200
    datad = sd.json()
    assert datad["category"] == "dactyl"
    assert len(datad["daily_activity"]) == 30
    assert datad["lessons_completed_in_period"] == 1
    assert len(datad["by_category"]) == 1
    assert datad["by_category"][0]["percent"] == 50

    # Student requesting scope=platform is coerced to 'me'
    forced_me = (await student.get("/analytics/summary", params={"scope": "platform"})).json()
    assert forced_me["scope"] == "me"

    # Admin can view platform-wide analytics
    plat = (await admin.get("/analytics/summary", params={"scope": "platform"})).json()
    assert plat["scope"] == "platform"
    assert plat["total_lessons_completed"] == 2


async def test_activity_history_and_undo(admin, student):
    # Create -> Update -> Archive a course
    created = (
        await admin.post(
            "/courses",
            json={"title": "Исходное название", "category": "basics", "is_published": True},
        )
    ).json()
    cid = created["id"]

    updated = await admin.patch(f"/courses/{cid}", json={"title": "Ошибочное название"})
    assert updated.status_code == 200
    assert updated.json()["title"] == "Ошибочное название"

    archived = await admin.post(f"/courses/{cid}/archive")
    assert archived.status_code == 200
    assert archived.json()["is_archived"] is True

    # Student cannot read activity history or undo -> 403
    assert (await student.get("/activity")).status_code == 403

    # Admin sees create, update, archive entries
    logs = (await admin.get("/activity", params={"entity_type": "course"})).json()
    actions = [entry["action"] for entry in logs]
    assert "archive" in actions and "update" in actions and "create" in actions

    archive_log = next(e for e in logs if e["action"] == "archive" and e["entity_id"] == cid)
    update_log = next(e for e in logs if e["action"] == "update" and e["entity_id"] == cid)
    assert archive_log["can_undo"] is True
    assert update_log["before_data"]["title"] == "Исходное название"

    # Student cannot undo -> 403
    assert (await student.post(f"/activity/{archive_log['id']}/undo")).status_code == 403

    # Admin undoes archive -> course is unarchived & republished again
    undo_arch = await admin.post(f"/activity/{archive_log['id']}/undo")
    assert undo_arch.status_code == 200
    c_after_arch_undo = (await admin.get(f"/courses/{cid}")).json()
    assert c_after_arch_undo["is_archived"] is False
    assert c_after_arch_undo["is_published"] is True

    # Double-undo of the same log entry is rejected with 409 Conflict
    assert (await admin.post(f"/activity/{archive_log['id']}/undo")).status_code == 409

    # Admin undoes title update -> title reverts to 'Исходное название'
    undo_upd = await admin.post(f"/activity/{update_log['id']}/undo")
    assert undo_upd.status_code == 200
    c_after_upd_undo = (await admin.get(f"/courses/{cid}")).json()
    assert c_after_upd_undo["title"] == "Исходное название"
