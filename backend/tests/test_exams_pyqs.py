from fastapi.testclient import TestClient
from backend.app.main import app

client = TestClient(app)

def test_list_exams():
    res = client.get("/api/exams")
    assert res.status_code == 200
    exams = res.json()
    assert len(exams) >= 5
    exam_ids = [e["id"] for e in exams]
    assert "jee-main" in exam_ids
    assert "jee-adv" in exam_ids
    assert "comedk" in exam_ids

def test_get_exam_config():
    res = client.get("/api/exams/jee-main/config")
    assert res.status_code == 200
    config = res.json()
    assert config["durationMinutes"] == 180
    assert config["totalMarks"] == 300
    assert len(config["subjects"]) >= 3

def test_get_pyqs():
    res = client.get("/api/pyqs?examId=jee-main")
    assert res.status_code == 200
    questions = res.json()
    assert len(questions) >= 1
    q = questions[0]
    assert "statement" in q
    assert "stepByStepSolution" in q
    assert q["provenance"] == "ORIGINAL_PYQ"
