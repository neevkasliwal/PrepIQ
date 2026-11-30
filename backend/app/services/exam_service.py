from typing import List, Optional
from sqlalchemy.orm import Session
from backend.app.models.entities import Exam, Subject, Chapter, Topic
from backend.app.schemas.entities import ExamConfigurationSchema, SubjectSchema, ChapterSchema, TopicSchema

def get_all_exams(db: Session) -> List[ExamConfigurationSchema]:
    exams = db.query(Exam).all()
    results = []
    for e in exams:
        results.append(ExamConfigurationSchema(
            id=e.id,
            name=e.name,
            abbreviation=e.abbreviation,
            currentYear=e.current_year,
            conductingAuthority=e.conducting_authority,
            durationMinutes=e.duration_minutes,
            totalMarks=e.total_marks,
            totalQuestions=e.total_questions,
            allowsSectionSwitching=e.allows_section_switching,
            numericalTolerance=e.numerical_tolerance,
            isVerifiedPattern=e.is_verified_pattern,
            availableYears=e.available_years or [],
            instructions=e.instructions or [],
            subjects=e.subjects_config or []
        ))
    return results

def get_exam_config(db: Session, exam_id: str) -> Optional[ExamConfigurationSchema]:
    e = db.query(Exam).filter(Exam.id == exam_id).first()
    if not e:
        # Default fallback to jee-main if exam not found
        e = db.query(Exam).filter(Exam.id == "jee-main").first()
    if not e:
        return None
    return ExamConfigurationSchema(
        id=e.id,
        name=e.name,
        abbreviation=e.abbreviation,
        currentYear=e.current_year,
        conductingAuthority=e.conducting_authority,
        durationMinutes=e.duration_minutes,
        totalMarks=e.total_marks,
        totalQuestions=e.total_questions,
        allowsSectionSwitching=e.allows_section_switching,
        numericalTolerance=e.numerical_tolerance,
        isVerifiedPattern=e.is_verified_pattern,
        availableYears=e.available_years or [],
        instructions=e.instructions or [],
        subjects=e.subjects_config or []
    )

def get_subjects_by_exam(db: Session, exam_id: str) -> List[SubjectSchema]:
    subjects = db.query(Subject).filter(
        (Subject.exam_id == exam_id) |
        ((exam_id == "jee-adv") & (Subject.exam_id == "jee-main"))
    ).all()
    return [
        SubjectSchema(
            id=s.id,
            examId=s.exam_id,
            name=s.name,
            slug=s.slug,
            color=s.color,
            iconName=s.icon_name
        )
        for s in subjects
    ]

def get_chapters(db: Session, subject_id: Optional[str] = None, exam_id: Optional[str] = None) -> List[ChapterSchema]:
    query = db.query(Chapter)
    if subject_id and subject_id != "ALL":
        query = query.filter(Chapter.subject_id == subject_id)
    if exam_id and exam_id != "ALL":
        query = query.filter(
            (Chapter.exam_id == exam_id) |
            ((exam_id == "jee-adv") & (Chapter.exam_id == "jee-main"))
        )
    chapters = query.order_by(Chapter.order).all()
    return [
        ChapterSchema(
            id=c.id,
            subjectId=c.subject_id,
            examId=c.exam_id,
            name=c.name,
            order=c.order,
            totalPYQs=c.total_pyqs,
            averageWeightagePercent=c.average_weightage_percent
        )
        for c in chapters
    ]

def get_topics_by_chapter(db: Session, chapter_id: Optional[str] = None) -> List[TopicSchema]:
    query = db.query(Topic)
    if chapter_id and chapter_id != "ALL":
        query = query.filter(Topic.chapter_id == chapter_id)
    topics = query.all()
    return [
        TopicSchema(
            id=t.id,
            chapterId=t.chapter_id,
            name=t.name,
            importance=t.importance
        )
        for t in topics
    ]
