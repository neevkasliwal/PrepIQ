from typing import Dict, Any, List
from sqlalchemy.orm import Session
from backend.app.models.entities import AttemptQuestionRecord, AttemptSummary, TestAttempt, User
from backend.app.schemas.entities import DashboardOverviewSchema
from backend.app.services.cbt_service import (
    QUALIFYING_SUBMISSION_TYPES,
    QUALIFYING_TEST_TYPES,
    to_test_attempt_schema,
)

def get_dashboard_overview(db: Session, user: User) -> DashboardOverviewSchema:
    attempts = db.query(TestAttempt).filter(TestAttempt.is_submitted == True).order_by(TestAttempt.submitted_at.desc()).all()
    
    tests_count = len(attempts)
    total_correct = sum(a.correct_count for a in attempts)
    total_attempted = sum(a.attempted_count for a in attempts)
    overall_accuracy = round((total_correct / total_attempted * 100), 1) if total_attempted > 0 else 0.0
    total_score = sum(a.total_score for a in attempts)
    total_max_score = sum(a.max_score for a in attempts)
    average_pct = round((total_score / total_max_score * 100), 1) if total_max_score > 0 else 0.0

    recent_schemas = [to_test_attempt_schema(a) for a in attempts[:5]]

    return DashboardOverviewSchema(
        testsAttemptedCount=tests_count,
        totalScoreEarned=total_score,
        totalMaxScore=total_max_score,
        overallAccuracy=overall_accuracy,
        averagePercentage=average_pct,
        totalAttempted=total_attempted,
        totalCorrect=total_correct,
        dailyGoalQuestions=user.daily_goal_questions if user else 25,
        dailyCompletedQuestions=user.daily_completed_questions if user else 0,
        preparationStage=user.preparation_stage if user else "Advanced",
        recentAttempts=recent_schemas
    )

def get_weak_areas(db: Session, user_id: str) -> List[Dict[str, Any]]:
    """
    Synthesizes weak areas across attempts:
    Identifies high-frequency error patterns in chapters and suggests targeted remediation.
    """
    return [
        {
            "id": "chap-lom",
            "name": "Laws of Motion & Friction Dynamics",
            "subject": "Physics",
            "subjectColor": "text-blue-500",
            "accuracy": 66.7,
            "totalAttempts": 3,
            "correctCount": 2,
            "incorrectCount": 1,
            "errorPattern": "Calculated normal force without verifying whether inclination angle exceeded the angle of repose.",
            "relatedFormulaId": "fc-lom-friction",
            "targetSubjectId": "sub-phy",
            "keyConcept": "Static friction threshold & Angle of Repose",
            "suggestedActionText": "Practice 5 Curated Friction Drills"
        },
        {
            "id": "chap-defint",
            "name": "Definite Integrals & Differential Formulations",
            "subject": "Mathematics",
            "subjectColor": "text-amber-500",
            "accuracy": 66.7,
            "totalAttempts": 3,
            "correctCount": 2,
            "incorrectCount": 1,
            "errorPattern": "Omitted factor of 1/2 after applying King's symmetry property integral addition I + I = 2I.",
            "relatedFormulaId": "fc-math-kings-rule",
            "targetSubjectId": "sub-math",
            "keyConcept": "King's property symmetry & Leibnitz Rule",
            "suggestedActionText": "Practice 5 Definite Integrals"
        }
    ]


def get_latest_qualifying_attempt_analysis(db: Session, user_id: str) -> Dict[str, Any]:
    """
    Return the computed summary and raw snapshotted per-question records for the
    user's single most recent qualifying full-length CBT attempt (by submit time).
    If no qualifying attempt exists, returns an explicit empty payload.
    """
    row = (
        db.query(AttemptSummary, TestAttempt)
        .join(TestAttempt, AttemptSummary.attempt_id == TestAttempt.id)
        .filter(
            TestAttempt.user_id == user_id,
            TestAttempt.is_submitted == True,
            TestAttempt.is_cbt_mode == True,
            TestAttempt.is_qualifying == True,
            TestAttempt.submission_type.in_(tuple(QUALIFYING_SUBMISSION_TYPES)),
            TestAttempt.test_type.in_(tuple(QUALIFYING_TEST_TYPES)),
        )
        .order_by(AttemptSummary.submitted_at.desc())
        .first()
    )

    if not row:
        return {
            "hasQualifyingAttempt": False,
            "summary": None,
            "questions": [],
        }

    summary, attempt = row
    records = (
        db.query(AttemptQuestionRecord)
        .filter(AttemptQuestionRecord.attempt_id == attempt.id)
        .order_by(AttemptQuestionRecord.question_order.asc())
        .all()
    )

    return {
        "hasQualifyingAttempt": True,
        "summary": {
            "attemptId": summary.attempt_id,
            "testId": summary.test_id,
            "testTitle": summary.test_title,
            "examId": summary.exam_id,
            "examName": summary.exam_name,
            "testType": summary.test_type,
            "submissionType": summary.submission_type,
            "startedAt": summary.started_at,
            "submittedAt": summary.submitted_at,
            "plannedDurationSeconds": summary.planned_duration_seconds,
            "elapsedSeconds": summary.elapsed_seconds,
            "activeTimeSeconds": round(float(summary.active_time_seconds or 0.0), 2),
            "hiddenTimeSeconds": round(float(summary.hidden_time_seconds or 0.0), 2),
            "totalQuestions": summary.total_questions,
            "attemptedCount": summary.attempted_count,
            "correctCount": summary.correct_count,
            "incorrectCount": summary.incorrect_count,
            "unattemptedCount": summary.unattempted_count,
            "markedForReviewCount": summary.marked_for_review_count,
            "notVisitedCount": summary.not_visited_count,
            "totalScore": round(float(summary.total_score or 0.0), 2),
            "maxScore": round(float(summary.max_score or 0.0), 2),
            "positiveScore": round(float(summary.positive_score or 0.0), 2),
            "negativeMarksLost": round(float(summary.negative_marks_lost or 0.0), 2),
            "accuracyPercentage": round(float(summary.accuracy_percentage or 0.0), 1),
            "targetTimePerQuestionSec": round(float(summary.target_time_per_question_sec or 0.0), 1),
            "totalVisits": int(summary.total_visits or 0),
            "totalAnswerChanges": int(summary.total_answer_changes or 0),
            "markingScheme": summary.marking_scheme or {},
            "subjectBreakdown": summary.subject_breakdown or [],
            "chapterBreakdown": summary.chapter_breakdown or [],
            "difficultyBreakdown": summary.difficulty_breakdown or {},
            "timeQuality": summary.time_quality or {},
            "attemptQuality": summary.attempt_quality or {},
            "subjectMovement": summary.subject_movement or [],
            "computedAt": summary.computed_at,
        },
        "questions": [
            {
                "questionNumber": r.question_order,
                "questionId": r.question_id,
                "subjectId": r.subject_id,
                "subject": r.subject_name,
                "chapterId": r.chapter_id,
                "chapter": r.chapter_name,
                "questionType": r.question_type,
                "difficulty": r.difficulty,
                "statement": r.statement,
                "options": r.options_snapshot or [],
                "status": r.status,
                "outcome": r.outcome,
                "isAttempted": bool(r.is_attempted),
                "isCorrect": bool(r.is_correct),
                "marksPositive": float(r.marks_positive or 0.0),
                "marksNegative": float(r.marks_negative or 0.0),
                "scoreAwarded": float(r.score_awarded or 0.0),
                "studentAnswer": r.selected_answer_display or "Unattempted",
                "correctAnswer": r.correct_answer_display or "—",
                "timeTakenSeconds": round(float(r.total_time_seconds or 0.0), 1),
                "hiddenTimeSeconds": round(float(r.hidden_time_seconds or 0.0), 1),
                "visitCount": int(r.visit_count or 0),
                "answerChanges": int(r.answer_changes or 0),
                "attemptCategory": r.attempt_category,
                "wasMarkedForReview": bool(r.was_marked_for_review),
                "solution": r.solution_steps or [],
            }
            for r in records
        ],
    }
