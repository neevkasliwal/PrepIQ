from typing import List, Optional
from sqlalchemy.orm import Session

from backend.app.core.exam_profiles import (
    CANONICAL_SUBJECTS,
    EXAM_PROFILES,
    SUPPORTED_EXAM_IDS,
    get_exam_subject_id,
    resolve_canonical_subject,
)
from backend.app.models.entities import Chapter, Exam, Subject, Topic
from backend.app.schemas.entities import (
    ChapterSchema,
    ExamConfigurationSchema,
    SubjectSchema,
    TopicSchema,
)


def get_all_exams(db: Session) -> List[ExamConfigurationSchema]:
    exams = db.query(Exam).filter(Exam.id.in_(SUPPORTED_EXAM_IDS)).all()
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
            subjects=e.subjects_config or [],
        ))
    return results


def get_exam_config(db: Session, exam_id: str) -> Optional[ExamConfigurationSchema]:
    e = db.query(Exam).filter(Exam.id == exam_id).first()
    if not e:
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
        subjects=e.subjects_config or [],
    )


def get_subjects_by_exam(db: Session, exam_id: str) -> List[SubjectSchema]:
    if exam_id not in EXAM_PROFILES:
        return []
    profile = EXAM_PROFILES[exam_id]
    supported_order = profile["supported_canonical_subjects"]
    rows = (
        db.query(Subject)
        .filter(
            Subject.exam_id == exam_id,
            Subject.canonical_subject_id.in_(supported_order),
        )
        .all()
    )
    by_canon = {r.canonical_subject_id: r for r in rows}

    res: List[SubjectSchema] = []
    for canon_id in supported_order:
        s = by_canon.get(canon_id)
        if s:
            res.append(SubjectSchema(
                id=s.id,
                examId=s.exam_id,
                name=s.name,
                slug=s.slug,
                color=s.color,
                iconName=s.icon_name,
            ))
            continue
        meta = CANONICAL_SUBJECTS.get(canon_id)
        if not meta:
            continue
        sid = get_exam_subject_id(canon_id, exam_id) or canon_id
        res.append(SubjectSchema(
            id=sid,
            examId=exam_id,
            name=meta["name"],
            slug=meta["slug"],
            color=meta["color"],
            iconName=meta["icon_name"],
        ))
    return res


def get_chapters(db: Session, subject_id: Optional[str] = None, exam_id: Optional[str] = None) -> List[ChapterSchema]:
    query = db.query(Chapter)
    if subject_id and subject_id != "ALL":
        canon = resolve_canonical_subject(subject_id, exam_id if exam_id != "ALL" else None)
        matching_subject_ids = {subject_id}
        if canon and canon in CANONICAL_SUBJECTS:
            matching_subject_ids.update(CANONICAL_SUBJECTS[canon]["exam_subject_ids"].values())
        query = query.filter(Chapter.subject_id.in_(matching_subject_ids))
    elif exam_id and exam_id != "ALL":
        profile = EXAM_PROFILES.get(exam_id)
        if profile:
            allowed_sids = set()
            for canon in profile["supported_canonical_subjects"]:
                meta = CANONICAL_SUBJECTS.get(canon)
                if meta:
                    allowed_sids.update(meta["exam_subject_ids"].values())
            query = query.filter(Chapter.subject_id.in_(allowed_sids))

    chapters = query.order_by(Chapter.order).all()
    return [
        ChapterSchema(
            id=c.id,
            subjectId=subject_id if (subject_id and subject_id != "ALL") else c.subject_id,
            examId=exam_id if (exam_id and exam_id != "ALL") else c.exam_id,
            name=c.name,
            order=c.order,
            totalPYQs=c.total_pyqs,
            averageWeightagePercent=c.average_weightage_percent,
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
            importance=t.importance,
        )
        for t in topics
    ]
