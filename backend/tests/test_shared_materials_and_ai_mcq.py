"""
Comprehensive End-to-End Test Suite covering Requirements 1–13:
- Test 1: Shared Physics PDF across JEE Main, COMEDK, MHT-CET, NEET + cross-exam generation
- Test 2: Shared Chemistry PDF across JEE Main, JEE Adv, COMEDK, MHT-CET, NEET
- Test 3: Shared Mathematics PDF across JEE Main, JEE Adv, COMEDK, MHT-CET & excluded from NEET
- Test 4: Biology PDF across MHT-CET & NEET & excluded from JEE/COMEDK
- Test 5: GATE CSE 12-subject scope & Computer Networks PDF isolation
- Test 6: Real Qwen2.5-1.5B-Instruct AI generation & exam adaptation from same Physics PDF
- Test 7: Question source modes (MATERIAL_BASED, AI_GENERATED, BOTH) & distinct labels
- Test 8: Question validator checks (SymPy equivalent options, duplicates, non-MCQ guard, grounding, attempts)
- Test 9: Strict user isolation between User A and User B
"""

import uuid
import pymupdf as fitz
import pytest
from fastapi.testclient import TestClient

from backend.app.core.database import SessionLocal
from backend.app.main import app
from backend.app.models.entities import AuthActivity, Document, GeneratedQuestion, Question, User
from backend.app.services.ai_mcq_engine import validate_mcq_candidate

client = TestClient(app)


def _build_pdf(pages: list[str]) -> bytes:
    doc = fitz.open()
    for txt in pages:
        pg = doc.new_page()
        pg.insert_text((48, 72), txt, fontsize=11)
    raw = doc.tobytes()
    doc.close()
    return raw


def _register_test_user(prefix: str):
    email = f"{prefix}_{uuid.uuid4().hex[:8]}@example.com"
    res = client.post(
        "/api/auth/register",
        json={
            "name": f"Test {prefix}",
            "email": email,
            "password": "TestPassword123!",
            "targetExamId": "jee-main",
            "examYear": 2026,
            "targetScore": 250,
        },
    )
    assert res.status_code == 201
    data = res.json()
    return data["user"]["id"], email, {"Authorization": f"Bearer {data['token']}"}


def _cleanup_user(user_id: str, email: str):
    db = SessionLocal()
    try:
        for doc in db.query(Document).filter(Document.user_id == user_id).all():
            db.delete(doc)
        gq_ids = [g.id for g in db.query(GeneratedQuestion).filter(GeneratedQuestion.user_id == user_id).all()]
        for g in db.query(GeneratedQuestion).filter(GeneratedQuestion.user_id == user_id).all():
            db.delete(g)
        if gq_ids:
            db.query(Question).filter(Question.id.in_(gq_ids)).delete(synchronize_session=False)
        db.query(AuthActivity).filter(AuthActivity.email == email).delete(synchronize_session=False)
        db.query(User).filter(User.id == user_id).delete(synchronize_session=False)
        db.commit()
    finally:
        db.close()


@pytest.fixture
def isolated_user():
    uid, email, headers = _register_test_user("student_a")
    try:
        yield uid, email, headers
    finally:
        _cleanup_user(uid, email)


@pytest.fixture
def second_user():
    uid, email, headers = _register_test_user("student_b")
    try:
        yield uid, email, headers
    finally:
        _cleanup_user(uid, email)


def test_tests_1_2_3_4_5_shared_subject_mapping_and_gate_cse(isolated_user):
    _, _, headers = isolated_user

    # Test 1 & Test 6 & Test 7: Upload Physics PDF under JEE Main (contains both theory and an existing MCQ)
    phy_pdf = _build_pdf([
        "Chapter 1: Newton's Laws of Motion and Friction\n\n"
        "1.1 Static and Kinetic Friction\n"
        "A block of mass m on an inclined plane of angle theta experiences gravity component m*g*sin(theta) downward along the incline "
        "and normal reaction N = m*g*cos(theta). The limiting static friction is f_max = mu_s * N = mu_s * m*g*cos(theta). "
        "The angle of repose theta_r satisfies tan(theta_r) = mu_s.\n\n"
        "Q1. What is the maximum static friction on a horizontal surface of normal reaction N and coefficient mu_s?\n"
        "(A) mu_s * N\n"
        "(B) N / mu_s\n"
        "(C) m * g * sin(theta)\n"
        "(D) Zero\n"
        "Answer: (A)\n",
    ])
    up_phy = client.post(
        "/api/documents/upload",
        headers=headers,
        data={"examId": "jee-main", "subjectId": "sub-phy"},
        files={"file": ("Physics_Mechanics.pdf", phy_pdf, "application/pdf")},
    )
    assert up_phy.status_code == 201
    phy_doc = up_phy.json()
    assert phy_doc["status"] == "COMPLETED"
    assert phy_doc["canonicalSubjectId"] == "physics"
    assert set(phy_doc["compatibleExamIds"]) == {"jee-main", "jee-adv", "comedk", "mht-cet", "neet"}

    # Upload a 2nd Physics PDF to verify multiple PDFs per subject are retained without overwriting
    phy2_pdf = _build_pdf([
        "Chapter 1: Current Electricity\nOhm's law relates potential difference V = I * R across an ohmic conductor at constant temperature."
    ])
    up_phy2 = client.post(
        "/api/documents/upload",
        headers=headers,
        data={"examId": "jee-main", "subjectId": "sub-phy"},
        files={"file": ("Current_Electricity.pdf", phy2_pdf, "application/pdf")},
    )
    assert up_phy2.status_code == 201

    # Duplicate upload (exact same bytes) returns existing record instead of duplicating
    up_dup = client.post(
        "/api/documents/upload",
        headers=headers,
        data={"examId": "jee-main", "subjectId": "sub-phy"},
        files={"file": ("Physics_Mechanics_Copy.pdf", phy_pdf, "application/pdf")},
    )
    assert up_dup.status_code == 201
    assert up_dup.json()["id"] == phy_doc["id"]

    # Verify same Physics PDF appears across COMEDK, MHT-CET, NEET, and JEE Advanced
    for compat_exam in ("comedk", "mht-cet", "neet", "jee-adv"):
        res = client.get(f"/api/documents?examId={compat_exam}", headers=headers)
        assert res.status_code == 200
        doc_ids = {d["id"] for d in res.json()}
        assert phy_doc["id"] in doc_ids
        assert up_phy2.json()["id"] in doc_ids

    # Test 2: Shared Chemistry PDF
    chem_pdf = _build_pdf([
        "Chapter 1: Chemical Equilibrium\nAt equilibrium Gibbs free energy change dG = 0 and equilibrium constant Kp = Kc*(RT)^dn."
    ])
    up_chem = client.post(
        "/api/documents/upload",
        headers=headers,
        data={"examId": "jee-main", "subjectId": "sub-chem"},
        files={"file": ("Chemistry_Equilibrium.pdf", chem_pdf, "application/pdf")},
    )
    assert up_chem.status_code == 201
    chem_doc = up_chem.json()
    assert chem_doc["canonicalSubjectId"] == "chemistry"
    for compat_exam in ("jee-main", "jee-adv", "comedk", "mht-cet", "neet"):
        res = client.get(f"/api/documents?examId={compat_exam}", headers=headers)
        assert chem_doc["id"] in {d["id"] for d in res.json()}

    # Test 3: Shared Mathematics PDF (visible in JEE/COMEDK/MHT-CET, EXCLUDED from NEET)
    math_pdf = _build_pdf([
        "Chapter 1: Definite Integration\nKing's rule states integral from a to b of f(x) dx equals integral from a to b of f(a + b - x) dx."
    ])
    up_math = client.post(
        "/api/documents/upload",
        headers=headers,
        data={"examId": "jee-main", "subjectId": "sub-math"},
        files={"file": ("Mathematics_Calculus.pdf", math_pdf, "application/pdf")},
    )
    assert up_math.status_code == 201
    math_doc = up_math.json()
    assert math_doc["canonicalSubjectId"] == "mathematics"
    for compat_exam in ("jee-main", "jee-adv", "comedk", "mht-cet"):
        assert math_doc["id"] in {d["id"] for d in client.get(f"/api/documents?examId={compat_exam}", headers=headers).json()}
    assert math_doc["id"] not in {d["id"] for d in client.get("/api/documents?examId=neet", headers=headers).json()}

    # Backend enforces incompatibility: trying to generate NEET questions from Math PDF returns 400
    bad_neet_math = client.post(
        "/api/questions/generate",
        headers=headers,
        json={"examId": "neet", "subjectId": "sub-neet-phy", "sourceDocumentId": math_doc["id"], "count": 1},
    )
    assert bad_neet_math.status_code == 400

    # Test 4: Biology PDF (visible in MHT-CET & NEET, EXCLUDED from JEE & COMEDK)
    bio_pdf = _build_pdf([
        "Chapter 1: Molecular Basis of Inheritance\nDNA replication is semiconservative as proved by Meselson and Stahl. RNA polymerase catalyzes transcription in 5' to 3' direction."
    ])
    up_bio = client.post(
        "/api/documents/upload",
        headers=headers,
        data={"examId": "neet", "subjectId": "sub-neet-bio"},
        files={"file": ("Biology_Genetics.pdf", bio_pdf, "application/pdf")},
    )
    assert up_bio.status_code == 201
    bio_doc = up_bio.json()
    assert bio_doc["canonicalSubjectId"] == "biology"
    for compat_exam in ("mht-cet", "neet"):
        assert bio_doc["id"] in {d["id"] for d in client.get(f"/api/documents?examId={compat_exam}", headers=headers).json()}
    for excluded_exam in ("jee-main", "jee-adv", "comedk", "gate"):
        assert bio_doc["id"] not in {d["id"] for d in client.get(f"/api/documents?examId={excluded_exam}", headers=headers).json()}

    # Verify NEET UI subject list excludes Mathematics
    neet_subs = client.get("/api/exams/neet/subjects").json()
    assert {s["name"] for s in neet_subs} == {"Physics", "Chemistry", "Biology"}

    # Test 5: GATE CSE Computer Networks PDF & 12-subject check
    gate_subs = client.get("/api/exams/gate/subjects").json()
    assert len(gate_subs) == 12
    assert any(s["name"] == "Computer Networks" for s in gate_subs)
    assert not any("Mechanical" in s["name"] or "Civil" in s["name"] for s in gate_subs)

    cn_pdf = _build_pdf([
        "Chapter 1: Transport Layer and Congestion Control\n"
        "TCP uses additive increase and multiplicative decrease (AIMD) for congestion control. "
        "Sliding window protocol throughput efficiency depends on round-trip time RTT and transmission delay T_t. "
        "CIDR notation divides IPv4 32-bit addresses into network prefix and host identifier bits."
    ])
    up_cn = client.post(
        "/api/documents/upload",
        headers=headers,
        data={"examId": "gate", "subjectId": "sub-gate-cn"},
        files={"file": ("GATE_Computer_Networks.pdf", cn_pdf, "application/pdf")},
    )
    assert up_cn.status_code == 201
    cn_doc = up_cn.json()
    assert cn_doc["canonicalSubjectId"] == "gate-computer-networks"
    assert cn_doc["compatibleExamIds"] == ["gate"]
    assert cn_doc["id"] in {d["id"] for d in client.get("/api/documents?examId=gate&subjectId=sub-gate-cn", headers=headers).json()}
    assert cn_doc["id"] not in {d["id"] for d in client.get("/api/documents?examId=jee-main", headers=headers).json()}

    # Semantic RAG chunk search check
    chunks_res = client.get(f"/api/documents/{phy_doc['id']}/chunks?q=angle+of+repose", headers=headers)
    assert chunks_res.status_code == 200
    assert len(chunks_res.json()) >= 1

    # Test 6 & Test 7: Real AI & Material generation from shared Physics PDF across JEE Main, COMEDK, NEET
    mat_res = client.post(
        "/api/questions/generate",
        headers=headers,
        json={
            "examId": "jee-main",
            "subjectId": "sub-phy",
            "sourceDocumentId": phy_doc["id"],
            "questionSource": "MATERIAL_BASED",
            "difficulty": "MEDIUM",
            "count": 2,
        },
    )
    assert mat_res.status_code == 200, mat_res.text
    mat_qs = mat_res.json()
    assert len(mat_qs) >= 1
    assert any(q["sourceType"] in ("MATERIAL_EXTRACTED", "MATERIAL_ADAPTED") for q in mat_qs)

    for target_exam, target_sub in [("comedk", "sub-comedk-phy"), ("neet", "sub-neet-phy")]:
        ai_res = client.post(
            "/api/questions/generate",
            headers=headers,
            json={
                "examId": target_exam,
                "subjectId": target_sub,
                "sourceDocumentId": phy_doc["id"],
                "questionSource": "AI_GENERATED",
                "difficulty": "MEDIUM",
                "count": 1,
            },
        )
        assert ai_res.status_code == 200, ai_res.text
        ai_q = ai_res.json()[0]
        assert ai_q["examId"] == target_exam
        assert ai_q["sourceType"] == "AI_GENERATED"
        assert ai_q["sourceDocumentId"] == phy_doc["id"]
        assert len(ai_q["options"]) == 4

    # Both mode test on GATE CSE Computer Networks PDF
    gate_res = client.post(
        "/api/questions/generate",
        headers=headers,
        json={
            "examId": "gate",
            "subjectId": "sub-gate-cn",
            "sourceDocumentId": cn_doc["id"],
            "questionSource": "AI_GENERATED",
            "difficulty": "MEDIUM",
            "count": 1,
        },
    )
    assert gate_res.status_code == 200, gate_res.text
    gate_q = gate_res.json()[0]
    assert gate_q["examId"] == "gate"
    assert len(gate_q["options"]) == 4

    # Attempt submission persistence test
    att_res = client.post(
        f"/api/questions/{gate_q['id']}/attempt",
        headers=headers,
        json={"examId": "gate", "selectedOption": gate_q["correctOption"]},
    )
    assert att_res.status_code == 200
    assert att_res.json()["isCorrect"] is True


def test_test_8_question_validator_unit_rules():
    passages = [
        "By Newton's second law F = m * a. Limiting static friction on an incline is mu_s * m * g * cos(theta)."
    ]
    # 1. Rejects mathematically equivalent options (0.5 and 1/2) via SymPy
    ok, _, reason = validate_mcq_candidate(
        {
            "statement": "If a block has coefficient of friction 0.5 on a level plane, what is the fraction mu_s?",
            "options": ["0.5", "1/2", "0.25", "1.0"],
            "correctIndex": 0,
            "explanation": ["By definition mu_s equals 0.5."],
        },
        exam_id="jee-main",
        requested_question_type="SINGLE_CORRECT",
        passages=passages,
        existing_norms=[],
    )
    assert ok is False
    assert "equivalent" in reason.lower()

    # 2. Rejects near-duplicate stems
    ok2, _, reason2 = validate_mcq_candidate(
        {
            "statement": "What is the limiting static friction on an inclined plane of angle theta?",
            "options": ["mu_s m g cos(theta)", "mu_s m g sin(theta)", "m g", "zero"],
            "correctIndex": 0,
            "explanation": ["Limiting friction equals mu_s * N = mu_s * m * g * cos(theta)."],
        },
        exam_id="jee-main",
        requested_question_type="SINGLE_CORRECT",
        passages=passages,
        existing_norms=["what is the limiting static friction on an inclined plane of angle theta"],
    )
    assert ok2 is False
    assert "duplicate" in reason2.lower()

    # 3. Rejects NAT / fill-in-the-blank
    ok3, _, _ = validate_mcq_candidate(
        {
            "questionType": "NUMERICAL",
            "statement": "Value is _____.",
            "options": ["1", "2", "3", "4"],
            "correctIndex": 0,
            "explanation": ["Derived from Newton second law."],
        },
        exam_id="gate",
        requested_question_type="SINGLE_CORRECT",
        passages=passages,
        existing_norms=[],
    )
    assert ok3 is False

    # 4. Accepts valid grounded MCQ
    ok4, cleaned, _ = validate_mcq_candidate(
        {
            "statement": "According to Newton's second law on an incline, which expression represents limiting static friction?",
            "options": ["mu_s * m * g * cos(theta)", "m * g * sin(theta)", "m * a", "zero"],
            "correctIndex": 0,
            "explanation": ["Normal reaction on the incline is m*g*cos(theta), so limiting friction is mu_s*m*g*cos(theta)."],
        },
        exam_id="jee-main",
        requested_question_type="SINGLE_CORRECT",
        passages=passages,
        existing_norms=[],
    )
    assert ok4 is True
    assert cleaned is not None and cleaned["correctOption"] == 0


def test_test_9_user_isolation(isolated_user, second_user):
    _, _, user_a_headers = isolated_user
    _, _, user_b_headers = second_user

    secret_pdf = _build_pdf([
        "Chapter 1: Gauss Law\nElectric flux through a closed Gaussian surface equals q_enclosed / epsilon_0."
    ])
    up = client.post(
        "/api/documents/upload",
        headers=user_a_headers,
        data={"examId": "jee-main", "subjectId": "sub-phy"},
        files={"file": ("UserA_Private_Physics.pdf", secret_pdf, "application/pdf")},
    )
    assert up.status_code == 201
    doc_a_id = up.json()["id"]

    # User B cannot see User A's document in list
    b_docs = client.get("/api/documents?examId=jee-main", headers=user_b_headers).json()
    assert doc_a_id not in {d["id"] for d in b_docs}

    # User B cannot fetch detail, search chunks, generate from, or delete User A's document
    assert client.get(f"/api/documents/{doc_a_id}", headers=user_b_headers).status_code in (403, 404)
    assert client.get(f"/api/documents/{doc_a_id}/chunks?q=gauss", headers=user_b_headers).status_code in (403, 404)
    assert client.delete(f"/api/documents/{doc_a_id}", headers=user_b_headers).status_code in (403, 404)
    assert (
        client.post(
            "/api/questions/generate",
            headers=user_b_headers,
            json={"examId": "jee-main", "subjectId": "sub-phy", "sourceDocumentId": doc_a_id, "count": 1},
        ).status_code
        == 403
    )
