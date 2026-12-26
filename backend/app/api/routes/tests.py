from typing import List, Optional
import uuid
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from backend.app.core.database import get_db
from backend.app.models.entities import Test, Question
from backend.app.schemas.entities import TestSchema, TestCreateRequest, QuestionItemSchema
from backend.app.services.question_service import to_question_schema

router = APIRouter(prefix="/tests", tags=["Tests & Catalog"])

@router.get("", response_model=List[TestSchema])
def list_tests(examId: Optional[str] = None, db: Session = Depends(get_db)):
    query = db.query(Test)
    if examId and examId != "ALL":
        query = query.filter(Test.exam_id == examId)
    tests = query.order_by(Test.created_at.desc()).all()
    
    results = []
    for t in tests:
        q_schemas = [
            QuestionItemSchema(**q) if isinstance(q, dict) else q
            for q in (t.questions or [])
        ]
        results.append(TestSchema(
            id=t.id,
            title=t.title,
            examId=t.exam_id,
            testType=t.test_type,
            durationMinutes=t.duration_minutes,
            totalMarks=t.total_marks,
            questions=q_schemas,
            subjectIds=t.subject_ids or [],
            chapterIds=t.chapter_ids or [],
            description=t.description or "",
            createdAt=t.created_at,
            isDefaultMock=t.is_default_mock
        ))
    return results

@router.get("/{test_id}", response_model=TestSchema)
def get_test(test_id: str, db: Session = Depends(get_db)):
    t = db.query(Test).filter(Test.id == test_id).first()
    if not t:
        raise HTTPException(status_code=404, detail="Test not found.")
    q_schemas = [
        QuestionItemSchema(**q) if isinstance(q, dict) else q
        for q in (t.questions or [])
    ]
    return TestSchema(
        id=t.id,
        title=t.title,
        examId=t.exam_id,
        testType=t.test_type,
        durationMinutes=t.duration_minutes,
        totalMarks=t.total_marks,
        questions=q_schemas,
        subjectIds=t.subject_ids or [],
        chapterIds=t.chapter_ids or [],
        description=t.description or "",
        createdAt=t.created_at,
        isDefaultMock=t.is_default_mock
    )

@router.post("", response_model=TestSchema, status_code=201)
def create_custom_test(req: TestCreateRequest, db: Session = Depends(get_db)):
    # Retrieve matching questions from DB
    q_query = db.query(Question).filter(Question.exam_id == req.examId)
    if req.chapterIds:
        q_query = q_query.filter(Question.chapter_id.in_(req.chapterIds))
    elif req.subjectIds:
        q_query = q_query.filter(Question.subject_id.in_(req.subjectIds))

    candidate_questions = q_query.limit(req.questionCount).all()
    
    # If fewer than needed, retrieve general questions for the exam
    if len(candidate_questions) < req.questionCount:
        more = db.query(Question).filter(Question.exam_id == req.examId).limit(req.questionCount - len(candidate_questions)).all()
        candidate_questions.extend(more)

    q_dicts = [to_question_schema(q).model_dump() for q in candidate_questions]

    test_id = f"test-{uuid.uuid4().hex[:8]}"
    now_str = datetime.now(timezone.utc).isoformat()
    
    test_entity = Test(
        id=test_id,
        title=req.title,
        exam_id=req.examId,
        test_type=req.testType,
        duration_minutes=req.durationMinutes,
        total_marks=req.totalMarks,
        questions=q_dicts,
        subject_ids=req.subjectIds,
        chapter_ids=req.chapterIds,
        description=f"Targeted drill containing {len(q_dicts)} questions",
        created_at=now_str,
        is_default_mock=False
    )
    db.add(test_entity)
    db.commit()
    db.refresh(test_entity)

    return TestSchema(
        id=test_entity.id,
        title=test_entity.title,
        examId=test_entity.exam_id,
        testType=test_entity.test_type,
        durationMinutes=test_entity.duration_minutes,
        totalMarks=test_entity.total_marks,
        questions=[QuestionItemSchema(**q) for q in q_dicts],
        subjectIds=test_entity.subject_ids or [],
        chapterIds=test_entity.chapter_ids or [],
        description=test_entity.description,
        createdAt=test_entity.created_at,
        isDefaultMock=False
    )
