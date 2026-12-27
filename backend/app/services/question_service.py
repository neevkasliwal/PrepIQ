"""
Grounded AI Question Generation & Evaluation Service.

Eliminates all hardcoded question templates and random placeholder fallbacks.
Combines:
1. Uploaded PDF Retrieval-Augmented Generation (Mode A: Material-Based + Mode B: AI-Generated).
2. PYQ-grounded AI variation synthesis (`Qwen/Qwen2.5-1.5B-Instruct`).
3. Relational persistence in `generated_questions`, `question_options`, `question_attempts`, and `questions`.
4. Strict user isolation and cross-examination subject compatibility enforcement.
"""

import re
import uuid
from typing import List, Optional

from fastapi import HTTPException
from sqlalchemy import or_
from sqlalchemy.orm import Session

from backend.app.core.exam_profiles import (
    CANONICAL_SUBJECTS,
    EXAM_PROFILES,
    get_exam_subject_id,
    is_subject_compatible_with_exam,
    resolve_canonical_subject,
)
from backend.app.models.entities import (
    Chapter,
    Document,
    DocumentChunk,
    GeneratedQuestion,
    Question,
    QuestionAttempt,
    QuestionOption,
)
from backend.app.schemas.entities import (
    QuestionAttemptResultSchema,
    QuestionAttemptSubmitRequest,
    QuestionGenerateRequest,
    QuestionItemSchema,
    QuestionOptionSchema,
    QuestionVariationRequest,
)
from backend.app.services.ai_mcq_engine import (
    _synthesize_batch_with_llm,
    generate_mcqs_from_document_rag,
)
from backend.app.services.document_service import get_document_for_generation


def normalize_question_text(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9\s]", " ", (text or "").lower())).strip()


def get_pyqs(
    db: Session,
    exam_id: str = "jee-main",
    subject_id: Optional[str] = None,
    chapter_id: Optional[str] = None,
    year: Optional[int] = None,
    difficulty: Optional[str] = None,
    search: Optional[str] = None,
) -> List[QuestionItemSchema]:
    query = db.query(Question).filter(Question.source == "pyq")

    if exam_id and exam_id != "ALL":
        query = query.filter(Question.exam_id == exam_id)
    if subject_id and subject_id != "ALL":
        query = query.filter(Question.subject_id == subject_id)
    if chapter_id and chapter_id != "ALL":
        query = query.filter(Question.chapter_id == chapter_id)
    if year:
        query = query.filter(Question.year == year)
    if difficulty and difficulty != "ALL":
        query = query.filter(Question.difficulty == difficulty)
    if search and search.strip():
        term = f"%{search.strip().lower()}%"
        query = query.filter(
            or_(
                Question.statement.ilike(term),
                Question.source_reference.ilike(term),
            )
        )

    return [to_question_schema(q) for q in query.all()]


def get_questions(
    db: Session,
    exam_id: Optional[str] = None,
    subject_id: Optional[str] = None,
    chapter_id: Optional[str] = None,
    source: Optional[str] = None,
    document_id: Optional[str] = None,
    source_type: Optional[str] = None,
    user_id: Optional[str] = None,
) -> List[QuestionItemSchema]:
    # User-isolated generated questions query when document_id, source_type, or source="ai" is requested
    if document_id or source_type or source == "ai":
        gq_query = db.query(GeneratedQuestion)
        if user_id:
            gq_query = gq_query.filter(GeneratedQuestion.user_id == user_id)
        if exam_id and exam_id != "ALL":
            gq_query = gq_query.filter(GeneratedQuestion.exam_id == exam_id)
        if subject_id and subject_id != "ALL":
            canon = resolve_canonical_subject(subject_id, exam_id if exam_id != "ALL" else None)
            if canon:
                gq_query = gq_query.filter(GeneratedQuestion.canonical_subject_id == canon)
            else:
                gq_query = gq_query.filter(GeneratedQuestion.subject_id == subject_id)
        if chapter_id and chapter_id != "ALL":
            gq_query = gq_query.filter(GeneratedQuestion.chapter_id == chapter_id)
        if document_id:
            gq_query = gq_query.filter(GeneratedQuestion.document_id == document_id)
        if source_type and source_type != "ALL":
            gq_query = gq_query.filter(GeneratedQuestion.source_type == source_type)

        gen_rows = gq_query.order_by(GeneratedQuestion.created_at.desc()).all()
        if gen_rows or document_id or source_type:
            return [_generated_to_question_schema(g) for g in gen_rows]

    # Unified question bank (PYQs + user's generated questions)
    query = db.query(Question)
    if exam_id and exam_id != "ALL":
        query = query.filter(Question.exam_id == exam_id)
    if subject_id and subject_id != "ALL":
        query = query.filter(Question.subject_id == subject_id)
    if chapter_id and chapter_id != "ALL":
        query = query.filter(Question.chapter_id == chapter_id)
    if source in ("pyq", "ai"):
        query = query.filter(Question.source == source)

    all_qs = query.order_by(Question.created_at.desc()).all()
    if user_id:
        # Exclude private generated questions belonging to other users
        other_user_q_ids = {
            r[0]
            for r in db.query(GeneratedQuestion.id).filter(GeneratedQuestion.user_id != user_id).all()
        }
        all_qs = [q for q in all_qs if q.id not in other_user_q_ids]

    return [to_question_schema(q) for q in all_qs]


def get_question_by_id(db: Session, question_id: str, user_id: Optional[str] = None) -> Optional[QuestionItemSchema]:
    gq = db.query(GeneratedQuestion).filter(GeneratedQuestion.id == question_id).first()
    if gq:
        if user_id and gq.user_id and gq.user_id != user_id:
            raise HTTPException(status_code=403, detail="Access denied to another user's generated question.")
        return _generated_to_question_schema(gq)
    q = db.query(Question).filter(Question.id == question_id).first()
    return to_question_schema(q) if q else None


def _persist_generated_mcqs(
    db: Session,
    items: List[dict],
    user_id: str,
    exam_id: str,
    subject_id: str,
    canonical_subject_id: str,
    document_id: Optional[str],
    chapter_id: Optional[str],
    chapter_name: str,
    topic_id: Optional[str],
    topic_name: Optional[str],
    difficulty: str,
    parent_pyq_id: Optional[str] = None,
) -> List[QuestionItemSchema]:
    labels = ["A", "B", "C", "D"]
    persisted_schemas: List[QuestionItemSchema] = []

    for item in items:
        q_id = f"gen-{uuid.uuid4().hex[:8]}"
        src_type = item.get("sourceType", "AI_GENERATED")
        chunk = item.get("chunk")
        src_page = getattr(chunk, "page_number", None) if chunk else None
        src_chunk_id = getattr(chunk, "id", None) if chunk else None
        resolved_chapter = chapter_name or (getattr(chunk, "chapter_title", None) if chunk else None) or CANONICAL_SUBJECTS.get(canonical_subject_id, {}).get("name", "Study Material")
        resolved_topic = item.get("topicName") or topic_name or (getattr(chunk, "topic_name", None) if chunk else None) or resolved_chapter
        src_ref = f"{src_type.replace('_', ' ').title()}" + (f" · Page {src_page}" if src_page else "")
        provenance = "DOCUMENT_BASED" if document_id else "GENERATED_SIMILAR"
        q_type = item.get("questionType", "SINGLE_CORRECT")
        corr_opt = item.get("correctOption", 0)
        corr_opts = item.get("correctOptions", [corr_opt])

        gq = GeneratedQuestion(
            id=q_id,
            user_id=user_id,
            exam_id=exam_id,
            subject_id=subject_id,
            canonical_subject_id=canonical_subject_id,
            document_id=document_id,
            chapter_id=chapter_id,
            chapter_name=resolved_chapter,
            topic_id=topic_id,
            topic_name=resolved_topic,
            question_type=q_type,
            difficulty=difficulty,
            statement=item["statement"],
            correct_option=corr_opt,
            correct_options=corr_opts,
            explanation=item["explanation"],
            source_type=src_type,
            source_reference=src_ref,
            source_page=src_page,
            source_chunk_id=src_chunk_id,
            validation_status="VERIFIED",
        )
        db.add(gq)

        option_schemas: List[QuestionOptionSchema] = []
        option_dicts: List[dict] = []
        for idx, opt_text in enumerate(item["options"]):
            is_corr = idx in corr_opts
            opt_id = f"opt-{uuid.uuid4().hex[:6]}"
            db.add(QuestionOption(
                id=opt_id,
                question_id=q_id,
                option_index=idx,
                label=labels[idx],
                text=opt_text,
                is_correct=is_corr,
            ))
            opt_schema = QuestionOptionSchema(
                id=opt_id,
                index=idx,
                label=labels[idx],
                text=opt_text,
                textLatex=opt_text if "$" in opt_text else None,
                isCorrect=is_corr,
            )
            option_schemas.append(opt_schema)
            option_dicts.append(opt_schema.model_dump())

        # Mirror into unified Question table for CBT Engine, Bookmarks & Weak Areas compatibility
        db.add(Question(
            id=q_id,
            exam_id=exam_id,
            subject_id=subject_id,
            chapter_id=chapter_id or f"chap-{canonical_subject_id}",
            topic_id=topic_id,
            question_type=q_type,
            difficulty=difficulty,
            statement=item["statement"],
            statement_latex=item["statement"],
            options=option_dicts,
            correct_option=corr_opt,
            correct_options=corr_opts,
            step_by_step_solution=item["explanation"],
            explanation_latex=item["explanation"][0] if item["explanation"] else None,
            provenance=provenance,
            source="ai",
            parent_pyq_id=parent_pyq_id,
            source_document_id=document_id,
            source_page=src_page,
            source_reference=src_ref,
            verification_status="VERIFIED",
        ))

        persisted_schemas.append(QuestionItemSchema(
            id=q_id,
            examId=exam_id,
            subjectId=subject_id,
            chapterId=chapter_id or f"chap-{canonical_subject_id}",
            topicId=topic_id,
            questionType=q_type,
            difficulty=difficulty,
            statement=item["statement"],
            statementLatex=item["statement"],
            options=option_schemas,
            correctOption=corr_opt,
            correctOptions=corr_opts,
            stepByStepSolution=item["explanation"],
            explanationLatex=item["explanation"][0] if item["explanation"] else None,
            provenance=provenance,
            source="ai",
            parentPyqId=parent_pyq_id,
            sourceDocumentId=document_id,
            sourcePage=src_page,
            sourceReference=src_ref,
            verificationStatus="VERIFIED",
            sourceType=src_type,
            canonicalSubjectId=canonical_subject_id,
            chapterName=resolved_chapter,
            topicName=resolved_topic,
            sourceChunkId=src_chunk_id,
        ))

    db.commit()
    return persisted_schemas


def generate_grounded_questions(
    db: Session,
    req: QuestionGenerateRequest,
    user_id: str = "user-aarav-sharma",
) -> List[QuestionItemSchema]:
    """
    Central AI + RAG Question Generation entry point.
    Validates examination compatibility, document ownership, and uses real AI inference.
    """
    if req.examId not in EXAM_PROFILES:
        raise HTTPException(status_code=400, detail=f"Unsupported examination '{req.examId}'.")

    profile = EXAM_PROFILES[req.examId]
    q_type = (req.questionType or profile["default_mcq_format"]).upper()
    if q_type not in profile["supported_mcq_formats"]:
        raise HTTPException(
            status_code=400,
            detail=f"{profile['abbreviation']} supports {', '.join(profile['supported_mcq_formats'])} MCQs only (not {q_type}).",
        )

    canon_subj = resolve_canonical_subject(req.subjectId, req.examId)
    if req.sourceDocumentId:
        # Strict document validation (ownership, COMPLETED status, exam + subject compatibility)
        doc = get_document_for_generation(
            db=db,
            doc_id=req.sourceDocumentId,
            user_id=user_id,
            exam_id=req.examId,
            subject_id=req.subjectId,
        )
        canon_subj = doc.canonical_subject_id or canon_subj or "physics"
        resolved_subj_id = get_exam_subject_id(canon_subj, req.examId) or req.subjectId

        existing_stmts = [
            r[0]
            for r in db.query(GeneratedQuestion.statement)
            .filter(GeneratedQuestion.document_id == doc.id, GeneratedQuestion.user_id == user_id)
            .all()
        ]

        try:
            raw_items = generate_mcqs_from_document_rag(
                db=db,
                doc=doc,
                exam_id=req.examId,
                canonical_subject_id=canon_subj,
                difficulty=req.difficulty or "MEDIUM",
                question_source=req.questionSource or "BOTH",
                question_type=q_type,
                chapter_name=req.chapterName,
                topic_name=req.topicName,
                count=req.count,
                existing_statements=existing_stmts,
            )
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))

        return _persist_generated_mcqs(
            db=db,
            items=raw_items,
            user_id=user_id,
            exam_id=req.examId,
            subject_id=resolved_subj_id,
            canonical_subject_id=canon_subj,
            document_id=doc.id,
            chapter_id=req.chapterId,
            chapter_name=req.chapterName or doc.title,
            topic_id=req.topicId,
            topic_name=req.topicName,
            difficulty=req.difficulty or "MEDIUM",
        )

    # No explicit document passed: check subject compatibility with selected exam
    if canon_subj and not is_subject_compatible_with_exam(canon_subj, req.examId):
        subj_name = CANONICAL_SUBJECTS.get(canon_subj, {}).get("name", req.subjectId)
        raise HTTPException(
            status_code=400,
            detail=f"{subj_name} is not part of the {profile['abbreviation']} examination.",
        )
    canon_subj = canon_subj or profile["supported_canonical_subjects"][0]
    resolved_subj_id = get_exam_subject_id(canon_subj, req.examId) or req.subjectId

    # 1. If the user already uploaded a compatible completed PDF for this subject, use it automatically!
    compatible_doc = (
        db.query(Document)
        .filter(
            Document.user_id == user_id,
            Document.canonical_subject_id == canon_subj,
            Document.status == "COMPLETED",
        )
        .order_by(Document.uploaded_at.desc())
        .first()
    )
    if compatible_doc and db.query(DocumentChunk).filter(DocumentChunk.document_id == compatible_doc.id).count() > 0:
        existing_stmts = [
            r[0]
            for r in db.query(GeneratedQuestion.statement)
            .filter(GeneratedQuestion.document_id == compatible_doc.id, GeneratedQuestion.user_id == user_id)
            .all()
        ]
        try:
            raw_items = generate_mcqs_from_document_rag(
                db=db,
                doc=compatible_doc,
                exam_id=req.examId,
                canonical_subject_id=canon_subj,
                difficulty=req.difficulty or "MEDIUM",
                question_source=req.questionSource or "BOTH",
                question_type=q_type,
                chapter_name=req.chapterName,
                topic_name=req.topicName,
                count=req.count,
                existing_statements=existing_stmts,
            )
            return _persist_generated_mcqs(
                db=db,
                items=raw_items,
                user_id=user_id,
                exam_id=req.examId,
                subject_id=resolved_subj_id,
                canonical_subject_id=canon_subj,
                document_id=compatible_doc.id,
                chapter_id=req.chapterId,
                chapter_name=req.chapterName or compatible_doc.title,
                topic_id=req.topicId,
                topic_name=req.topicName,
                difficulty=req.difficulty or "MEDIUM",
            )
        except ValueError:
            pass

    # 2. Ground LLM synthesis on parent PYQ or stored chapter PYQs (never hardcoded templates)
    chapter = db.query(Chapter).filter(Chapter.id == req.chapterId).first() if req.chapterId else None
    chapter_name = req.chapterName or (chapter.name if chapter else "Core Syllabus")
    topic_name = req.topicName or ""

    ref_chunks: List[DocumentChunk] = []
    if req.parentPyqId:
        parent_q = db.query(Question).filter(Question.id == req.parentPyqId).first()
        if parent_q:
            sol_text = " ".join(parent_q.step_by_step_solution or [])
            ref_chunks.append(DocumentChunk(
                id=f"pyqref-{parent_q.id}",
                document_id="pyq-reference",
                canonical_subject_id=canon_subj,
                chapter_title=chapter_name,
                topic_name=topic_name or chapter_name,
                page_number=1,
                chunk_index=0,
                text=f"Reference Problem: {parent_q.statement}\nSolution Principles: {sol_text}",
            ))
    if not ref_chunks and req.chapterId:
        chapter_pyqs = (
            db.query(Question)
            .filter(Question.chapter_id == req.chapterId, Question.source == "pyq")
            .limit(4)
            .all()
        )
        for idx, pq in enumerate(chapter_pyqs):
            ref_chunks.append(DocumentChunk(
                id=f"pyqref-{pq.id}",
                document_id="pyq-reference",
                canonical_subject_id=canon_subj,
                chapter_title=chapter_name,
                topic_name=topic_name or chapter_name,
                page_number=idx + 1,
                chunk_index=idx,
                text=f"Reference PYQ: {pq.statement}\nKey Concepts: {' '.join(pq.step_by_step_solution or [])}",
            ))

    if not ref_chunks:
        raise HTTPException(
            status_code=400,
            detail="Please upload and select a processed PDF study material for this subject to generate grounded AI MCQs.",
        )

    existing_stmts = [
        r[0]
        for r in db.query(Question.statement).filter(Question.chapter_id == (req.chapterId or "")).all()
    ]
    try:
        items = _synthesize_batch_with_llm(
            exam_id=req.examId,
            canonical_subject_id=canon_subj,
            chunks=ref_chunks,
            mode_tag="AI_GENERATED",
            difficulty=req.difficulty or "MEDIUM",
            question_type=q_type,
            chapter_name=chapter_name,
            topic_name=topic_name,
            needed=max(1, min(req.count, 25)),
            existing_norms=[normalize_question_text(s) for s in existing_stmts if s],
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    if not items:
        raise HTTPException(
            status_code=400,
            detail="AI generation could not validate enough grounded MCQs. Upload a relevant PDF in My Library and try again.",
        )

    return _persist_generated_mcqs(
        db=db,
        items=items,
        user_id=user_id,
        exam_id=req.examId,
        subject_id=resolved_subj_id,
        canonical_subject_id=canon_subj,
        document_id=None,
        chapter_id=req.chapterId,
        chapter_name=chapter_name,
        topic_id=req.topicId,
        topic_name=topic_name,
        difficulty=req.difficulty or "MEDIUM",
        parent_pyq_id=req.parentPyqId,
    )


def generate_variations(
    db: Session,
    question_id: str,
    req: QuestionVariationRequest,
    user_id: str = "user-aarav-sharma",
) -> List[QuestionItemSchema]:
    parent = db.query(Question).filter(Question.id == question_id).first()
    if not parent:
        raise HTTPException(status_code=404, detail="Parent question not found.")

    gen_req = QuestionGenerateRequest(
        examId=parent.exam_id,
        subjectId=parent.subject_id,
        chapterId=parent.chapter_id,
        topicId=parent.topic_id,
        difficulty=parent.difficulty,
        questionSource="AI_GENERATED",
        questionType=parent.question_type or "SINGLE_CORRECT",
        count=req.count,
        sourceDocumentId=parent.source_document_id,
        parentPyqId=parent.id,
        generationMode="SIMILAR_PYQ",
    )
    return generate_grounded_questions(db, gen_req, user_id=user_id)


def submit_question_attempt(
    db: Session,
    question_id: str,
    user_id: str,
    req: QuestionAttemptSubmitRequest,
) -> QuestionAttemptResultSchema:
    gq = db.query(GeneratedQuestion).filter(GeneratedQuestion.id == question_id).first()
    if gq:
        if gq.user_id and gq.user_id != user_id:
            raise HTTPException(status_code=403, detail="Access denied to another user's private question.")
        correct_opts = sorted(gq.correct_options or ([gq.correct_option] if gq.correct_option is not None else []))
        if gq.question_type == "MULTIPLE_CORRECT":
            chosen = sorted(set(req.selectedOptions or []))
            is_correct = bool(chosen) and chosen == correct_opts
        else:
            is_correct = req.selectedOption is not None and req.selectedOption in correct_opts

        db.add(QuestionAttempt(
            user_id=user_id,
            question_id=gq.id,
            exam_id=req.examId,
            selected_option=req.selectedOption,
            selected_options=req.selectedOptions or [],
            is_correct=is_correct,
        ))
        db.commit()
        return QuestionAttemptResultSchema(
            questionId=gq.id,
            isCorrect=is_correct,
            correctOption=gq.correct_option,
            correctOptions=correct_opts,
            explanation=gq.explanation or [],
        )

    q = db.query(Question).filter(Question.id == question_id).first()
    if not q:
        raise HTTPException(status_code=404, detail="Question not found.")
    correct_opts = sorted(q.correct_options or ([q.correct_option] if q.correct_option is not None else []))
    is_correct = req.selectedOption is not None and req.selectedOption in correct_opts
    return QuestionAttemptResultSchema(
        questionId=q.id,
        isCorrect=is_correct,
        correctOption=q.correct_option,
        correctOptions=correct_opts,
        explanation=q.step_by_step_solution or [],
    )


def _generated_to_question_schema(g: GeneratedQuestion) -> QuestionItemSchema:
    opts = sorted(g.options_rel or [], key=lambda o: o.option_index)
    option_schemas = [
        QuestionOptionSchema(
            id=o.id,
            index=o.option_index,
            label=o.label,
            text=o.text,
            textLatex=o.text if "$" in o.text else None,
            isCorrect=o.is_correct,
        )
        for o in opts
    ]
    return QuestionItemSchema(
        id=g.id,
        examId=g.exam_id,
        subjectId=g.subject_id,
        chapterId=g.chapter_id or f"chap-{g.canonical_subject_id}",
        topicId=g.topic_id,
        questionType=g.question_type or "SINGLE_CORRECT",
        difficulty=g.difficulty or "MEDIUM",
        statement=g.statement,
        statementLatex=g.statement,
        options=option_schemas,
        correctOption=g.correct_option,
        correctOptions=g.correct_options or [],
        stepByStepSolution=g.explanation or [],
        explanationLatex=(g.explanation or [None])[0],
        provenance="DOCUMENT_BASED" if g.document_id else "GENERATED_SIMILAR",
        source="ai",
        sourceDocumentId=g.document_id,
        sourcePage=g.source_page,
        sourceReference=g.source_reference,
        verificationStatus=g.validation_status or "VERIFIED",
        sourceType=g.source_type,
        canonicalSubjectId=g.canonical_subject_id,
        chapterName=g.chapter_name,
        topicName=g.topic_name,
        sourceChunkId=g.source_chunk_id,
    )


def to_question_schema(q: Question) -> QuestionItemSchema:
    options_list = None
    if q.options:
        options_list = [
            QuestionOptionSchema(
                id=o.get("id", f"opt-{i}"),
                index=o.get("index", i),
                label=o.get("label", chr(65 + i)),
                text=o.get("text", ""),
                textLatex=o.get("textLatex"),
                isCorrect=o.get("isCorrect"),
            )
            for i, o in enumerate(q.options)
        ]

    return QuestionItemSchema(
        id=q.id,
        examId=q.exam_id,
        subjectId=q.subject_id,
        chapterId=q.chapter_id,
        topicId=q.topic_id,
        questionType=q.question_type or "SINGLE_CORRECT",
        difficulty=q.difficulty or "MEDIUM",
        statement=q.statement,
        statementLatex=q.statement_latex,
        options=options_list,
        correctOption=q.correct_option,
        correctOptions=q.correct_options,
        numericalAnswer=q.numerical_answer,
        numericalRange=q.numerical_range,
        stepByStepSolution=q.step_by_step_solution or [],
        explanationLatex=q.explanation_latex,
        provenance=q.provenance or "ORIGINAL_PYQ",
        source="pyq" if (getattr(q, "source", None) == "pyq" or (not getattr(q, "source", None) and q.provenance == "ORIGINAL_PYQ")) else "ai",
        sourceUrl=getattr(q, "source_url", None),
        parentPyqId=q.parent_pyq_id,
        sourceDocumentId=q.source_document_id,
        sourcePage=q.source_page,
        year=q.year,
        sessionOrShift=q.session_or_shift,
        sourcePaperName=q.source_paper_name,
        sourceReference=q.source_reference,
        answerKeyReference=q.answer_key_reference,
        verificationStatus=q.verification_status or "VERIFIED",
        bookmarked=q.bookmarked,
        isDemonstrationSample=q.is_demonstration_sample,
    )
