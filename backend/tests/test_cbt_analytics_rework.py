import uuid
from fastapi.testclient import TestClient

from backend.app.core.database import SessionLocal
from backend.app.main import app
from backend.app.models.entities import AttemptQuestionRecord, AttemptSummary, Test, TestAttempt, User

client = TestClient(app)


def _make_user(prefix: str = "analytics"):
    email = f"{prefix}_{uuid.uuid4().hex[:8]}@example.com"
    res = client.post(
        "/api/auth/register",
        json={
            "name": f"User {prefix}",
            "email": email,
            "password": "TestPassword123!",
            "targetExamId": "jee-main",
            "examYear": 2026,
            "targetScore": 250,
        },
    )
    assert res.status_code == 201
    data = res.json()
    return data["user"]["id"], {"Authorization": f"Bearer {data['token']}"}


def test_empty_state_and_non_qualifying_ignored():
    _, headers = _make_user("empty")

    # 1. Fresh user -> explicit empty state
    r0 = client.get("/api/analytics/latest-attempt", headers=headers)
    assert r0.status_code == 200
    assert r0.json() == {"hasQualifyingAttempt": False, "summary": None, "questions": []}

    # 2. Abandoned full-length CBT test -> ignored
    s1 = client.post("/api/tests/test-jee-2024-s1/start", headers=headers, json={"isCbtMode": True})
    assert s1.status_code == 200
    r1 = client.get("/api/analytics/latest-attempt", headers=headers)
    assert r1.json()["hasQualifyingAttempt"] is False

    # 3. Non-CBT full-length submitted test -> ignored
    s2 = client.post("/api/tests/test-jee-2024-s1/start", headers=headers, json={"isCbtMode": False})
    att2 = s2.json()["attemptId"]
    sub2 = client.post(
        f"/api/attempts/{att2}/submit",
        headers=headers,
        json={"submissionType": "MANUAL"},
    )
    assert sub2.status_code == 200
    assert sub2.json()["isQualifying"] is False
    r2 = client.get("/api/analytics/latest-attempt", headers=headers)
    assert r2.json()["hasQualifyingAttempt"] is False

    # 4. Chapter-wise / custom practice CBT test -> ignored
    custom_test_id = f"custom-test-{uuid.uuid4().hex[:6]}"
    s3 = client.post(
        f"/api/tests/{custom_test_id}/start",
        headers=headers,
        json={
            "isCbtMode": True,
            "testSnapshot": {
                "title": "Chapter Practice Drill",
                "examId": "jee-main",
                "testType": "CHAPTER_WISE",
                "durationMinutes": 30,
                "totalMarks": 8,
                "subjectIds": ["sub-phy"],
                "questions": [
                    {
                        "id": "q-chap-1",
                        "examId": "jee-main",
                        "subjectId": "sub-phy",
                        "chapterId": "chap-lom",
                        "questionType": "SINGLE_CORRECT",
                        "difficulty": "EASY",
                        "statement": "Test question",
                        "options": [
                            {"id": "o0", "index": 0, "label": "A", "text": "1"},
                            {"id": "o1", "index": 1, "label": "B", "text": "2"},
                        ],
                        "correctOption": 1,
                        "stepByStepSolution": ["B is right."],
                    }
                ],
            },
        },
    )
    assert s3.status_code == 200
    att3 = s3.json()["attemptId"]
    sub3 = client.post(
        f"/api/attempts/{att3}/submit",
        headers=headers,
        json={"submissionType": "MANUAL"},
    )
    assert sub3.status_code == 200
    assert sub3.json()["isQualifying"] is False
    r3 = client.get("/api/analytics/latest-attempt", headers=headers)
    assert r3.json()["hasQualifyingAttempt"] is False


def test_full_capture_idempotency_immutability_and_latest_selection():
    user_id, headers = _make_user("full")
    full_test_id = f"full-test-{uuid.uuid4().hex[:6]}"
    questions = [
        {
            "id": "fq-1",
            "examId": "jee-main",
            "subjectId": "sub-phy",
            "chapterId": "chap-lom",
            "questionType": "SINGLE_CORRECT",
            "difficulty": "EASY",
            "statement": "Physics Q1 original",
            "options": [
                {"id": "a", "index": 0, "label": "A", "text": "Wrong"},
                {"id": "b", "index": 1, "label": "B", "text": "Right"},
            ],
            "correctOption": 1,
            "stepByStepSolution": ["Option B is correct."],
        },
        {
            "id": "fq-2",
            "examId": "jee-main",
            "subjectId": "sub-chem",
            "chapterId": "chap-coord",
            "questionType": "SINGLE_CORRECT",
            "difficulty": "MEDIUM",
            "statement": "Chemistry Q2 original",
            "options": [
                {"id": "c", "index": 0, "label": "A", "text": "Right"},
                {"id": "d", "index": 1, "label": "B", "text": "Wrong"},
            ],
            "correctOption": 0,
            "stepByStepSolution": ["Option A is correct."],
        },
        {
            "id": "fq-3",
            "examId": "jee-main",
            "subjectId": "sub-math",
            "chapterId": "chap-defint",
            "questionType": "SINGLE_CORRECT",
            "difficulty": "HARD",
            "statement": "Math Q3 original",
            "options": [
                {"id": "e", "index": 0, "label": "A", "text": "A"},
                {"id": "f", "index": 1, "label": "B", "text": "B"},
            ],
            "correctOption": 0,
            "stepByStepSolution": ["Option A is correct."],
        },
    ]

    # 1. Start full-length CBT test
    s = client.post(
        f"/api/tests/{full_test_id}/start",
        headers=headers,
        json={
            "isCbtMode": True,
            "testSnapshot": {
                "title": "Full Length Mock Alpha",
                "examId": "jee-main",
                "testType": "FULL_LENGTH",
                "durationMinutes": 60,
                "totalMarks": 12,
                "subjectIds": ["sub-phy", "sub-chem", "sub-math"],
                "questions": questions,
            },
        },
    )
    assert s.status_code == 200
    att_id = s.json()["attemptId"]

    # 2. Save telemetry for fq-1 (correct, 1 visit, 0 changes) and fq-2 (incorrect, 2 visits, 1 change, hidden time)
    movement = [
        {"subjectId": "sub-phy", "subjectName": "Physics", "color": "#C8E89E", "enteredAtSec": 0, "exitedAtSec": 50, "timeSpentSeconds": 50, "questionsAnsweredCount": 1, "isRevisit": False},
        {"subjectId": "sub-chem", "subjectName": "Chemistry", "color": "#FFD47C", "enteredAtSec": 50, "exitedAtSec": 140, "timeSpentSeconds": 90, "questionsAnsweredCount": 1, "isRevisit": False},
    ]
    put1 = client.put(
        f"/api/attempts/{att_id}/responses/fq-1",
        headers=headers,
        json={
            "state": "ANSWERED",
            "selectedOption": 1,
            "timeSpentSeconds": 50,
            "hiddenTimeSeconds": 12,
            "visitCount": 1,
            "answerChanges": 0,
            "firstAnsweredOffsetSec": 45,
            "lastAnsweredOffsetSec": 45,
            "activeTimeSeconds": 50,
            "attemptHiddenTimeSeconds": 12,
            "subjectMovement": movement,
        },
    )
    assert put1.status_code == 200

    # Stale replay with lower time/visits must NOT regress stored values
    put1_stale = client.put(
        f"/api/attempts/{att_id}/responses/fq-1",
        headers=headers,
        json={
            "state": "ANSWERED",
            "selectedOption": 1,
            "timeSpentSeconds": 10,
            "hiddenTimeSeconds": 2,
            "visitCount": 0,
            "answerChanges": 0,
        },
    )
    assert put1_stale.status_code == 200

    put2 = client.put(
        f"/api/attempts/{att_id}/responses/fq-2",
        headers=headers,
        json={
            "state": "ANSWERED_AND_MARKED",
            "selectedOption": 1,  # wrong (correct is 0)
            "timeSpentSeconds": 90,
            "hiddenTimeSeconds": 25,
            "visitCount": 2,
            "answerChanges": 1,
            "firstAnsweredOffsetSec": 80,
            "lastAnsweredOffsetSec": 130,
            "wasMarkedForReview": True,
            "activeTimeSeconds": 140,
            "attemptHiddenTimeSeconds": 37,
            "subjectMovement": movement,
        },
    )
    assert put2.status_code == 200

    # 3. Protected state recovery check (no answer keys leaked!)
    st = client.get(f"/api/attempts/{att_id}/state", headers=headers)
    assert st.status_code == 200
    st_data = st.json()
    assert st_data["responses"]["fq-1"]["totalTimeSeconds"] == 50.0  # not regressed to 10!
    assert st_data["responses"]["fq-1"]["hiddenTimeSeconds"] == 12.0
    assert st_data["responses"]["fq-2"]["visitCount"] == 2
    assert st_data["responses"]["fq-2"]["answerChanges"] == 1
    assert "correctOption" not in st_data["responses"]["fq-1"]

    # 4. Double submit idempotency
    sub_a = client.post(
        f"/api/attempts/{att_id}/submit",
        headers=headers,
        json={"submissionType": "MANUAL", "activeTimeSeconds": 140, "hiddenTimeSeconds": 37, "subjectMovement": movement},
    )
    sub_b = client.post(
        f"/api/attempts/{att_id}/submit",
        headers=headers,
        json={"submissionType": "TIMER_EXPIRY", "activeTimeSeconds": 999},
    )
    assert sub_a.status_code == 200
    assert sub_b.status_code == 200
    assert sub_a.json()["totalScore"] == 3.0  # +4 - 1 + 0
    assert sub_b.json()["totalScore"] == 3.0
    assert sub_b.json()["submissionType"] == "MANUAL"  # original preserved!

    db = SessionLocal()
    try:
        assert db.query(AttemptSummary).filter(AttemptSummary.attempt_id == att_id).count() == 1
        assert db.query(AttemptQuestionRecord).filter(AttemptQuestionRecord.attempt_id == att_id).count() == 3
        u = db.query(User).filter(User.id == user_id).first()
        assert u.daily_completed_questions == 2  # NOT double-counted as 4!

        # 5. Mutate original Test.questions AFTER submission -> historical snapshot MUST stay unchanged
        t = db.query(Test).filter(Test.id == full_test_id).first()
        mutated = list(t.questions)
        mutated[0] = {**mutated[0], "correctOption": 0, "statement": "EDITED AFTER SUBMIT"}
        t.questions = mutated
        db.commit()
    finally:
        db.close()

    # 6. Verify /api/analytics/latest-attempt reads immutable snapshot + separate summary
    res = client.get("/api/analytics/latest-attempt", headers=headers)
    assert res.status_code == 200
    data = res.json()
    assert data["hasQualifyingAttempt"] is True
    sdata = data["summary"]
    assert sdata["attemptId"] == att_id
    assert sdata["testTitle"] == "Full Length Mock Alpha"
    assert sdata["totalScore"] == 3.0
    assert sdata["maxScore"] == 12.0
    assert sdata["positiveScore"] == 4.0
    assert sdata["negativeMarksLost"] == 1.0
    assert sdata["attemptedCount"] == 2
    assert sdata["correctCount"] == 1
    assert sdata["incorrectCount"] == 1
    assert sdata["unattemptedCount"] == 1
    assert sdata["accuracyPercentage"] == 50.0
    assert sdata["activeTimeSeconds"] == 140.0
    assert sdata["hiddenTimeSeconds"] == 37.0
    assert sdata["totalVisits"] == 3
    assert sdata["totalAnswerChanges"] == 1
    assert sdata["timeQuality"]["hasTimelineData"] is True
    assert sdata["attemptQuality"]["perfect"] == 1
    assert sdata["attemptQuality"]["confused"] == 1
    assert len(sdata["subjectBreakdown"]) == 3
    assert len(sdata["chapterBreakdown"]) == 3
    assert len(sdata["subjectMovement"]) == 2
    assert sdata["difficultyBreakdown"]["EASY"]["accuracy"] == 100.0
    assert sdata["difficultyBreakdown"]["MODERATE"]["accuracy"] == 0.0
    assert sdata["difficultyBreakdown"]["TOUGH"]["accuracy"] is None

    q1 = data["questions"][0]
    assert q1["statement"] == "Physics Q1 original"  # unchanged!
    assert q1["correctAnswer"] == "Option B"  # unchanged!
    assert q1["scoreAwarded"] == 4.0
    assert q1["hiddenTimeSeconds"] == 12.0
    assert q1["timeTakenSeconds"] == 50.0

    # 7. A newer NON-qualifying attempt must NOT replace the latest qualifying attempt
    nonq = client.post("/api/tests/test-jee-2024-s2/start", headers=headers, json={"isCbtMode": False})
    nonq_id = nonq.json()["attemptId"]
    client.post(f"/api/attempts/{nonq_id}/submit", headers=headers, json={"submissionType": "MANUAL"})
    res_after = client.get("/api/analytics/latest-attempt", headers=headers)
    assert res_after.json()["summary"]["attemptId"] == att_id

    # 8. A newer QUALIFYING attempt (timer expiry) SHOULD replace it
    s_new = client.post("/api/tests/test-jee-2024-s2/start", headers=headers, json={"isCbtMode": True})
    new_id = s_new.json()["attemptId"]
    sub_new = client.post(
        f"/api/attempts/{new_id}/submit",
        headers=headers,
        json={"submissionType": "TIMER_EXPIRY"},
    )
    assert sub_new.status_code == 200
    assert sub_new.json()["isQualifying"] is True
    res_latest = client.get("/api/analytics/latest-attempt", headers=headers)
    assert res_latest.json()["summary"]["attemptId"] == new_id
    assert res_latest.json()["summary"]["submissionType"] == "TIMER_EXPIRY"

    # 9. Violation auto-submit (3 proctoring warnings) is accepted and qualifying
    s_vio = client.post("/api/tests/test-jee-2024-s1/start", headers=headers, json={"isCbtMode": True})
    vio_id = s_vio.json()["attemptId"]
    sub_vio = client.post(
        f"/api/attempts/{vio_id}/submit",
        headers=headers,
        json={"submissionType": "VIOLATION_AUTO_SUBMIT"},
    )
    assert sub_vio.status_code == 200
    assert sub_vio.json()["isQualifying"] is True
    assert sub_vio.json()["submissionType"] == "VIOLATION_AUTO_SUBMIT"
    res_vio = client.get("/api/analytics/latest-attempt", headers=headers)
    assert res_vio.json()["summary"]["attemptId"] == vio_id
    assert res_vio.json()["summary"]["submissionType"] == "VIOLATION_AUTO_SUBMIT"
