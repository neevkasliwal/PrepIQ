"""
PDF Extraction, OCR, Chapter/Topic Segmentation, Chunking & Semantic RAG Retrieval Service.

Pipeline:
1. Compute SHA-256 hash & extract text page-by-page with PyMuPDF (`pymupdf` / `fitz`).
2. Detect scanned/image pages and run RapidOCR (`rapidocr_onnxruntime`) when needed.
3. Fail explicitly (status = FAILED) if zero readable text can be extracted.
4. Identify chapters/headings, subheadings/topics, existing MCQ blocks, and overlapping chunks.
5. Encode chunk embeddings via `BAAI/bge-small-en-v1.5` (384-d) for hybrid semantic + lexical RAG retrieval.
"""

import hashlib
import logging
import os
import re
import threading
import uuid
from typing import Any, Dict, List, Optional, Tuple

import pymupdf as fitz  # PyMuPDF (use the non-deprecated import alias)
import numpy as np
from sqlalchemy.orm import Session

from backend.app.models.entities import DocumentChunk

logger = logging.getLogger(__name__)

EMBEDDING_MODEL_ID = os.getenv("PREPIQ_EMBEDDING_MODEL", "BAAI/bge-small-en-v1.5")

_embedder_lock = threading.Lock()
_embedder_instance = None
_ocr_lock = threading.Lock()
_ocr_instance = None

# ---------------------------------------------------------------------------
# Per-document chunk matrix cache
# Stores pre-stacked numpy embedding matrix for a document so RAG retrieval
# avoids reloading 400-800 JSON columns from SQLite on every request.
# Invalidated when a document is re-processed (upload replaces the doc row).
# ---------------------------------------------------------------------------
_chunk_matrix_cache: dict = {}  # doc_id -> {"chunk_ids": [...], "matrix": np.ndarray}
_chunk_matrix_lock = threading.Lock()


def _get_chunk_matrix(chunks: List[DocumentChunk]):
    """
    Return (chunk_ids, matrix) for a list of chunks, using a process-level
    cache so the numpy stack is only built once per document per process lifetime.
    """
    if not chunks:
        return [], None
    doc_id = chunks[0].document_id
    with _chunk_matrix_lock:
        cached = _chunk_matrix_cache.get(doc_id)
        if cached is not None and len(cached["chunk_ids"]) == len(chunks):
            return cached["chunk_ids"], cached["matrix"]
        # Build matrix from stored JSON embeddings
        ids = []
        rows = []
        for ch in chunks:
            if ch.embedding:
                ids.append(ch.id)
                rows.append(np.array(ch.embedding, dtype=np.float32))
        if not rows:
            return [], None
        matrix = np.vstack(rows)  # shape (N, 384)
        _chunk_matrix_cache[doc_id] = {"chunk_ids": ids, "matrix": matrix}
        return ids, matrix


def invalidate_chunk_cache(doc_id: str) -> None:
    """Call this when a document's chunks are replaced (re-upload)."""
    with _chunk_matrix_lock:
        _chunk_matrix_cache.pop(doc_id, None)


def compute_sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def get_embedding_device() -> str:
    try:
        import torch
        if torch.backends.mps.is_available():
            return "mps"
    except Exception:
        pass
    return "cpu"


def get_embedder():
    """Lazy thread-safe loader for SentenceTransformer (`BAAI/bge-small-en-v1.5`)."""
    global _embedder_instance
    if _embedder_instance is not None:
        return _embedder_instance
    with _embedder_lock:
        if _embedder_instance is None:
            from sentence_transformers import SentenceTransformer
            device = get_embedding_device()
            logger.info("Loading embedding model %s on %s", EMBEDDING_MODEL_ID, device)
            _embedder_instance = SentenceTransformer(EMBEDDING_MODEL_ID, device=device)
        return _embedder_instance


def embed_texts(texts: List[str]) -> List[List[float]]:
    if not texts:
        return []
    model = get_embedder()
    vectors = model.encode(texts, normalize_embeddings=True, batch_size=16, show_progress_bar=False)
    return [vec.tolist() for vec in vectors]


def get_ocr_engine():
    """Lazy loader for RapidOCR ONNX runtime for scanned PDFs."""
    global _ocr_instance
    if _ocr_instance is not None:
        return _ocr_instance
    with _ocr_lock:
        if _ocr_instance is None:
            from rapidocr_onnxruntime import RapidOCR
            _ocr_instance = RapidOCR()
        return _ocr_instance


def _ocr_page_pixmap(page: fitz.Page) -> str:
    """Render a PDF page to PNG bytes and extract text using RapidOCR."""
    try:
        ocr = get_ocr_engine()
        pix = page.get_pixmap(dpi=180)
        img_bytes = pix.tobytes("png")
        result, _ = ocr(img_bytes)
        if not result:
            return ""
        lines = [item[1].strip() for item in result if len(item) >= 2 and item[1]]
        return "\n".join(lines)
    except Exception as exc:
        logger.warning("RapidOCR failed on page %s: %s", page.number + 1, exc)
        return ""


def _clean_text(text: str) -> str:
    text = text.replace("\x00", " ")
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def _detect_heading_candidates(page: fitz.Page, fallback_text: str) -> Tuple[Optional[str], List[str]]:
    """
    Identify dominant chapter heading and smaller subheadings using PyMuPDF font spans,
    with regex fallback for plain/OCR text.
    """
    chapter_title: Optional[str] = None
    subheadings: List[str] = []
    try:
        info = page.get_text("dict")
        sizes: List[float] = []
        lines_with_size: List[Tuple[float, bool, str]] = []
        for block in info.get("blocks", []):
            if block.get("type") != 0:
                continue
            for line in block.get("lines", []):
                spans = line.get("spans", [])
                if not spans:
                    continue
                line_text = "".join(s.get("text", "") for s in spans).strip()
                if len(line_text) < 3 or len(line_text) > 110:
                    continue
                avg_size = sum(float(s.get("size", 10.0)) for s in spans) / len(spans)
                is_bold = any(bool(s.get("flags", 0) & 16) for s in spans)
                sizes.append(avg_size)
                lines_with_size.append((avg_size, is_bold, line_text))

        if sizes:
            median_size = sorted(sizes)[len(sizes) // 2]
            for sz, is_bold, ltxt in lines_with_size:
                if re.match(r"^(chapter|unit|module|section)\s+\d+", ltxt, re.I) or sz >= median_size * 1.32:
                    if not chapter_title and not re.match(r"^\d+$", ltxt):
                        chapter_title = ltxt
                elif (sz >= median_size * 1.12 or is_bold) and re.match(r"^(\d+(\.\d+)+\s+|[A-Z][A-Za-z0-9 ,:/&()-]{4,60}$)", ltxt):
                    if ltxt != chapter_title and ltxt not in subheadings:
                        subheadings.append(ltxt)
    except Exception:
        pass

    # Regex fallback on plain or OCR text
    if not chapter_title or not subheadings:
        for line in fallback_text.splitlines():
            s = line.strip()
            if len(s) < 4 or len(s) > 95:
                continue
            if not chapter_title and re.match(r"^(?:chapter|unit|lesson|topic)\s*[-:]?\s*\d+[:.\s-]+.+", s, re.I):
                chapter_title = s
            elif re.match(r"^\d+\.\d+\s+[A-Z].{3,70}$", s) and s not in subheadings:
                subheadings.append(s)

    return chapter_title, subheadings[:8]


_MCQ_PATTERN = re.compile(
    r"(?:^|\n)\s*(?:Q\.?\s*\d+|\d+\.)\s+.+?(?:\n\s*(?:\([Aa]\)|[Aa]\.)\s+.+?)(?:\n\s*(?:\([Bb]\)|[Bb]\.)\s+.+?)",
    re.S,
)


def _looks_like_mcq_block(text: str) -> bool:
    has_opts = bool(re.search(r"(\([Aa]\)|\b[Aa]\))\s+\S+.*?(\([Bb]\)|\b[Bb]\))\s+\S+.*?(\([Cc]\)|\b[Cc]\))\s+\S+", text, re.S))
    return has_opts or bool(_MCQ_PATTERN.search(text))


def _chunk_page_text(text: str, max_chars: int = 850, overlap_chars: int = 120) -> List[str]:
    """Split page text cleanly along paragraph/sentence boundaries while keeping MCQ blocks intact."""
    if not text.strip():
        return []
    paragraphs = [p.strip() for p in re.split(r"\n\s*\n", text) if p.strip()]
    chunks: List[str] = []
    current = ""

    for para in paragraphs:
        if len(para) > max_chars:
            # Split overly long paragraph by sentences
            sentences = re.split(r"(?<=[.!?])\s+", para)
            for sent in sentences:
                if len(current) + len(sent) + 1 <= max_chars:
                    current = f"{current} {sent}".strip()
                else:
                    if current:
                        chunks.append(current)
                    tail = current[-overlap_chars:] if len(current) > overlap_chars else ""
                    current = f"{tail} {sent}".strip() if len(sent) < max_chars else sent[:max_chars]
        elif len(current) + len(para) + 2 <= max_chars:
            current = f"{current}\n\n{para}".strip()
        else:
            if current:
                chunks.append(current)
            tail = current[-overlap_chars:] if len(current) > overlap_chars and not _looks_like_mcq_block(para) else ""
            current = f"{tail}\n\n{para}".strip() if tail else para

    if current:
        chunks.append(current)
    return [c for c in chunks if len(c.strip()) >= 25]


def extract_and_structure_pdf(
    file_path: str,
    doc_title: str,
    max_pages_to_process: int = 180,
) -> Dict[str, Any]:
    """
    Extract structured chapters, topics, chunks, and OCR fallback from a PDF.
    Raises ValueError if the PDF is unreadable or yields zero usable text.
    """
    doc = fitz.open(file_path)
    total_pages = len(doc)
    if total_pages == 0:
        doc.close()
        raise ValueError("Uploaded PDF has zero pages.")

    pages_to_scan = min(total_pages, max_pages_to_process)
    toc = doc.get_toc() or []  # [(level, title, page_num), ...]
    ocr_used = False

    # First pass: inspect text density to decide OCR pages cleanly
    page_records: List[Dict[str, Any]] = []
    for p_idx in range(pages_to_scan):
        page = doc.load_page(p_idx)
        raw_text = _clean_text(page.get_text("text") or "")
        if len(raw_text) < 40 and p_idx < 30:
            # Page looks scanned or image-based -> invoke RapidOCR
            ocr_text = _clean_text(_ocr_page_pixmap(page))
            if len(ocr_text) > len(raw_text):
                raw_text = ocr_text
                ocr_used = True
        chap_cand, sub_cands = _detect_heading_candidates(page, raw_text)
        page_records.append({
            "page_number": p_idx + 1,
            "text": raw_text,
            "chapter_candidate": chap_cand,
            "subheadings": sub_cands,
        })

    doc.close()

    usable_pages = [p for p in page_records if len(p["text"].strip()) >= 20]
    if not usable_pages:
        raise ValueError(
            "No readable text could be extracted from this PDF (even after OCR). "
            "Please upload a clearer study material PDF."
        )

    # Build chapter hierarchy from PDF outline (TOC) if rich, else from font headings / page sections
    chapters: List[Dict[str, Any]] = []
    topics: List[Dict[str, Any]] = []

    toc_level1 = [item for item in toc if item[0] == 1 and item[1].strip()]
    if len(toc_level1) >= 2:
        for idx, (_, title, start_pg) in enumerate(toc_level1[:30]):
            end_pg = (toc_level1[idx + 1][2] - 1) if idx + 1 < len(toc_level1) else total_pages
            end_pg = max(start_pg, end_pg)
            chap_id = f"dchap-{uuid.uuid4().hex[:8]}"
            sub_tocs = [
                t[1].strip()
                for t in toc
                if t[0] >= 2 and start_pg <= t[2] <= end_pg and t[1].strip()
            ]
            chap_topics = sub_tocs[:10] if sub_tocs else [title.strip()]
            for tname in chap_topics:
                topics.append({
                    "id": f"dtop-{uuid.uuid4().hex[:8]}",
                    "chapter_id": chap_id,
                    "name": tname,
                    "page_number": start_pg,
                })
            chapters.append({
                "id": chap_id,
                "order_index": idx + 1,
                "title": title.strip(),
                "topic_count": len(chap_topics),
                "key_concepts": chap_topics[:6],
                "page_start": start_pg,
                "page_end": end_pg,
                "estimated_questions": max(5, (end_pg - start_pg + 1) * 3),
            })
    else:
        # Derive chapters from detected headings across pages
        active_chap: Optional[Dict[str, Any]] = None
        seen_titles = set()
        for prec in usable_pages:
            pg = prec["page_number"]
            cand = prec["chapter_candidate"]
            if cand and cand.lower() not in seen_titles:
                seen_titles.add(cand.lower())
                if active_chap:
                    active_chap["page_end"] = max(active_chap["page_start"], pg - 1)
                chap_id = f"dchap-{uuid.uuid4().hex[:8]}"
                active_chap = {
                    "id": chap_id,
                    "order_index": len(chapters) + 1,
                    "title": cand,
                    "topic_count": 0,
                    "key_concepts": [],
                    "page_start": pg,
                    "page_end": pg,
                    "estimated_questions": 15,
                }
                chapters.append(active_chap)

            if active_chap is None:
                chap_id = f"dchap-{uuid.uuid4().hex[:8]}"
                active_chap = {
                    "id": chap_id,
                    "order_index": 1,
                    "title": f"{doc_title} — Core Study Material",
                    "topic_count": 0,
                    "key_concepts": [],
                    "page_start": pg,
                    "page_end": pg,
                    "estimated_questions": 15,
                }
                chapters.append(active_chap)

            active_chap["page_end"] = pg
            for sub in prec["subheadings"]:
                if sub not in active_chap["key_concepts"] and len(active_chap["key_concepts"]) < 8:
                    active_chap["key_concepts"].append(sub)
                    topics.append({
                        "id": f"dtop-{uuid.uuid4().hex[:8]}",
                        "chapter_id": active_chap["id"],
                        "name": sub,
                        "page_number": pg,
                    })

        # Ensure every chapter has at least 1 topic
        for ch in chapters:
            if not ch["key_concepts"]:
                ch["key_concepts"] = [ch["title"]]
                topics.append({
                    "id": f"dtop-{uuid.uuid4().hex[:8]}",
                    "chapter_id": ch["id"],
                    "name": ch["title"],
                    "page_number": ch["page_start"],
                })
            ch["topic_count"] = max(1, len(ch["key_concepts"]))
            ch["estimated_questions"] = max(8, (ch["page_end"] - ch["page_start"] + 1) * 4)

    # Build chunks mapped to chapters, topics & pages
    raw_chunks: List[Dict[str, Any]] = []
    for prec in usable_pages:
        pg = prec["page_number"]
        matched_chap = next(
            (ch for ch in chapters if ch["page_start"] <= pg <= ch["page_end"]),
            chapters[0],
        )
        matched_topic = next(
            (tp for tp in topics if tp["chapter_id"] == matched_chap["id"] and tp["page_number"] <= pg),
            None,
        )
        if not matched_topic:
            matched_topic = next((tp for tp in topics if tp["chapter_id"] == matched_chap["id"]), None)

        page_chunks = _chunk_page_text(prec["text"])
        for ctext in page_chunks:
            raw_chunks.append({
                "chapter_id": matched_chap["id"],
                "chapter_title": matched_chap["title"],
                "topic_id": matched_topic["id"] if matched_topic else None,
                "topic_name": matched_topic["name"] if matched_topic else matched_chap["title"],
                "page_number": pg,
                "chunk_index": len(raw_chunks),
                "text": ctext,
                "is_mcq_block": _looks_like_mcq_block(ctext),
            })

    if not raw_chunks:
        raise ValueError("Extracted PDF text did not form any usable study chunks.")

    # Compute dense embeddings for semantic retrieval (cap at 450 chunks for speed on huge textbooks)
    chunk_texts_to_embed = [c["text"] for c in raw_chunks[:450]]
    embeddings = embed_texts(chunk_texts_to_embed)
    for idx, emb in enumerate(embeddings):
        raw_chunks[idx]["embedding"] = emb

    sample_text = "\n".join(p["text"] for p in usable_pages[:3])
    return {
        "page_count": total_pages,
        "ocr_used": ocr_used,
        "chapters": chapters,
        "topics": topics,
        "chunks": raw_chunks,
        "sample_text": sample_text,
    }


def retrieve_relevant_chunks(
    db: Session,
    document_id: str,
    query: str,
    chapter_title: Optional[str] = None,
    topic_name: Optional[str] = None,
    top_k: int = 6,
    prefer_mcq_blocks: Optional[bool] = None,
) -> List[DocumentChunk]:
    """
    Hybrid Semantic + Keyword RAG retrieval over a document's stored chunks.
    Uses BAAI/bge-small-en-v1.5 cosine similarity + chapter/topic/term matching.
    Chunk embeddings are cached in a per-process numpy matrix so repeated
    requests against the same document avoid rebuilding the matrix each time.
    """
    chunks = (
        db.query(DocumentChunk)
        .filter(DocumentChunk.document_id == document_id)
        .order_by(DocumentChunk.chunk_index.asc())
        .all()
    )
    if not chunks:
        return []

    filtered = chunks
    if prefer_mcq_blocks is True:
        mcq_only = [c for c in chunks if c.is_mcq_block]
        if mcq_only:
            filtered = mcq_only
    elif prefer_mcq_blocks is False:
        non_mcq = [c for c in chunks if not c.is_mcq_block]
        if non_mcq:
            filtered = non_mcq

    search_text = " ".join(p for p in [chapter_title, topic_name, query] if p).strip() or "core concepts and formulas"
    q_vec = np.array(embed_texts([search_text])[0], dtype=np.float32)

    query_terms = [w for w in re.split(r"[^a-z0-9]+", search_text.lower()) if len(w) >= 3]
    chap_l = (chapter_title or "").lower().strip()
    topic_l = (topic_name or "").lower().strip()

    # Build a map from chunk id → chunk for fast lookup after matrix scoring
    chunk_by_id = {ch.id: ch for ch in filtered}

    # Fast bulk cosine similarity via cached matrix (avoids per-chunk np.array() calls)
    cached_ids, matrix = _get_chunk_matrix(filtered)
    sem_scores: dict = {}
    if matrix is not None and len(cached_ids) > 0:
        sims = matrix @ q_vec  # shape (N,) — vectorised dot product
        for cid, sim in zip(cached_ids, sims.tolist()):
            sem_scores[cid] = float(sim)

    scored: List[Tuple[float, DocumentChunk]] = []
    for ch in filtered:
        sem_score = sem_scores.get(ch.id, 0.0)

        txt_l = (ch.text or "").lower()
        ch_title_l = (ch.chapter_title or "").lower()
        tp_name_l = (ch.topic_name or "").lower()

        lex_hits = sum(1 for w in query_terms if w in txt_l)
        lex_boost = min(0.35, lex_hits * 0.05)
        chap_boost = 0.25 if chap_l and (chap_l in ch_title_l or ch_title_l in chap_l) else 0.0
        topic_boost = 0.25 if topic_l and (topic_l in tp_name_l or topic_l in txt_l) else 0.0

        scored.append((sem_score + lex_boost + chap_boost + topic_boost, ch))

    scored.sort(key=lambda pair: pair[0], reverse=True)
    return [pair[1] for pair in scored[:top_k]]
