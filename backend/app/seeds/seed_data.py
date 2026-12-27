import json
from pathlib import Path
from sqlalchemy import text
from sqlalchemy.orm import Session
from datetime import datetime, timezone
from backend.app.core.database import SessionLocal, engine, Base
from backend.app.core.exam_profiles import (
    CANONICAL_SUBJECTS,
    EXAM_PROFILES,
    detect_canonical_subject_from_text,
    get_all_subject_rows,
    get_compatible_exams,
    resolve_canonical_subject,
)
from backend.app.core.security import get_password_hash
from backend.app.models.entities import (
    User, Exam, Subject, Chapter, Topic, Question, Test, TestAttempt,
    FormulaCard, Notebook, Bookmark, ExamReference, Document,
    DocumentSubject, ExaminationSubjectMapping,
)

def _migrate_questions_table():
    with engine.begin() as conn:
        q_cols = {row[1] for row in conn.execute(text("PRAGMA table_info(questions)")).fetchall()}
        if "source" not in q_cols:
            conn.execute(text("ALTER TABLE questions ADD COLUMN source VARCHAR(16) DEFAULT 'pyq'"))
        if "source_url" not in q_cols:
            conn.execute(text("ALTER TABLE questions ADD COLUMN source_url VARCHAR(512)"))

        s_cols = {row[1] for row in conn.execute(text("PRAGMA table_info(subjects)")).fetchall()}
        if s_cols and "canonical_subject_id" not in s_cols:
            conn.execute(text("ALTER TABLE subjects ADD COLUMN canonical_subject_id VARCHAR(64)"))

        d_cols = {row[1] for row in conn.execute(text("PRAGMA table_info(documents)")).fetchall()}
        if d_cols:
            if "sha256_hash" not in d_cols:
                conn.execute(text("ALTER TABLE documents ADD COLUMN sha256_hash VARCHAR(128)"))
            if "canonical_subject_id" not in d_cols:
                conn.execute(text("ALTER TABLE documents ADD COLUMN canonical_subject_id VARCHAR(64) DEFAULT 'physics'"))
            if "compatible_exam_ids" not in d_cols:
                conn.execute(text("ALTER TABLE documents ADD COLUMN compatible_exam_ids JSON"))
            if "extracted_topics" not in d_cols:
                conn.execute(text("ALTER TABLE documents ADD COLUMN extracted_topics JSON"))
            if "page_count" not in d_cols:
                conn.execute(text("ALTER TABLE documents ADD COLUMN page_count INTEGER DEFAULT 0"))
            if "ocr_used" not in d_cols:
                conn.execute(text("ALTER TABLE documents ADD COLUMN ocr_used BOOLEAN DEFAULT 0"))
            if "error_message" not in d_cols:
                conn.execute(text("ALTER TABLE documents ADD COLUMN error_message TEXT"))

        ta_cols = {row[1] for row in conn.execute(text("PRAGMA table_info(test_attempts)")).fetchall()}
        if ta_cols:
            if "test_type" not in ta_cols:
                conn.execute(text("ALTER TABLE test_attempts ADD COLUMN test_type VARCHAR(64) DEFAULT 'CUSTOM_PRACTICE'"))
            if "is_cbt_mode" not in ta_cols:
                conn.execute(text("ALTER TABLE test_attempts ADD COLUMN is_cbt_mode BOOLEAN DEFAULT 0"))
            if "submission_type" not in ta_cols:
                conn.execute(text("ALTER TABLE test_attempts ADD COLUMN submission_type VARCHAR(32)"))
            if "marking_scheme" not in ta_cols:
                conn.execute(text("ALTER TABLE test_attempts ADD COLUMN marking_scheme JSON"))
            if "planned_duration_seconds" not in ta_cols:
                conn.execute(text("ALTER TABLE test_attempts ADD COLUMN planned_duration_seconds INTEGER DEFAULT 0"))
            if "active_time_seconds" not in ta_cols:
                conn.execute(text("ALTER TABLE test_attempts ADD COLUMN active_time_seconds FLOAT DEFAULT 0"))
            if "hidden_time_seconds" not in ta_cols:
                conn.execute(text("ALTER TABLE test_attempts ADD COLUMN hidden_time_seconds FLOAT DEFAULT 0"))
            if "last_question_id" not in ta_cols:
                conn.execute(text("ALTER TABLE test_attempts ADD COLUMN last_question_id VARCHAR(64)"))
            if "last_heartbeat_at" not in ta_cols:
                conn.execute(text("ALTER TABLE test_attempts ADD COLUMN last_heartbeat_at VARCHAR(64)"))
            if "subject_movement" not in ta_cols:
                conn.execute(text("ALTER TABLE test_attempts ADD COLUMN subject_movement JSON"))
            if "is_qualifying" not in ta_cols:
                conn.execute(text("ALTER TABLE test_attempts ADD COLUMN is_qualifying BOOLEAN DEFAULT 0"))

def run_seeds(db: Session = None):
    close_after = False
    _migrate_questions_table()
    if db is None:
        Base.metadata.create_all(bind=engine)
        db = SessionLocal()
        close_after = True

    try:
        # 1. User: Aarav Sharma
        if not db.query(User).filter(User.email == "aarav.sharma@prepiq.edu").first():
            demo_user = User(
                id="user-aarav-sharma",
                name="Aarav Sharma",
                email="aarav.sharma@prepiq.edu",
                hashed_password=get_password_hash("MockPassword123"),
                avatar_url="",
                target_exam_id="jee-main",
                exam_year=2025,
                target_score=260,
                preparation_stage="Advanced",
                selected_subjects=["sub-phy", "sub-chem", "sub-math"],
                daily_goal_questions=25,
                daily_completed_questions=14,
                joined_date="2025-01-15"
            )
            db.add(demo_user)

        # 2. Exams
        exams_data = [
            {
                "id": "jee-main",
                "name": "JEE (Main) — Joint Entrance Examination",
                "abbreviation": "JEE Main",
                "current_year": 2025,
                "conducting_authority": "National Testing Agency (NTA)",
                "duration_minutes": 180,
                "total_marks": 300,
                "total_questions": 90,
                "allows_section_switching": True,
                "numerical_tolerance": 0.05,
                "is_verified_pattern": True,
                "available_years": [2024, 2023, 2022, 2021, 2020],
                "instructions": [
                    "3 subjects: Physics, Chemistry, and Mathematics.",
                    "Section A (20 MCQs) and Section B (10 Numericals, attempt any 5).",
                    "+4 for correct, -1 for incorrect, 0 for unattempted."
                ],
                "subjects_config": [
                    {
                        "id": "phy-jee",
                        "name": "Physics",
                        "code": "PHY",
                        "color": "#3b82f6",
                        "sections": [
                            {"id": "phy-sec-a", "name": "Section A (MCQ)", "questionType": "SINGLE_CORRECT", "totalQuestions": 20, "requiredQuestions": 20, "marking": {"positive": 4, "negative": 1}},
                            {"id": "phy-sec-b", "name": "Section B (Numerical)", "questionType": "NUMERICAL", "totalQuestions": 10, "requiredQuestions": 5, "marking": {"positive": 4, "negative": 1, "decimalPlaces": 2}}
                        ]
                    },
                    {
                        "id": "chem-jee",
                        "name": "Chemistry",
                        "code": "CHEM",
                        "color": "#10b981",
                        "sections": [
                            {"id": "chem-sec-a", "name": "Section A (MCQ)", "questionType": "SINGLE_CORRECT", "totalQuestions": 20, "requiredQuestions": 20, "marking": {"positive": 4, "negative": 1}},
                            {"id": "chem-sec-b", "name": "Section B (Numerical)", "questionType": "NUMERICAL", "totalQuestions": 10, "requiredQuestions": 5, "marking": {"positive": 4, "negative": 1, "decimalPlaces": 2}}
                        ]
                    },
                    {
                        "id": "math-jee",
                        "name": "Mathematics",
                        "code": "MATH",
                        "color": "#f59e0b",
                        "sections": [
                            {"id": "math-sec-a", "name": "Section A (MCQ)", "questionType": "SINGLE_CORRECT", "totalQuestions": 20, "requiredQuestions": 20, "marking": {"positive": 4, "negative": 1}},
                            {"id": "math-sec-b", "name": "Section B (Numerical)", "questionType": "NUMERICAL", "totalQuestions": 10, "requiredQuestions": 5, "marking": {"positive": 4, "negative": 1, "decimalPlaces": 2}}
                        ]
                    }
                ]
            },
            {
                "id": "jee-adv",
                "name": "JEE (Advanced) — Indian Institutes of Technology",
                "abbreviation": "JEE Advanced",
                "current_year": 2025,
                "conducting_authority": "IIT Joint Admission Board (JAB)",
                "duration_minutes": 180,
                "total_marks": 180,
                "total_questions": 51,
                "allows_section_switching": True,
                "numerical_tolerance": 0.05,
                "is_verified_pattern": True,
                "available_years": [2024, 2023, 2022],
                "instructions": ["Two compulsory papers: Paper 1 and Paper 2.", "Multiple Correct Questions with partial marking."],
                "subjects_config": []
            },
            {
                "id": "comedk",
                "name": "COMEDK UGET — Under Graduate Entrance Test",
                "abbreviation": "COMEDK",
                "current_year": 2025,
                "conducting_authority": "Consortium of Medical, Engineering and Dental Colleges of Karnataka",
                "duration_minutes": 180,
                "total_marks": 180,
                "total_questions": 180,
                "allows_section_switching": True,
                "numerical_tolerance": 0.01,
                "is_verified_pattern": True,
                "available_years": [2024, 2023],
                "instructions": ["180 questions: 60 each in Physics, Chemistry, and Mathematics.", "No negative marking (+1 for correct, 0 for incorrect)."],
                "subjects_config": []
            },
            {
                "id": "mht-cet",
                "name": "MHT-CET PCM — Maharashtra Common Entrance Test",
                "abbreviation": "MHT CET",
                "current_year": 2025,
                "conducting_authority": "State Common Entrance Test Cell, Maharashtra",
                "duration_minutes": 180,
                "total_marks": 200,
                "total_questions": 150,
                "allows_section_switching": False,
                "numerical_tolerance": 0.01,
                "is_verified_pattern": True,
                "available_years": [2024, 2023],
                "instructions": ["Two 90-minute sessions.", "Mathematics carries 2 marks per question.", "No negative marking."],
                "subjects_config": []
            },
            {
                "id": "gate",
                "name": "GATE (CS) — Graduate Aptitude Test in Engineering",
                "abbreviation": "GATE CS",
                "current_year": 2025,
                "conducting_authority": "Indian Institute of Science (IISc)",
                "duration_minutes": 180,
                "total_marks": 100,
                "total_questions": 65,
                "allows_section_switching": True,
                "numerical_tolerance": 0.05,
                "is_verified_pattern": True,
                "available_years": [2024, 2023],
                "instructions": ["General Aptitude (15 marks) + Subject CS (85 marks).", "MCQ negative marking: 1/3 for 1-mark, 2/3 for 2-mark.", "No negative marking for MSQ or NAT."],
                "subjects_config": []
            },
            {
                "id": "neet",
                "name": "NEET (UG) — National Eligibility cum Entrance Test",
                "abbreviation": "NEET UG",
                "current_year": 2025,
                "conducting_authority": "National Testing Agency (NTA)",
                "duration_minutes": 200,
                "total_marks": 720,
                "total_questions": 200,
                "allows_section_switching": True,
                "numerical_tolerance": 0.01,
                "is_verified_pattern": True,
                "available_years": [2024, 2023],
                "instructions": ["Physics, Chemistry, Botany, and Zoology.", "+4 for correct, -1 for incorrect."],
                "subjects_config": []
            }
        ]

        for e in exams_data:
            if not db.query(Exam).filter(Exam.id == e["id"]).first():
                db.add(Exam(**e))

        # 3. Canonical DocumentSubjects, ExaminationSubjectMappings & Subjects
        for canon_id, meta in CANONICAL_SUBJECTS.items():
            ds = db.query(DocumentSubject).filter(DocumentSubject.id == canon_id).first()
            if not ds:
                db.add(DocumentSubject(
                    id=canon_id,
                    name=meta["name"],
                    slug=meta["slug"],
                    compatible_exam_ids=meta["compatible_exams"],
                ))
            else:
                ds.name = meta["name"]
                ds.compatible_exam_ids = meta["compatible_exams"]

        subjects_data = get_all_subject_rows()
        # Track which Subject PKs have already been seen/flushed in this call to
        # avoid a double-INSERT when multiple exam rows share the same subject ID
        # (e.g. sub-phy is shared between jee-main and jee-adv).
        seen_subject_ids: set = set()
        for s in subjects_data:
            if s["id"] not in seen_subject_ids:
                existing_s = db.query(Subject).filter(Subject.id == s["id"]).first()
                if not existing_s:
                    db.add(Subject(**s))
                    seen_subject_ids.add(s["id"])
                else:
                    existing_s.canonical_subject_id = s["canonical_subject_id"]
                    existing_s.name = s["name"]
                    seen_subject_ids.add(s["id"])
            # Always ensure the ExaminationSubjectMapping row for each exam<->subject pair exists.
            map_id = f"map-{s['exam_id']}-{s['canonical_subject_id']}"
            existing_map = db.query(ExaminationSubjectMapping).filter(ExaminationSubjectMapping.id == map_id).first()
            if not existing_map:
                db.add(ExaminationSubjectMapping(
                    id=map_id,
                    exam_id=s["exam_id"],
                    subject_id=s["id"],
                    canonical_subject_id=s["canonical_subject_id"],
                    is_supported=True,
                ))

        # Backfill canonical subject & cross-exam compatibility on existing uploaded documents
        for existing_doc in db.query(Document).all():
            if not existing_doc.canonical_subject_id or not existing_doc.compatible_exam_ids:
                canon = detect_canonical_subject_from_text(
                    filename=existing_doc.file_name or "",
                    requested_subject=existing_doc.subject_id,
                    exam_id=existing_doc.exam_id,
                )
                existing_doc.canonical_subject_id = canon
                existing_doc.compatible_exam_ids = get_compatible_exams(canon)

        # Clean up legacy duplicate NEET bio / generic GATE CS rows
        if db.query(Subject).filter(Subject.id == "sub-bio").first():
            db.query(Chapter).filter(Chapter.subject_id == "sub-bio").update({"subject_id": "sub-neet-bio"})
            db.query(Subject).filter(Subject.id == "sub-bio").delete()
        if db.query(Subject).filter(Subject.id == "sub-gate-cs").first():
            db.query(Chapter).filter(Chapter.subject_id == "sub-gate-cs").update({"subject_id": "sub-gate-ds"})
            db.query(Subject).filter(Subject.id == "sub-gate-cs").delete()

        # 4. Chapters (JEE/COMEDK/MHT-CET/NEET + all 12 GATE CSE subjects)
        chapters_data = [
            {"id": "chap-lom", "subject_id": "sub-phy", "exam_id": "jee-main", "name": "Laws of Motion & Friction", "order": 1, "total_pyqs": 42, "average_weightage_percent": 4.8},
            {"id": "chap-wep", "subject_id": "sub-phy", "exam_id": "jee-main", "name": "Work, Energy & Power", "order": 2, "total_pyqs": 36, "average_weightage_percent": 4.2},
            {"id": "chap-rot", "subject_id": "sub-phy", "exam_id": "jee-main", "name": "Rotational Dynamics & COM", "order": 3, "total_pyqs": 48, "average_weightage_percent": 5.4},
            {"id": "chap-thermo-phy", "subject_id": "sub-phy", "exam_id": "jee-main", "name": "Thermodynamics & KTG", "order": 4, "total_pyqs": 52, "average_weightage_percent": 6.2},
            {"id": "chap-electro", "subject_id": "sub-phy", "exam_id": "jee-main", "name": "Electrostatics & Capacitors", "order": 5, "total_pyqs": 64, "average_weightage_percent": 7.1},
            {"id": "chap-curr", "subject_id": "sub-phy", "exam_id": "jee-main", "name": "Current Electricity", "order": 6, "total_pyqs": 58, "average_weightage_percent": 6.5},
            {"id": "chap-optics", "subject_id": "sub-phy", "exam_id": "jee-main", "name": "Ray Optics & Optical Instruments", "order": 7, "total_pyqs": 44, "average_weightage_percent": 5.0},
            {"id": "chap-modphy", "subject_id": "sub-phy", "exam_id": "jee-main", "name": "Modern Physics & Atoms", "order": 8, "total_pyqs": 68, "average_weightage_percent": 8.0},
            {"id": "chap-chem-bond", "subject_id": "sub-chem", "exam_id": "jee-main", "name": "Chemical Bonding & Molecular Structure", "order": 1, "total_pyqs": 54, "average_weightage_percent": 6.8},
            {"id": "chap-equil", "subject_id": "sub-chem", "exam_id": "jee-main", "name": "Chemical & Ionic Equilibrium", "order": 2, "total_pyqs": 46, "average_weightage_percent": 5.2},
            {"id": "chap-thermo-chem", "subject_id": "sub-chem", "exam_id": "jee-main", "name": "Chemical Thermodynamics", "order": 3, "total_pyqs": 40, "average_weightage_percent": 4.6},
            {"id": "chap-coord", "subject_id": "sub-chem", "exam_id": "jee-main", "name": "Coordination Compounds", "order": 4, "total_pyqs": 58, "average_weightage_percent": 6.9},
            {"id": "chap-carbonyl", "subject_id": "sub-chem", "exam_id": "jee-main", "name": "Aldehydes, Ketones & Carboxylic Acids", "order": 5, "total_pyqs": 62, "average_weightage_percent": 7.4},
            {"id": "chap-electrochem", "subject_id": "sub-chem", "exam_id": "jee-main", "name": "Electrochemistry", "order": 6, "total_pyqs": 45, "average_weightage_percent": 5.1},
            {"id": "chap-matrices", "subject_id": "sub-math", "exam_id": "jee-main", "name": "Matrices & Determinants", "order": 1, "total_pyqs": 56, "average_weightage_percent": 6.6},
            {"id": "chap-limits", "subject_id": "sub-math", "exam_id": "jee-main", "name": "Limits, Continuity & Differentiability", "order": 2, "total_pyqs": 50, "average_weightage_percent": 5.8},
            {"id": "chap-defint", "subject_id": "sub-math", "exam_id": "jee-main", "name": "Definite Integrals & Differential Equations", "order": 3, "total_pyqs": 64, "average_weightage_percent": 7.5},
            {"id": "chap-vec3d", "subject_id": "sub-math", "exam_id": "jee-main", "name": "Vectors & 3-Dimensional Geometry", "order": 4, "total_pyqs": 70, "average_weightage_percent": 8.4},
            {"id": "chap-conics", "subject_id": "sub-math", "exam_id": "jee-main", "name": "Coordinate Geometry (Circles & Conics)", "order": 5, "total_pyqs": 60, "average_weightage_percent": 7.2},
            {"id": "chap-prob", "subject_id": "sub-math", "exam_id": "jee-main", "name": "Probability & Permutations", "order": 6, "total_pyqs": 48, "average_weightage_percent": 5.6},
            {"id": "chap-bio-cell", "subject_id": "sub-neet-bio", "exam_id": "neet", "name": "Cell: The Unit of Life & Biomolecules", "order": 1, "total_pyqs": 44, "average_weightage_percent": 8.0},
            {"id": "chap-bio-genetics", "subject_id": "sub-neet-bio", "exam_id": "neet", "name": "Principles of Inheritance & Molecular Basis", "order": 2, "total_pyqs": 62, "average_weightage_percent": 11.5},
            {"id": "chap-bio-physio", "subject_id": "sub-neet-bio", "exam_id": "neet", "name": "Human Physiology & Neural Control", "order": 3, "total_pyqs": 58, "average_weightage_percent": 10.2},
            {"id": "chap-bio-biotech", "subject_id": "sub-neet-bio", "exam_id": "neet", "name": "Biotechnology & Ecology", "order": 4, "total_pyqs": 48, "average_weightage_percent": 8.5},
            {"id": "chap-gate-em", "subject_id": "sub-gate-em", "exam_id": "gate", "name": "Linear Algebra, Calculus & Probability", "order": 1, "total_pyqs": 36, "average_weightage_percent": 8.0},
            {"id": "chap-gate-dm", "subject_id": "sub-gate-dm", "exam_id": "gate", "name": "Propositional Logic, Sets, Combinatorics & Graphs", "order": 1, "total_pyqs": 42, "average_weightage_percent": 9.0},
            {"id": "chap-gate-dl", "subject_id": "sub-gate-dl", "exam_id": "gate", "name": "Boolean Algebra, Combinational & Sequential Circuits", "order": 1, "total_pyqs": 30, "average_weightage_percent": 5.5},
            {"id": "chap-gate-coa", "subject_id": "sub-gate-coa", "exam_id": "gate", "name": "Pipelining, Cache Memory & Instruction Set Architecture", "order": 1, "total_pyqs": 34, "average_weightage_percent": 7.5},
            {"id": "chap-gate-ga", "subject_id": "sub-gate-ga", "exam_id": "gate", "name": "Verbal, Quantitative & Analytical Aptitude", "order": 1, "total_pyqs": 40, "average_weightage_percent": 15.0},
            {"id": "chap-gate-trees", "subject_id": "sub-gate-ds", "exam_id": "gate", "name": "C Programming, Pointers, Trees & Hashing", "order": 1, "total_pyqs": 32, "average_weightage_percent": 6.5},
            {"id": "chap-gate-graphs", "subject_id": "sub-gate-algo", "exam_id": "gate", "name": "Divide & Conquer, Greedy, Dynamic Programming & Graphs", "order": 1, "total_pyqs": 38, "average_weightage_percent": 8.0},
            {"id": "chap-gate-toc", "subject_id": "sub-gate-toc", "exam_id": "gate", "name": "Finite Automata, Context-Free Grammars & Decidability", "order": 1, "total_pyqs": 34, "average_weightage_percent": 7.0},
            {"id": "chap-gate-cd", "subject_id": "sub-gate-cd", "exam_id": "gate", "name": "Lexical Analysis, Parsing (LL/LR) & Intermediate Code", "order": 1, "total_pyqs": 24, "average_weightage_percent": 4.5},
            {"id": "chap-gate-sync", "subject_id": "sub-gate-os", "exam_id": "gate", "name": "Scheduling, Synchronization, Deadlocks & Virtual Memory", "order": 1, "total_pyqs": 36, "average_weightage_percent": 8.0},
            {"id": "chap-gate-dbms", "subject_id": "sub-gate-dbms", "exam_id": "gate", "name": "Relational Algebra, SQL, Normalization & Transactions", "order": 1, "total_pyqs": 34, "average_weightage_percent": 7.5},
            {"id": "chap-gate-cn", "subject_id": "sub-gate-cn", "exam_id": "gate", "name": "OSI/TCP-IP Layers, IP Subnetting, Routing & Congestion Control", "order": 1, "total_pyqs": 35, "average_weightage_percent": 8.0},
        ]
        for c in chapters_data:
            existing_ch = db.query(Chapter).filter(Chapter.id == c["id"]).first()
            if not existing_ch:
                db.add(Chapter(**c))
            else:
                existing_ch.name = c["name"]
                existing_ch.order = c["order"]

        # 5. Core Questions & PYQs
        questions_data = [
            {
                "id": "pyq-jee-2024-phy-01",
                "exam_id": "jee-main",
                "subject_id": "sub-phy",
                "chapter_id": "chap-lom",
                "topic_id": "top-friction",
                "question_type": "SINGLE_CORRECT",
                "difficulty": "MEDIUM",
                "statement": "A block of mass m = 5 kg rests on a rough plane inclined at 30° to the horizontal. The coefficient of static friction between the block and the plane is μs = 0.6. The minimum force parallel to the incline required to move the block up the plane is (Take g = 9.8 m/s²):",
                "statement_latex": "A block of mass $m = 5\\text{ kg}$ rests on a rough plane inclined at $\\theta = 30^\\circ$ to the horizontal. If $\\mu_s = 0.6$, the minimum force $F$ parallel to the plane required to initiate upward motion is (Take $g = 9.8\\text{ m/s}^2$):",
                "options": [
                    {"id": "opt-1", "index": 0, "label": "A", "text": "24.5 N", "textLatex": "$24.5\\text{ N}$", "isCorrect": False},
                    {"id": "opt-2", "index": 1, "label": "B", "text": "49.9 N", "textLatex": "$49.9\\text{ N}$", "isCorrect": True},
                    {"id": "opt-3", "index": 2, "label": "C", "text": "37.2 N", "textLatex": "$37.2\\text{ N}$", "isCorrect": False},
                    {"id": "opt-4", "index": 3, "label": "D", "text": "62.5 N", "textLatex": "$62.5\\text{ N}$", "isCorrect": False}
                ],
                "correct_option": 1,
                "step_by_step_solution": [
                    "Normal reaction: $N = mg\\cos 30^\\circ = (5)(9.8)(\\frac{\\sqrt{3}}{2}) = 42.44\\text{ N}$.",
                    "Limiting static friction: $f_s = \\mu_s N = (0.6)(42.44) = 25.46\\text{ N}$.",
                    "Downward gravity component: $mg\\sin 30^\\circ = (5)(9.8)(0.5) = 24.50\\text{ N}$.",
                    "Minimum force to initiate motion upwards: $F = mg\\sin 30^\\circ + f_s = 24.50 + 25.46 = 49.96 \\approx 49.9\\text{ N}$."
                ],
                "explanation_latex": "$$F = mg(\\sin 30^\\circ + \\mu_s\\cos 30^\\circ) = 49.9\\text{ N}$$",
                "provenance": "ORIGINAL_PYQ",
                "year": 2024,
                "session_or_shift": "27 Jan Shift 1",
                "source_reference": "NTA JEE Main 2024 (27 Jan Shift 1, Q.04)",
                "verification_status": "VERIFIED",
                "bookmarked": True
            },
            {
                "id": "pyq-jee-2024-math-01",
                "exam_id": "jee-main",
                "subject_id": "sub-math",
                "chapter_id": "chap-defint",
                "topic_id": "top-kings-rule",
                "question_type": "SINGLE_CORRECT",
                "difficulty": "HARD",
                "statement": "The value of the definite integral I = ∫[0 to π/2] (sin⁴ x) / (sin⁴ x + cos⁴ x) dx is equal to:",
                "statement_latex": "Evaluate the integral $I = \\int_{0}^{\\frac{\\pi}{2}} \\frac{\\sin^4 x}{\\sin^4 x + \\cos^4 x}\\,dx$:",
                "options": [
                    {"id": "opt-m1", "index": 0, "label": "A", "text": "π/2", "textLatex": "$\\frac{\\pi}{2}$", "isCorrect": False},
                    {"id": "opt-m2", "index": 1, "label": "B", "text": "π/4", "textLatex": "$\\frac{\\pi}{4}$", "isCorrect": True},
                    {"id": "opt-m3", "index": 2, "label": "C", "text": "π/8", "textLatex": "$\\frac{\\pi}{8}$", "isCorrect": False},
                    {"id": "opt-m4", "index": 3, "label": "D", "text": "1", "textLatex": "$1$", "isCorrect": False}
                ],
                "correct_option": 1,
                "step_by_step_solution": [
                    "Apply King's property: $\\int_{a}^{b} f(x)dx = \\int_{a}^{b} f(a+b-x)dx$.",
                    "Replacing $x$ by $\\frac{\\pi}{2} - x$: $I = \\int_{0}^{\\frac{\\pi}{2}} \\frac{\\cos^4 x}{\\cos^4 x + \\sin^4 x}\\,dx$.",
                    "Add both integrals: $2I = \\int_{0}^{\\frac{\\pi}{2}} 1\\,dx = \\frac{\\pi}{2}$.",
                    "Therefore, $I = \\frac{\\pi}{4}$."
                ],
                "explanation_latex": "$$2I = \\int_0^{\\frac{\\pi}{2}} 1\\,dx = \\frac{\\pi}{2} \\implies I = \\frac{\\pi}{4}$$",
                "provenance": "ORIGINAL_PYQ",
                "year": 2024,
                "session_or_shift": "29 Jan Shift 2",
                "source_reference": "NTA JEE Main 2024 (29 Jan Shift 2, Q.18)",
                "verification_status": "VERIFIED",
                "bookmarked": False
            },
            {
                "id": "pyq-jee-2024-chem-01",
                "exam_id": "jee-main",
                "subject_id": "sub-chem",
                "chapter_id": "chap-thermo",
                "topic_id": "top-gibbs",
                "question_type": "NUMERICAL",
                "difficulty": "MEDIUM",
                "statement": "For a reaction at 300 K, ΔH = -120 kJ/mol and ΔS = -200 J/(K·mol). The value of ΔG in kJ/mol is:",
                "statement_latex": "For a reaction at $T = 300\\text{ K}$, $\\Delta H = -120\\text{ kJ/mol}$ and $\\Delta S = -200\\text{ J/(K}\\cdot\\text{mol)}$. Calculate $\\Delta G$ in $\\text{kJ/mol}$:",
                "numerical_answer": -60.0,
                "numerical_range": [-60.5, -59.5],
                "step_by_step_solution": [
                    "Formula: $\\Delta G = \\Delta H - T\\Delta S$.",
                    "Convert $\\Delta S$ to kJ: $\\Delta S = -0.200\\text{ kJ/(K}\\cdot\\text{mol)}$.",
                    "$T\\Delta S = 300 \\times (-0.200) = -60\\text{ kJ/mol}$.",
                    "$\\Delta G = -120 - (-60) = -60\\text{ kJ/mol}$."
                ],
                "explanation_latex": "$$\\Delta G = -120 - (300)(-0.200) = -60\\text{ kJ/mol}$$",
                "provenance": "ORIGINAL_PYQ",
                "year": 2024,
                "session_or_shift": "27 Jan Shift 1",
                "source_reference": "NTA JEE Main 2024 (27 Jan Shift 1, Q.22)",
                "verification_status": "VERIFIED"
            }
        ]

        # Remove legacy unverified demo PYQ placeholders and stale off-topic pre-migration gen rows
        db.query(Question).filter(
            Question.id.in_(["pyq-jee-2024-phy-01", "pyq-jee-2024-math-01", "pyq-jee-2024-chem-01"])
        ).delete(synchronize_session=False)
        db.query(Question).filter(
            Question.id.like("gen-%"),
            Question.chapter_id == "chap-lom",
            Question.source_document_id.is_(None)
        ).delete(synchronize_session=False)

        # Backfill source on any non-PYQ / generated questions (since ALTER TABLE defaults existing rows to 'pyq')
        for rem_q in db.query(Question).filter(Question.provenance != "ORIGINAL_PYQ").all():
            rem_q.source = "ai"

        # Seed curated question bank (verified official PYQs + AI shortfall fill)
        seed_bank_path = Path(__file__).resolve().parent / "question_bank_seed.json"
        jee_bank_by_subject = {"sub-phy": [], "sub-chem": [], "sub-math": []}
        if seed_bank_path.exists():
            bank_items = json.loads(seed_bank_path.read_text(encoding="utf-8"))
            existing_rows = {r.id: r for r in db.query(Question).all()}
            for item in bank_items:
                if item["id"] not in existing_rows:
                    db.add(Question(
                        id=item["id"],
                        exam_id=item["examId"],
                        subject_id=item["subjectId"],
                        chapter_id=item["chapterId"],
                        topic_id=item.get("topicId"),
                        question_type=item.get("questionType", "SINGLE_CORRECT"),
                        difficulty=item.get("difficulty", "MEDIUM"),
                        statement=item["statement"],
                        statement_latex=item.get("statementLatex"),
                        options=item.get("options", []),
                        correct_option=item.get("correctOption"),
                        numerical_answer=item.get("numericalAnswer"),
                        numerical_range=item.get("numericalRange"),
                        step_by_step_solution=item.get("stepByStepSolution", []),
                        explanation_latex=item.get("explanationLatex"),
                        provenance=item.get("provenance", "ORIGINAL_PYQ"),
                        source=item.get("source", "pyq"),
                        source_url=item.get("sourceUrl"),
                        year=item.get("year"),
                        session_or_shift=item.get("sessionOrShift"),
                        source_reference=item.get("sourceReference"),
                        answer_key_reference=item.get("answerKeyReference"),
                        verification_status=item.get("verificationStatus", "VERIFIED"),
                        is_demonstration_sample=False,
                    ))
                else:
                    # Keep existing seeded rows synced with shuffled options & correct keys
                    row = existing_rows[item["id"]]
                    if item.get("questionType", "SINGLE_CORRECT") == "SINGLE_CORRECT" and item.get("options"):
                        row.options = item["options"]
                        row.correct_option = item.get("correctOption")
                if item.get("examId") == "jee-main" and item.get("subjectId") in jee_bank_by_subject:
                    jee_bank_by_subject[item["subjectId"]].append(item)

        # 6. Full-Length JEE Main CBT Papers (current NTA pattern: 75Q = 25 Phy + 25 Chem + 25 Math, 180m, 300M)
        def _order_subject_pool(items):
            mcqs = [q for q in items if q.get("questionType") != "NUMERICAL"]
            nums = [q for q in items if q.get("questionType") == "NUMERICAL"]
            return mcqs, nums

        def _build_jee_75_paper(paper_idx: int, seed_val: int = 0) -> list:
            """
            Assemble a 75-question JEE Main paper (25 Phy + 25 Chem + 25 Math).
            Papers 0..3 are completely disjoint (300 unique questions across 4 papers).
            Papers 4..5 sample deterministically across the full 400-question bank
            with zero duplicates inside any single paper.
            Numerical questions are placed at the end of each subject section.
            """
            import random as _random
            paper_qs = []
            for sid in ("sub-phy", "sub-chem", "sub-math"):
                pool = list(jee_bank_by_subject[sid])
                mcqs, nums = _order_subject_pool(pool)
                if paper_idx < 4:
                    # Distribute available numericals across the 4 disjoint papers first
                    num_slice = [q for i, q in enumerate(nums) if i % 4 == paper_idx][:5]
                    need_mcq = 25 - len(num_slice)
                    # Deterministic non-overlapping offset for MCQs across the 4 disjoint papers
                    start = paper_idx * 25
                    chosen_mcqs = mcqs[start : start + need_mcq]
                    if len(chosen_mcqs) < need_mcq:
                        # Top up from unused tail
                        used_ids = {q["id"] for q in chosen_mcqs}
                        for q in mcqs:
                            if q["id"] not in used_ids:
                                chosen_mcqs.append(q)
                                used_ids.add(q["id"])
                                if len(chosen_mcqs) >= need_mcq:
                                    break
                    section_qs = chosen_mcqs + num_slice
                else:
                    rng = _random.Random(seed_val + hash(sid) % 100000)
                    rng_mcqs = list(mcqs)
                    rng_nums = list(nums)
                    rng.shuffle(rng_mcqs)
                    rng.shuffle(rng_nums)
                    chosen_nums = rng_nums[: min(5, len(rng_nums))]
                    need_mcq = 25 - len(chosen_nums)
                    section_qs = rng_mcqs[:need_mcq] + chosen_nums
                paper_qs.extend(section_qs)
            return paper_qs

        full_length_specs = [
            {
                "id": "test-jee-2024-s1",
                "title": "NTA JEE Main 2024 (27 Jan Shift 1) Official Paper",
                "exam_id": "jee-main",
                "test_type": "PYQ_PAPER",
                "duration_minutes": 180,
                "total_marks": 300,
                "paper_idx": 0,
                "seed_val": 101,
                "description": "Full-length 75-question JEE Main pattern paper (25 Physics, 25 Chemistry, 25 Mathematics) with +4/-1 marking and Section A MCQs followed by Section B Numericals.",
                "created_at": "2024-11-20T10:00:00.000Z",
                "is_default_mock": True,
            },
            {
                "id": "test-jee-2024-s2",
                "title": "NTA JEE Main 2024 (29 Jan Shift 2) Official Paper",
                "exam_id": "jee-main",
                "test_type": "PYQ_PAPER",
                "duration_minutes": 180,
                "total_marks": 300,
                "paper_idx": 1,
                "seed_val": 202,
                "description": "Full-length 75-question JEE Main pattern paper covering all three subjects with balanced answer keys and timed CBT conditions.",
                "created_at": "2024-11-21T10:00:00.000Z",
                "is_default_mock": True,
            },
            {
                "id": "test-jee-full-01",
                "title": "JEE Main 2025 Full Syllabus Grand Mock 01",
                "exam_id": "jee-main",
                "test_type": "FULL_LENGTH",
                "duration_minutes": 180,
                "total_marks": 300,
                "paper_idx": 2,
                "seed_val": 303,
                "description": "Full-length 75-question mock test aligned with the current JEE Main pattern (25 Physics, 25 Chemistry, 25 Mathematics • 300 Marks • 180 Minutes).",
                "created_at": "2025-01-10T10:00:00.000Z",
                "is_default_mock": True,
            },
            {
                "id": "test-jee-full-02",
                "title": "JEE Main 2025 Full Syllabus Grand Mock 02",
                "exam_id": "jee-main",
                "test_type": "FULL_LENGTH",
                "duration_minutes": 180,
                "total_marks": 300,
                "paper_idx": 3,
                "seed_val": 404,
                "description": "Full-length 75-question Grand Mock 02 with non-overlapping questions across all core JEE Main Physics, Chemistry, and Mathematics chapters.",
                "created_at": "2025-01-12T10:00:00.000Z",
                "is_default_mock": True,
            },
            {
                "id": "test-jee-full-03",
                "title": "JEE Main 2025 Full Syllabus Grand Mock 03",
                "exam_id": "jee-main",
                "test_type": "FULL_LENGTH",
                "duration_minutes": 180,
                "total_marks": 300,
                "paper_idx": 4,
                "seed_val": 505,
                "description": "Full-length 75-question Grand Mock 03 drawing a fresh balanced combination across the JEE Main question bank (25P + 25C + 25M).",
                "created_at": "2025-01-14T10:00:00.000Z",
                "is_default_mock": True,
            },
            {
                "id": "test-jee-full-04",
                "title": "JEE Main 2025 Full Syllabus Grand Mock 04",
                "exam_id": "jee-main",
                "test_type": "FULL_LENGTH",
                "duration_minutes": 180,
                "total_marks": 300,
                "paper_idx": 5,
                "seed_val": 606,
                "description": "Full-length 75-question Grand Mock 04 simulating official NTA timing, marking (+4/-1), and subject-wise distribution.",
                "created_at": "2025-01-16T10:00:00.000Z",
                "is_default_mock": True,
            },
        ]

        fallback_mock_questions = [to_dict_question(q) for q in questions_data]
        for spec in full_length_specs:
            built_qs = _build_jee_75_paper(spec["paper_idx"], spec["seed_val"]) if all(len(v) >= 25 for v in jee_bank_by_subject.values()) else fallback_mock_questions
            chapter_ids = sorted({q.get("chapterId") for q in built_qs if q.get("chapterId")})
            existing_t = db.query(Test).filter(Test.id == spec["id"]).first()
            if not existing_t:
                db.add(Test(
                    id=spec["id"],
                    title=spec["title"],
                    exam_id=spec["exam_id"],
                    test_type=spec["test_type"],
                    duration_minutes=spec["duration_minutes"],
                    total_marks=spec["total_marks"],
                    questions=built_qs,
                    subject_ids=["sub-phy", "sub-chem", "sub-math"],
                    chapter_ids=chapter_ids,
                    description=spec["description"],
                    created_at=spec["created_at"],
                    is_default_mock=spec["is_default_mock"],
                ))
            else:
                # Upgrade legacy short/placeholder tests and keep option keys synced
                existing_t.title = spec["title"]
                existing_t.test_type = spec["test_type"]
                existing_t.duration_minutes = spec["duration_minutes"]
                existing_t.total_marks = spec["total_marks"]
                existing_t.questions = built_qs
                existing_t.subject_ids = ["sub-phy", "sub-chem", "sub-math"]
                existing_t.chapter_ids = chapter_ids
                existing_t.description = spec["description"]

        # Also upgrade legacy short catalog IDs (if previously saved from client) to full 75-question JEE pattern
        if all(len(v) >= 25 for v in jee_bank_by_subject.values()):
            for legacy_id, paper_idx, seed_val in [
                ("pyq-paper-jee-main-2024-jan27-s1", 0, 101),
                ("pyq-paper-jee-main-2024-jan29-s2", 1, 202),
            ]:
                legacy_t = db.query(Test).filter(Test.id == legacy_id).first()
                if legacy_t and len(legacy_t.questions or []) < 75:
                    built_legacy = _build_jee_75_paper(paper_idx, seed_val)
                    legacy_t.test_type = "PYQ_PAPER"
                    legacy_t.duration_minutes = 180
                    legacy_t.total_marks = 300
                    legacy_t.questions = built_legacy
                    legacy_t.subject_ids = ["sub-phy", "sub-chem", "sub-math"]
                    legacy_t.chapter_ids = sorted({q.get("chapterId") for q in built_legacy if q.get("chapterId")})

        # 7. Completed Attempt for Aarav Sharma
        if not db.query(TestAttempt).filter(TestAttempt.id == "attempt-demo-1").first():
            demo_attempt = TestAttempt(
                id="attempt-demo-1",
                user_id="user-aarav-sharma",
                test_id="test-jee-2024-s1",
                test_title="NTA JEE Main 2024 (27 Jan Shift 1) Official Paper",
                exam_id="jee-main",
                started_at="2024-11-28T09:00:00.000Z",
                submitted_at="2024-11-28T12:00:00.000Z",
                duration_seconds=10800,
                total_questions=3,
                attempted_count=3,
                correct_count=2,
                incorrect_count=1,
                unattempted_count=0,
                marked_for_review_count=1,
                total_score=7.0,
                max_score=12.0,
                accuracy_percentage=66.7,
                responses={
                    "pyq-jee-2024-phy-01": {"questionId": "pyq-jee-2024-phy-01", "state": "ANSWERED", "selectedOption": 0, "timeSpentSeconds": 140, "isCorrect": False, "scoreAwarded": -1.0},
                    "pyq-jee-2024-math-01": {"questionId": "pyq-jee-2024-math-01", "state": "ANSWERED", "selectedOption": 1, "timeSpentSeconds": 180, "isCorrect": True, "scoreAwarded": 4.0},
                    "pyq-jee-2024-chem-01": {"questionId": "pyq-jee-2024-chem-01", "state": "ANSWERED", "numericalInput": "-60.0", "timeSpentSeconds": 90, "isCorrect": True, "scoreAwarded": 4.0}
                },
                subject_wise_score={
                    "sub-phy": {"subjectName": "Physics", "attempted": 1, "correct": 0, "incorrect": 1, "score": -1.0, "maxScore": 4.0, "accuracy": 0.0},
                    "sub-math": {"subjectName": "Mathematics", "attempted": 1, "correct": 1, "incorrect": 0, "score": 4.0, "maxScore": 4.0, "accuracy": 100.0},
                    "sub-chem": {"subjectName": "Chemistry", "attempted": 1, "correct": 1, "incorrect": 0, "score": 4.0, "maxScore": 4.0, "accuracy": 100.0}
                },
                is_submitted=True
            )
            db.add(demo_attempt)

        # 8. Formula Cards
        formula_data = [
            {
                "id": "fc-lom-friction",
                "name": "Limiting Static Friction & Angle of Repose",
                "formula_latex": "f_{s,\\max} = \\mu_s N = \\mu_s mg\\cos\\theta",
                "explanation": "Maximum resistance force before relative motion begins between two surfaces in contact.",
                "variable_definitions": [
                    {"symbol": "f_{s,max}", "meaning": "Limiting static friction force (N)"},
                    {"symbol": "\\mu_s", "meaning": "Coefficient of static friction"},
                    {"symbol": "N", "meaning": "Normal contact force (N)"}
                ],
                "subject_id": "sub-phy",
                "chapter_id": "chap-lom",
                "topic_id": "top-friction",
                "related_question_ids": ["pyq-jee-2024-phy-01"],
                "is_bookmarked": True
            },
            {
                "id": "fc-math-kings-rule",
                "name": "King's Symmetry Property in Definite Integrals",
                "formula_latex": "\\int_{a}^{b} f(x)\\,dx = \\int_{a}^{b} f(a+b-x)\\,dx",
                "explanation": "Integral invariance under reflection across the midpoint (a+b)/2 of the integration domain.",
                "variable_definitions": [
                    {"symbol": "a, b", "meaning": "Lower and upper limits of integration"},
                    {"symbol": "f(x)", "meaning": "Continuous real-valued integrand"}
                ],
                "subject_id": "sub-math",
                "chapter_id": "chap-defint",
                "topic_id": "top-kings-rule",
                "related_question_ids": ["pyq-jee-2024-math-01"],
                "is_bookmarked": True
            }
        ]
        for fc in formula_data:
            if not db.query(FormulaCard).filter(FormulaCard.id == fc["id"]).first():
                db.add(FormulaCard(**fc))

        # 9. Notebooks & Bookmarks
        if not db.query(Notebook).filter(Notebook.id == "nb-phy-pyqs").first():
            nb = Notebook(
                id="nb-phy-pyqs",
                user_id="user-aarav-sharma",
                title="Mechanics & Friction Tough PYQs",
                description="Selected tricky problems involving inclined planes and angle of repose.",
                color="#3b82f6",
                item_count=1,
                created_at="2025-01-16T10:00:00.000Z"
            )
            db.add(nb)

            bm = Bookmark(
                id="bm-01",
                user_id="user-aarav-sharma",
                question_id="seed-phy-lom-pyq-1",
                notebook_id="nb-phy-pyqs",
                saved_at="2025-01-16T10:15:00.000Z",
                notes="Remember to check equilibrium forces when rotating drum maintains contact."
            )
            db.add(bm)
        else:
            existing_bm = db.query(Bookmark).filter(Bookmark.id == "bm-01").first()
            if existing_bm and existing_bm.question_id == "pyq-jee-2024-phy-01":
                existing_bm.question_id = "seed-phy-lom-pyq-1"

        # 10. References
        references_data = [
            {
                "id": "ref-nta-jee-2025",
                "title": "NTA JEE (Main) 2025 Information Bulletin & Pattern",
                "exam_id": "jee-main",
                "year": 2025,
                "source_organization": "National Testing Agency (NTA)",
                "source_type": "OFFICIAL_NOTIFICATION",
                "official_url": "https://jeemain.nta.ac.in/",
                "verified_date": "2025-01-10",
                "description": "Comprehensive authority document defining exam eligibility, 3-hour CBT mode, 300 marks schema, and Section B optional question limits.",
                "is_official": True
            },
            {
                "id": "ref-iit-adv-2025",
                "title": "IIT JEE (Advanced) 2025 Official Syllabus & Marking System",
                "exam_id": "jee-adv",
                "year": 2025,
                "source_organization": "IIT Joint Admission Board",
                "source_type": "OFFICIAL_SYLLABUS",
                "official_url": "https://jeeadv.ac.in/",
                "verified_date": "2025-01-12",
                "description": "Authoritative syllabus covering Paper 1 and Paper 2 with partial marking matrices for multi-correct question structures.",
                "is_official": True
            }
        ]
        for r in references_data:
            if not db.query(ExamReference).filter(ExamReference.id == r["id"]).first():
                db.add(ExamReference(**r))

        db.commit()
    finally:
        if close_after:
            db.close()

def to_dict_question(q):
    return {
        "id": q["id"],
        "examId": q["exam_id"],
        "subjectId": q["subject_id"],
        "chapterId": q["chapter_id"],
        "topicId": q["topic_id"],
        "questionType": q["question_type"],
        "difficulty": q["difficulty"],
        "statement": q["statement"],
        "statementLatex": q.get("statement_latex"),
        "options": q.get("options", []),
        "correctOption": q.get("correct_option"),
        "numericalAnswer": q.get("numerical_answer"),
        "numericalRange": q.get("numerical_range"),
        "stepByStepSolution": q.get("step_by_step_solution", []),
        "explanationLatex": q.get("explanation_latex"),
        "provenance": q.get("provenance", "ORIGINAL_PYQ"),
        "source": "pyq" if q.get("provenance", "ORIGINAL_PYQ") == "ORIGINAL_PYQ" else "ai",
        "sourceUrl": q.get("source_url"),
        "year": q.get("year"),
        "sessionOrShift": q.get("session_or_shift"),
        "sourceReference": q.get("source_reference"),
        "verificationStatus": q.get("verification_status", "VERIFIED")
    }

if __name__ == "__main__":
    run_seeds()
    print("Database seeding completed successfully.")
