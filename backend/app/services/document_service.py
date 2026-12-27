"""
Central Shared Document Management Service.

Implements:
- Single central document storage per user (no physical or DB duplication per exam).
- SHA-256 duplicate prevention per owning user.
- Canonical subject resolution + ExaminationSubjectMapping compatibility enforcement.
- Real PyMuPDF + RapidOCR text extraction, heading/topic segmentation, and RAG chunk indexing.
- Strict user isolation (`user_id` ownership enforced across list, detail, search, delete, and generate).
"""

import logging
import os
import uuid
from typing import Any, Dict, List, Optional

from fastapi import HTTPException, UploadFile
from sqlalchemy.orm import Session

from backend.app.core.config import settings
from backend.app.core.exam_profiles import (
    CANONICAL_SUBJECTS,
    EXAM_PROFILES,
    detect_canonical_subject_from_text,
    get_compatible_exams,
    get_exam_subject_id,
    is_subject_compatible_with_exam,
    resolve_canonical_subject,
)
from backend.app.models.entities import (
    Document,
    DocumentChapter,
    DocumentChunk,
    DocumentTopic,
    ExaminationSubjectMapping,
    local_now,
)
from backend.app.schemas.entities import (
    DocumentChunkSchema,
    ExtractedChapterSchema,
    ExtractedTopicSchema,
    UploadedDocumentSchema,
)
from backend.app.services.rag_service import (
    compute_sha256_bytes,
    extract_and_structure_pdf,
    retrieve_relevant_chunks,
    invalidate_chunk_cache,
)

logger = logging.getLogger(__name__)


def _allowed_canonical_subjects_for_exam(db: Session, exam_id: str) -> List[str]:
    rows = (
        db.query(ExaminationSubjectMapping.canonical_subject_id)
        .filter(
            ExaminationSubjectMapping.exam_id == exam_id,
            ExaminationSubjectMapping.is_supported == True,
        )
        .all()
    )
    if rows:
        return list({r[0] for r in rows})
    profile = EXAM_PROFILES.get(exam_id)
    return list(profile["supported_canonical_subjects"]) if profile else []


def upload_and_process_document(
    db: Session,
    file: UploadFile,
    exam_id: str,
    subject_id: Optional[str],
    user_id: str,
) -> UploadedDocumentSchema:
    if exam_id not in EXAM_PROFILES:
        raise HTTPException(status_code=400, detail=f"Unsupported examination '{exam_id}'.")

    filename = os.path.basename(file.filename or "study_material.pdf")
    if not filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF documents (.pdf) are supported.")

    contents = file.file.read()
    if not contents:
        raise HTTPException(status_code=400, detail="Uploaded PDF file is empty.")

    sha256_hash = compute_sha256_bytes(contents)

    # Prevent accidental duplicate upload for this user while updating compatibility metadata
    duplicate = (
        db.query(Document)
        .filter(
            Document.user_id == user_id,
            Document.sha256_hash == sha256_hash,
            Document.status == "COMPLETED",
        )
        .first()
    )
    if duplicate:
        return to_uploaded_document_schema(db, duplicate, active_exam_id=exam_id)

    # Validate explicit subject against target exam if supplied
    if subject_id and subject_id != "AUTO":
        explicit_canon = resolve_canonical_subject(subject_id, exam_id)
        if explicit_canon and not is_subject_compatible_with_exam(explicit_canon, exam_id):
            subj_name = CANONICAL_SUBJECTS.get(explicit_canon, {}).get("name", subject_id)
            exam_name = EXAM_PROFILES[exam_id]["abbreviation"]
            raise HTTPException(
                status_code=400,
                detail=f"{subj_name} is not part of the {exam_name} syllabus.",
            )

    doc_id = f"doc-{uuid.uuid4().hex[:8]}"
    clean_title = os.path.splitext(filename)[0].replace("_", " ").strip() or "Study Material"
    os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
    saved_path = os.path.join(settings.UPLOAD_DIR, f"{doc_id}_{filename}")

    file_size_bytes = len(contents)
    file_size_mb = f"{max(0.01, file_size_bytes / (1024 * 1024)):.2f} MB"
    if file_size_bytes < 1024 * 1024:
        file_size_mb = f"{max(1, file_size_bytes // 1024)} KB"

    with open(saved_path, "wb") as f:
        f.write(contents)

    # Create initial PROCESSING record so status transitions are explicitly tracked
    requested_canon = resolve_canonical_subject(subject_id, exam_id) if subject_id and subject_id != "AUTO" else None
    initial_canon = requested_canon or ("gate-pds" if exam_id == "gate" else "physics")

    doc_entity = Document(
        id=doc_id,
        user_id=user_id,
        title=clean_title,
        file_name=filename,
        file_path=saved_path,
        sha256_hash=sha256_hash,
        file_size=file_size_mb,
        file_size_bytes=file_size_bytes,
        uploaded_at=local_now().isoformat(),
        status="PROCESSING",
        processing_progress=25,
        exam_id=exam_id,
        subject_id=get_exam_subject_id(initial_canon, exam_id) or (subject_id or "sub-phy"),
        canonical_subject_id=initial_canon,
        compatible_exam_ids=get_compatible_exams(initial_canon),
        extracted_chapters=[],
        extracted_topics=[],
        page_count=0,
        ocr_used=False,
        source_notes="Processing PDF text, headings, and semantic index...",
        is_demo_sample=False,
    )
    db.add(doc_entity)
    db.commit()
    db.refresh(doc_entity)

    try:
        parsed = extract_and_structure_pdf(saved_path, clean_title)
        detected_canon = detect_canonical_subject_from_text(
            filename=filename,
            text_sample=parsed.get("sample_text", ""),
            requested_subject=requested_canon or subject_id,
            exam_id=exam_id,
        )
        compatible_exams = get_compatible_exams(detected_canon)
        mapped_subject_id = get_exam_subject_id(detected_canon, exam_id) or doc_entity.subject_id

        chapters_data = parsed["chapters"]
        topics_data = parsed["topics"]
        chunks_data = parsed["chunks"]

        # Persist relational chapters, topics, and RAG chunks
        for ch in chapters_data:
            db.add(DocumentChapter(
                id=ch["id"],
                document_id=doc_entity.id,
                order_index=ch["order_index"],
                title=ch["title"],
                topic_count=ch["topic_count"],
                key_concepts=ch["key_concepts"],
                page_start=ch["page_start"],
                page_end=ch["page_end"],
                estimated_questions=ch["estimated_questions"],
            ))

        for tp in topics_data:
            db.add(DocumentTopic(
                id=tp["id"],
                document_id=doc_entity.id,
                chapter_id=tp["chapter_id"],
                name=tp["name"],
                page_number=tp.get("page_number", 1),
            ))

        for chk in chunks_data:
            db.add(DocumentChunk(
                id=f"chk-{uuid.uuid4().hex[:10]}",
                document_id=doc_entity.id,
                user_id=user_id,
                canonical_subject_id=detected_canon,
                chapter_id=chk["chapter_id"],
                chapter_title=chk["chapter_title"],
                topic_id=chk["topic_id"],
                topic_name=chk["topic_name"],
                page_number=chk["page_number"],
                chunk_index=chk["chunk_index"],
                text=chk["text"],
                is_mcq_block=chk["is_mcq_block"],
                embedding=chk.get("embedding"),
            ))

        doc_entity.canonical_subject_id = detected_canon
        doc_entity.subject_id = mapped_subject_id
        doc_entity.compatible_exam_ids = compatible_exams
        doc_entity.page_count = parsed["page_count"]
        doc_entity.ocr_used = parsed["ocr_used"]
        doc_entity.status = "COMPLETED"
        doc_entity.processing_progress = 100
        doc_entity.error_message = None
        doc_entity.extracted_chapters = [
            {
                "id": ch["id"],
                "name": ch["title"],
                "topicCount": ch["topic_count"],
                "keyConcepts": ch["key_concepts"],
                "estimatedQuestions": ch["estimated_questions"],
            }
            for ch in chapters_data
        ]
        doc_entity.extracted_topics = [
            {
                "id": tp["id"],
                "chapterId": tp["chapter_id"],
                "name": tp["name"],
                "pageNumber": tp.get("page_number", 1),
            }
            for tp in topics_data
        ]
        ocr_note = " with OCR" if parsed["ocr_used"] else ""
        doc_entity.source_notes = (
            f"Indexed{ocr_note}: {parsed['page_count']} pages, {len(chapters_data)} chapters, "
            f"{len(chunks_data)} RAG chunks · Shared across {', '.join(EXAM_PROFILES[e]['abbreviation'] for e in compatible_exams if e in EXAM_PROFILES)}"
        )
        db.commit()
        db.refresh(doc_entity)
        return to_uploaded_document_schema(db, doc_entity, active_exam_id=exam_id)

    except Exception as exc:
        logger.warning("Document processing failed for %s: %s", filename, exc)
        doc_entity.status = "FAILED"
        doc_entity.processing_progress = 0
        doc_entity.error_message = str(exc)
        doc_entity.source_notes = f"Extraction failed: {exc}"
        db.commit()
        db.refresh(doc_entity)
        return to_uploaded_document_schema(db, doc_entity, active_exam_id=exam_id)


def get_user_documents(
    db: Session,
    user_id: str,
    exam_id: Optional[str] = None,
    subject_id: Optional[str] = None,
) -> List[UploadedDocumentSchema]:
    """
    Retrieve documents owned by `user_id`, filtered centrally via ExaminationSubjectMapping
    and canonical subject compatibility when `exam_id` and/or `subject_id` are supplied.
    """
    query = db.query(Document).filter(Document.user_id == user_id)

    if exam_id and exam_id != "ALL":
        if exam_id not in EXAM_PROFILES:
            return []
        allowed_subjects = _allowed_canonical_subjects_for_exam(db, exam_id)
        if not allowed_subjects:
            return []
        query = query.filter(Document.canonical_subject_id.in_(allowed_subjects))

    if subject_id and subject_id != "ALL":
        canon = resolve_canonical_subject(subject_id, exam_id if exam_id != "ALL" else None)
        if not canon:
            return []
        query = query.filter(Document.canonical_subject_id == canon)

    docs = query.order_by(Document.uploaded_at.desc()).all()
    return [to_uploaded_document_schema(db, d, active_exam_id=exam_id) for d in docs]


def get_document_detail(db: Session, doc_id: str, user_id: str) -> UploadedDocumentSchema:
    doc = db.query(Document).filter(Document.id == doc_id, Document.user_id == user_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found or access denied.")
    return to_uploaded_document_schema(db, doc)


def get_document_for_generation(
    db: Session,
    doc_id: str,
    user_id: str,
    exam_id: str,
    subject_id: Optional[str] = None,
) -> Document:
    """
    Central backend enforcement before question generation:
    1. Enforces ownership (`doc.user_id == user_id`).
    2. Enforces processing completed (`doc.status == "COMPLETED"`).
    3. Enforces ExaminationSubjectMapping compatibility (`doc.canonical_subject_id` supported in `exam_id`).
    4. Validates subject consistency if `subject_id` was explicitly requested.
    """
    doc = db.query(Document).filter(Document.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Uploaded document not found.")
    if doc.user_id != user_id:
        raise HTTPException(status_code=403, detail="You do not have access to another user's private study material.")
    if doc.status != "COMPLETED":
        raise HTTPException(
            status_code=400,
            detail=f"Document '{doc.title}' is not ready for generation (status: {doc.status}). {doc.error_message or ''}".strip(),
        )

    canon_subj = doc.canonical_subject_id or resolve_canonical_subject(doc.subject_id, doc.exam_id) or "physics"
    if not is_subject_compatible_with_exam(canon_subj, exam_id):
        subj_name = CANONICAL_SUBJECTS.get(canon_subj, {}).get("name", canon_subj)
        exam_name = EXAM_PROFILES.get(exam_id, {}).get("abbreviation", exam_id)
        raise HTTPException(
            status_code=400,
            detail=f"Document '{doc.title}' ({subj_name}) is not compatible with {exam_name}.",
        )

    if subject_id and subject_id != "ALL":
        req_canon = resolve_canonical_subject(subject_id, exam_id)
        if req_canon and req_canon != canon_subj:
            raise HTTPException(
                status_code=400,
                detail=f"Document '{doc.title}' belongs to {CANONICAL_SUBJECTS.get(canon_subj, {}).get('name', canon_subj)}, not {CANONICAL_SUBJECTS.get(req_canon, {}).get('name', subject_id)}.",
            )

    return doc


def search_document_chunks(
    db: Session,
    doc_id: str,
    user_id: str,
    query: str,
    limit: int = 8,
) -> List[DocumentChunkSchema]:
    doc = db.query(Document).filter(Document.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")
    if doc.user_id != user_id:
        raise HTTPException(status_code=403, detail="Access denied to private study material.")

    chunks = retrieve_relevant_chunks(db, document_id=doc_id, query=query, top_k=limit)
    return [
        DocumentChunkSchema(
            id=c.id,
            documentId=c.document_id,
            chapterTitle=c.chapter_title or "",
            topicName=c.topic_name or "",
            pageNumber=c.page_number or 1,
            chunkIndex=c.chunk_index or 0,
            text=c.text,
            isMcqBlock=bool(c.is_mcq_block),
        )
        for c in chunks
    ]


def delete_document(db: Session, doc_id: str, user_id: str) -> bool:
    doc = db.query(Document).filter(Document.id == doc_id).first()
    if not doc:
        return False
    if doc.user_id != user_id:
        raise HTTPException(status_code=403, detail="You cannot delete another user's private study material.")
    if doc.file_path and os.path.exists(doc.file_path):
        try:
            os.remove(doc.file_path)
        except OSError:
            pass
    invalidate_chunk_cache(doc_id)
    db.delete(doc)
    db.commit()
    return True


def to_uploaded_document_schema(
    db: Session,
    d: Document,
    active_exam_id: Optional[str] = None,
) -> UploadedDocumentSchema:
    canon_subj = d.canonical_subject_id or resolve_canonical_subject(d.subject_id, d.exam_id) or "physics"
    subj_meta = CANONICAL_SUBJECTS.get(canon_subj, {"name": canon_subj.title()})
    compat_exams = d.compatible_exam_ids or get_compatible_exams(canon_subj)

    display_subject_id = d.subject_id
    if active_exam_id and active_exam_id != "ALL":
        mapped = get_exam_subject_id(canon_subj, active_exam_id)
        if mapped:
            display_subject_id = mapped

    # Prefer relational chapter/topic rows if present
    chap_rows = (
        db.query(DocumentChapter)
        .filter(DocumentChapter.document_id == d.id)
        .order_by(DocumentChapter.order_index.asc())
        .all()
    )
    if chap_rows:
        extracted_chapters = [
            ExtractedChapterSchema(
                id=c.id,
                name=c.title,
                topicCount=c.topic_count or 1,
                keyConcepts=c.key_concepts or [],
                estimatedQuestions=c.estimated_questions or 10,
            )
            for c in chap_rows
        ]
    else:
        extracted_chapters = [
            ExtractedChapterSchema(
                id=c.get("id", f"c-{i}"),
                name=c.get("name", "Chapter"),
                topicCount=c.get("topicCount", 3),
                keyConcepts=c.get("keyConcepts", []),
                estimatedQuestions=c.get("estimatedQuestions", 10),
            )
            for i, c in enumerate(d.extracted_chapters or [])
        ]

    topic_rows = (
        db.query(DocumentTopic)
        .filter(DocumentTopic.document_id == d.id)
        .order_by(DocumentTopic.page_number.asc())
        .all()
    )
    if topic_rows:
        extracted_topics = [
            ExtractedTopicSchema(
                id=t.id,
                chapterId=t.chapter_id,
                name=t.name,
                pageNumber=t.page_number or 1,
            )
            for t in topic_rows
        ]
    else:
        extracted_topics = [
            ExtractedTopicSchema(**t)
            for t in (d.extracted_topics or [])
            if isinstance(t, dict)
        ]

    chunk_count = db.query(DocumentChunk).filter(DocumentChunk.document_id == d.id).count()

    return UploadedDocumentSchema(
        id=d.id,
        title=d.title,
        fileName=d.file_name,
        fileSize=d.file_size or "0 KB",
        fileSizeBytes=d.file_size_bytes or 0,
        uploadedAt=d.uploaded_at,
        status=d.status,
        processingProgress=d.processing_progress,
        examId=active_exam_id if (active_exam_id and active_exam_id in compat_exams) else d.exam_id,
        subjectId=display_subject_id,
        canonicalSubjectId=canon_subj,
        subjectName=subj_meta["name"],
        compatibleExamIds=compat_exams,
        sha256Hash=d.sha256_hash,
        pageCount=d.page_count or 0,
        ocrUsed=bool(d.ocr_used),
        errorMessage=d.error_message,
        chunkCount=chunk_count,
        extractedChapters=extracted_chapters,
        extractedTopics=extracted_topics,
        sourceNotes=d.source_notes,
        isDemoSample=d.is_demo_sample,
    )
