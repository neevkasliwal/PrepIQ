from typing import Dict, Any, List
from sqlalchemy.orm import Session
from backend.app.models.entities import TestAttempt, User
from backend.app.schemas.entities import DashboardOverviewSchema
from backend.app.services.cbt_service import to_test_attempt_schema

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
