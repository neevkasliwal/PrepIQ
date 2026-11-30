from fastapi.testclient import TestClient
from backend.app.main import app

client = TestClient(app)

def test_full_cbt_flow():
    # 1. Retrieve tests
    tests_res = client.get("/api/tests")
    assert tests_res.status_code == 200
    tests = tests_res.json()
    assert len(tests) >= 1
    test_id = tests[0]["id"]

    # 2. Start attempt
    start_res = client.post(f"/api/tests/{test_id}/start")
    assert start_res.status_code == 200
    att_data = start_res.json()
    attempt_id = att_data["attemptId"]
    assert attempt_id.startswith("att-")

    # 3. Retrieve protected questions (answers MUST BE STRIPPED)
    q_res = client.get(f"/api/attempts/{attempt_id}/questions")
    assert q_res.status_code == 200
    questions = q_res.json()
    assert len(questions) > 0
    first_q = questions[0]
    
    # Verify answers are hidden during exam
    assert "correctOption" not in first_q or first_q.get("correctOption") is None
    assert "stepByStepSolution" not in first_q
    if first_q.get("options"):
        for opt in first_q["options"]:
            assert opt.get("isCorrect") is None

    # 4. Save response
    save_res = client.put(
        f"/api/attempts/{attempt_id}/responses/{first_q['id']}",
        json={
            "state": "ANSWERED",
            "selectedOption": 1,
            "timeSpentSeconds": 45
        }
    )
    assert save_res.status_code == 200

    # 5. Submit attempt
    submit_res = client.post(
        f"/api/attempts/{attempt_id}/submit",
        json={"force": True}
    )
    assert submit_res.status_code == 200
    result = submit_res.json()
    assert "totalScore" in result
    assert "accuracyPercentage" in result
    assert "subjectWiseScore" in result
    assert result["attemptedCount"] >= 1

    # 6. Retrieve review
    review_res = client.get(f"/api/attempts/{attempt_id}/review")
    assert review_res.status_code == 200
    review_data = review_res.json()
    assert "questions" in review_data
    assert "attempt" in review_data
