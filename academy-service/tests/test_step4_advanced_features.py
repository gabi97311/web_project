"""
Integration tests for Step 4 (3 Advanced features — normal + failure scenarios):
1. Multi-stage application: role-dependent transitions, disallowed transition leaves status unchanged.
2. Concurrent booking: simultaneous asyncio.gather requests for a 1-seat slot -> strictly one 201 and one 409.
3. Bulk CSV import: mixed valid/invalid rows -> valid saved, row numbers & error reasons returned; bad files -> 422.
"""
import asyncio
from datetime import datetime, timedelta, timezone

from tests.helpers import make_token


async def test_multistage_application_normal_and_failure_scenarios(admin, student, client_with_token):
    # Student submits application -> starts in 'submitted'
    created = await student.post(
        "/applications",
        json={
            "applicant_name": "Aruzhan Sadyk",
            "application_type": "glove_training",
            "motivation": "Хочу пройти практику с умной перчаткой Qolqanat.",
        },
    )
    assert created.status_code == 201
    app_id = created.json()["id"]
    assert created.json()["status"] == "submitted"

    # FAILURE 1: Student attempts to self-approve -> 403, status stays 'submitted'
    self_approve = await student.post(
        f"/applications/{app_id}/transition",
        json={"status": "approved"},
    )
    assert self_approve.status_code == 403
    assert (await student.get(f"/applications/{app_id}")).json()["status"] == "submitted"

    # FAILURE 2: Admin attempts to skip 'under_review' (submitted -> approved) -> 409, status stays 'submitted'
    skip_stage = await admin.post(
        f"/applications/{app_id}/transition",
        json={"status": "approved"},
    )
    assert skip_stage.status_code == 409
    assert (await admin.get(f"/applications/{app_id}")).json()["status"] == "submitted"

    # NORMAL: Admin moves submitted -> under_review -> approved
    review = await admin.post(
        f"/applications/{app_id}/transition",
        json={"status": "under_review", "comment": "Проверяем профиль"},
    )
    assert review.status_code == 200
    assert review.json()["status"] == "under_review"

    approve = await admin.post(
        f"/applications/{app_id}/transition",
        json={"status": "approved", "comment": "Заявка одобрена"},
    )
    assert approve.status_code == 200
    assert approve.json()["status"] == "approved"

    # FAILURE 3: Terminal state cannot transition (approved -> rejected -> 409; withdraw -> 409)
    assert (
        await admin.post(f"/applications/{app_id}/transition", json={"status": "rejected"})
    ).status_code == 409
    assert (await student.post(f"/applications/{app_id}/withdraw")).status_code == 409
    assert (await admin.get(f"/applications/{app_id}")).json()["status"] == "approved"

    # Withdraw flow + cross-student protection
    app2 = (
        await student.post(
            "/applications",
            json={
                "applicant_name": "Aruzhan Sadyk",
                "application_type": "certification",
                "motivation": "Подаю заявку на прохождение итоговой сертификации.",
            },
        )
    ).json()

    other_student = await client_with_token(make_token("student"))
    assert (await other_student.post(f"/applications/{app2['id']}/withdraw")).status_code == 403
    assert (await student.post(f"/applications/{app2['id']}/withdraw")).status_code == 200
    assert (await student.get(f"/applications/{app2['id']}")).json()["status"] == "withdrawn"


async def test_concurrent_booking_allows_only_one_winner(admin, client_with_token):
    starts = datetime.now(timezone.utc) + timedelta(days=1)
    ends = starts + timedelta(hours=1)

    slot_resp = await admin.post(
        "/slots",
        json={
            "title": "Индивидуальная практика с перчаткой",
            "instructor_name": "Айгерим Н.",
            "location": "Лаборатория Qolqanat",
            "starts_at": starts.isoformat(),
            "ends_at": ends.isoformat(),
            "capacity": 1,
        },
    )
    assert slot_resp.status_code == 201
    slot_id = slot_resp.json()["id"]

    # Two distinct students race simultaneously for the single available seat
    user1 = await client_with_token(make_token("student"))
    user2 = await client_with_token(make_token("student"))

    r1, r2 = await asyncio.gather(
        user1.post(f"/slots/{slot_id}/book", json={"participant_name": "Student One"}),
        user2.post(f"/slots/{slot_id}/book", json={"participant_name": "Student Two"}),
    )

    codes = sorted([r1.status_code, r2.status_code])
    assert codes == [201, 409], f"Expected [201, 409], got {codes}: {r1.text} | {r2.text}"

    # Verify seat count is now 0/1
    slots_after = (await admin.get("/slots")).json()
    slot_state = next(s for s in slots_after if s["id"] == slot_id)
    assert slot_state["booked_count"] == 1
    assert slot_state["available_seats"] == 0

    # Winner cancels -> loser can now successfully book
    winner = user1 if r1.status_code == 201 else user2
    loser = user2 if r1.status_code == 201 else user1

    assert (await winner.delete(f"/slots/{slot_id}/book")).status_code == 204
    retry_book = await loser.post(f"/slots/{slot_id}/book", json={"participant_name": "Retry Winner"})
    assert retry_book.status_code == 201


async def test_bulk_csv_lesson_import_partial_and_invalid_files(admin, student, module):
    mixed_csv = (
        "title,content,target_gesture,is_interactive,video_url,order_index\n"
        "Буква А,Описание буквы А,А,true,https://example.com/a.mp4,1\n"
        ",Нет названия урока,Б,true,,2\n"
        "Буква В,Описание буквы В,В,false,,3\n"
        "Битая строка,Текст,Г,maybe,ftp://invalid-scheme,notanint\n"
    ).encode("utf-8")

    # Student cannot import -> 403
    student_try = await student.post(
        "/lessons/import",
        data={"module_id": module["id"]},
        files={"file": ("lessons.csv", mixed_csv, "text/csv")},
    )
    assert student_try.status_code == 403

    # Admin imports mixed CSV -> 2 valid saved, 2 invalid reported with exact row numbers
    res = await admin.post(
        "/lessons/import",
        data={"module_id": module["id"]},
        files={"file": ("lessons.csv", mixed_csv, "text/csv")},
    )
    assert res.status_code == 200, res.text
    report = res.json()
    assert report["total_rows"] == 4
    assert report["imported_count"] == 2
    assert report["failed_count"] == 2
    assert [l["title"] for l in report["imported_lessons"]] == ["Буква А", "Буква В"]

    err_rows = {e["row_number"]: e["errors"] for e in report["row_errors"]}
    assert set(err_rows.keys()) == {3, 5}
    assert any("title" in msg for msg in err_rows[3])
    assert len(err_rows[5]) >= 2  # bad is_interactive, bad video_url, bad order_index

    # Confirm valid lessons persisted in PostgreSQL
    saved_lessons = (await admin.get("/lessons", params={"module_id": module["id"]})).json()
    assert [l["title"] for l in saved_lessons] == ["Буква А", "Буква В"]

    # Non-CSV file rejected with 422
    bad_ext = await admin.post(
        "/lessons/import",
        data={"module_id": module["id"]},
        files={"file": ("notes.txt", b"hello", "text/plain")},
    )
    assert bad_ext.status_code == 422

    # CSV missing required 'title' header rejected with 422
    no_title_col = await admin.post(
        "/lessons/import",
        data={"module_id": module["id"]},
        files={"file": ("bad.csv", b"name,content\nFoo,Bar\n", "text/csv")},
    )
    assert no_title_col.status_code == 422
