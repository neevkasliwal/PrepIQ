from typing import Dict, Any, Tuple
from backend.app.schemas.entities import QuestionItemSchema, QuestionResponseSchema

# Official examination marking rules
EXAM_MARKING_RULES = {
    "jee-main": {"positive": 4.0, "negative": 1.0, "tolerance": 0.05},
    "jee-adv": {"positive": 4.0, "negative": 1.0, "tolerance": 0.05},
    "comedk": {"positive": 1.0, "negative": 0.0, "tolerance": 0.01},
    "mht-cet": {"positive": 1.0, "negative": 0.0, "tolerance": 0.01},  # Math is +2 handled sectionally
    "gate": {"positive": 2.0, "negative": 0.66, "tolerance": 0.05},
    "neet": {"positive": 4.0, "negative": 1.0, "tolerance": 0.01}
}

def evaluate_single_response(
    exam_id: str,
    subject_id: str,
    question: Dict[str, Any],
    response: QuestionResponseSchema
) -> Tuple[bool, float]:
    """
    Evaluates a student's response against the question answer key and examination rules.
    Returns (is_correct, score_awarded).
    """
    rule = EXAM_MARKING_RULES.get(exam_id, {"positive": 4.0, "negative": 1.0, "tolerance": 0.05})
    positive_mark = rule["positive"]
    negative_mark = rule["negative"]

    # Special rule: MHT-CET Math awards +2
    if exam_id == "mht-cet" and (subject_id == "sub-math" or "math" in subject_id):
        positive_mark = 2.0

    # If unattempted
    if response.selectedOption is None and not response.numericalInput and not response.selectedOptions:
        return False, 0.0

    q_type = question.get("questionType", "SINGLE_CORRECT")

    if q_type == "NUMERICAL":
        try:
            student_val = float(response.numericalInput)
            expected_val = float(question.get("numericalAnswer", 0.0))
            tolerance = rule.get("tolerance", 0.05)
            is_correct = abs(student_val - expected_val) <= tolerance
        except (ValueError, TypeError):
            is_correct = False
    elif q_type == "MULTIPLE_CORRECT":
        # MSQ
        correct_set = set(question.get("correctOptions") or [])
        student_set = set(response.selectedOptions or [])
        is_correct = (correct_set == student_set) and len(correct_set) > 0
    else:
        # SINGLE_CORRECT
        correct_opt = question.get("correctOption")
        is_correct = (response.selectedOption == correct_opt)

    score_awarded = positive_mark if is_correct else -negative_mark
    return is_correct, score_awarded
