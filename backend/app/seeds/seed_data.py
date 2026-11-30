from sqlalchemy.orm import Session
from datetime import datetime, timezone
from backend.app.core.database import SessionLocal, engine, Base
from backend.app.core.security import get_password_hash
from backend.app.models.entities import (
    User, Exam, Subject, Chapter, Topic, Question, Test, TestAttempt,
    FormulaCard, Notebook, Bookmark, ExamReference, Document
)

def run_seeds(db: Session = None):
    close_after = False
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

        # 3. Subjects
        subjects_data = [
            {"id": "sub-phy", "exam_id": "jee-main", "name": "Physics", "slug": "physics", "color": "#3b82f6", "icon_name": "Atom"},
            {"id": "sub-chem", "exam_id": "jee-main", "name": "Chemistry", "slug": "chemistry", "color": "#10b981", "icon_name": "FlaskConical"},
            {"id": "sub-math", "exam_id": "jee-main", "name": "Mathematics", "slug": "mathematics", "color": "#f59e0b", "icon_name": "Sigma"},
            {"id": "sub-bio", "exam_id": "neet", "name": "Biology & Zoology", "slug": "biology", "color": "#ec4899", "icon_name": "Dna"},
            {"id": "sub-gate-cs", "exam_id": "gate", "name": "Computer Science & IT", "slug": "cs-it", "color": "#8b5cf6", "icon_name": "Binary"}
        ]
        for s in subjects_data:
            if not db.query(Subject).filter(Subject.id == s["id"]).first():
                db.add(Subject(**s))

        # 4. Chapters
        chapters_data = [
            {"id": "chap-kinematics", "subject_id": "sub-phy", "exam_id": "jee-main", "name": "Kinematics & Vectors", "order": 1, "total_pyqs": 42, "average_weightage_percent": 6.5},
            {"id": "chap-lom", "subject_id": "sub-phy", "exam_id": "jee-main", "name": "Laws of Motion & Friction", "order": 2, "total_pyqs": 58, "average_weightage_percent": 8.0},
            {"id": "chap-rot", "subject_id": "sub-phy", "exam_id": "jee-main", "name": "Rotational Mechanics", "order": 3, "total_pyqs": 64, "average_weightage_percent": 9.5},
            {"id": "chap-thermo", "subject_id": "sub-chem", "exam_id": "jee-main", "name": "Chemical Thermodynamics", "order": 1, "total_pyqs": 51, "average_weightage_percent": 7.5},
            {"id": "chap-equil", "subject_id": "sub-chem", "exam_id": "jee-main", "name": "Chemical & Ionic Equilibrium", "order": 2, "total_pyqs": 48, "average_weightage_percent": 7.0},
            {"id": "chap-defint", "subject_id": "sub-math", "exam_id": "jee-main", "name": "Definite Integrals & Differential Equations", "order": 1, "total_pyqs": 72, "average_weightage_percent": 11.0},
            {"id": "chap-matrices", "subject_id": "sub-math", "exam_id": "jee-main", "name": "Matrices & Determinants", "order": 2, "total_pyqs": 44, "average_weightage_percent": 6.5}
        ]
        for c in chapters_data:
            if not db.query(Chapter).filter(Chapter.id == c["id"]).first():
                db.add(Chapter(**c))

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

        for q in questions_data:
            if not db.query(Question).filter(Question.id == q["id"]).first():
                db.add(Question(**q))

        # 6. Default Mock Tests
        mock_questions = [
            to_dict_question(q) for q in questions_data
        ]
        test_data = [
            {
                "id": "test-jee-2024-s1",
                "title": "NTA JEE Main 2024 (27 Jan Shift 1) Official Paper",
                "exam_id": "jee-main",
                "test_type": "PYQ_PAPER",
                "duration_minutes": 180,
                "total_marks": 300,
                "questions": mock_questions,
                "subject_ids": ["sub-phy", "sub-chem", "sub-math"],
                "chapter_ids": ["chap-lom", "chap-defint", "chap-thermo"],
                "description": "Official NTA question paper replay under authentic CBT conditions with sectional navigation and marking rules.",
                "created_at": "2024-11-20T10:00:00.000Z",
                "is_default_mock": True
            },
            {
                "id": "test-jee-2024-s2",
                "title": "NTA JEE Main 2024 (29 Jan Shift 2) Official Paper",
                "exam_id": "jee-main",
                "test_type": "PYQ_PAPER",
                "duration_minutes": 180,
                "total_marks": 300,
                "questions": mock_questions,
                "subject_ids": ["sub-phy", "sub-chem", "sub-math"],
                "chapter_ids": ["chap-lom", "chap-defint", "chap-thermo"],
                "description": "Full-length genuine January session shift paper featuring calculus integration and thermodynamic cycles.",
                "created_at": "2024-11-21T10:00:00.000Z",
                "is_default_mock": True
            }
        ]
        for t in test_data:
            if not db.query(Test).filter(Test.id == t["id"]).first():
                db.add(Test(**t))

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
                question_id="pyq-jee-2024-phy-01",
                notebook_id="nb-phy-pyqs",
                saved_at="2025-01-16T10:15:00.000Z",
                notes="Remember to check tan theta < mu before setting normal force components."
            )
            db.add(bm)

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
        "year": q.get("year"),
        "sessionOrShift": q.get("session_or_shift"),
        "sourceReference": q.get("source_reference"),
        "verificationStatus": q.get("verification_status", "VERIFIED")
    }

if __name__ == "__main__":
    run_seeds()
    print("Database seeding completed successfully.")
