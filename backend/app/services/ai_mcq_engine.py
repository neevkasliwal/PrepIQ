"""
Open-Source Generative AI MCQ Engine & Strict Question Validator.

Separates:
1. RAG Context Retrieval (delegated to rag_service)
2. Mode A — Material-Based Extraction & Adaptation
3. Mode B — Original Generative AI Synthesis (`Qwen/Qwen2.5-1.5B-Instruct` via PyTorch + Transformers)
4. Mathematical, SymPy, Structural, Grounding, and Near-Duplicate Validation

Strict rules:
- No Ollama dependency.
- No paid external APIs.
- No hardcoded question templates or random placeholder fallback questions.
- MCQ outputs only (`SINGLE_CORRECT` or exam-permitted `MULTIPLE_CORRECT`).
"""

import json
import logging
import os
import re
import threading
import time
import uuid
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import sympy as sp
from sympy.parsing.sympy_parser import (
    convert_xor,
    implicit_multiplication_application,
    parse_expr,
    standard_transformations,
)
from sqlalchemy.orm import Session

from backend.app.core.exam_profiles import CANONICAL_SUBJECTS, EXAM_PROFILES
from backend.app.models.entities import Document, DocumentChunk
from backend.app.services.rag_service import embed_texts, retrieve_relevant_chunks

logger = logging.getLogger(__name__)

LLM_MODEL_ID = os.getenv("PREPIQ_LLM_MODEL", "Qwen/Qwen2.5-1.5B-Instruct")

_llm_lock = threading.Lock()
_llm_infer_lock = threading.Lock()
_llm_tokenizer = None
_llm_model = None
_llm_device = None

_QUESTION_ANGLES = [
    "conceptual definition and core principle",
    "practical real-world application scenario",
    "proportionality or scaling when a parameter doubles",
    "numerical calculation with 4 distinct values",
    "direct comparison between two closely related cases",
    "limiting or zero/infinite boundary behavior",
    "cause-and-effect physical or logical consequence",
    "common misconception or sign/unit trap",
    "condition required for equilibrium or optimality",
    "inverse relationship or rearrangement of the formula",
    "which statement is TRUE among four claims",
    "which statement is FALSE among four claims",
    "dimensional, unit, or structural property check",
    "multi-step inference combining two facts from the excerpt",
    "predict the outcome after changing one variable",
]

_SYMPY_TRANSFORMS = standard_transformations + (
    implicit_multiplication_application,
    convert_xor,
)


def get_llm_device() -> str:
    try:
        import torch
        if torch.backends.mps.is_available():
            return "mps"
    except Exception:
        pass
    return "cpu"


def get_llm() -> Tuple[Any, Any, str]:
    """Lazy thread-safe loader for Qwen/Qwen2.5-1.5B-Instruct."""
    global _llm_tokenizer, _llm_model, _llm_device
    if _llm_model is not None and _llm_tokenizer is not None:
        return _llm_tokenizer, _llm_model, _llm_device or "cpu"

    with _llm_lock:
        if _llm_model is None or _llm_tokenizer is None:
            import torch
            from transformers import AutoModelForCausalLM, AutoTokenizer

            device = get_llm_device()
            dtype = torch.float16 if device == "mps" else torch.float32
            logger.info("Loading open-source LLM %s on %s (%s)", LLM_MODEL_ID, device, dtype)
            _llm_tokenizer = AutoTokenizer.from_pretrained(LLM_MODEL_ID, padding_side="left")
            if _llm_tokenizer.pad_token is None:
                _llm_tokenizer.pad_token = _llm_tokenizer.eos_token
            _llm_model = AutoModelForCausalLM.from_pretrained(
                LLM_MODEL_ID,
                dtype=dtype,
            ).to(device)
            _llm_model.eval()
            _llm_device = device

        return _llm_tokenizer, _llm_model, _llm_device or "cpu"


def warm_up_models() -> None:
    """Preload embedding and LLM weights into memory/MPS at server startup."""
    try:
        from backend.app.services.rag_service import get_embedder
        get_embedder()
    except Exception as exc:
        logger.warning("Embedding warm-up skipped: %s", exc)
    try:
        get_llm()
    except Exception as exc:
        logger.warning("LLM warm-up skipped: %s", exc)


def _run_llm_chat_batch(
    system_prompt: str,
    user_prompts: List[str],
    max_new_tokens: int = 230,
    temperature: float = 0.45,
) -> List[str]:
    """
    True GPU-batched generation on Apple MPS / CPU using left-padding.
    Runs N prompts in a single model.generate() pass (~6-9s for 5-25 MCQs on M5 MPS)
    instead of contended ThreadPoolExecutor threads or serial loops.
    """
    if not user_prompts:
        return []
    import torch

    tokenizer, model, device = get_llm()
    prompt_texts = [
        tokenizer.apply_chat_template(
            [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": up},
            ],
            tokenize=False,
            add_generation_prompt=True,
        )
        + "{"
        for up in user_prompts
    ]

    gen_kwargs: Dict[str, Any] = {
        "max_new_tokens": max_new_tokens,
        "pad_token_id": tokenizer.pad_token_id,
    }
    if temperature > 0.0:
        gen_kwargs["do_sample"] = True
        gen_kwargs["temperature"] = temperature
        gen_kwargs["top_p"] = 0.92
    else:
        gen_kwargs["do_sample"] = False

    with _llm_infer_lock:
        inputs = tokenizer(prompt_texts, return_tensors="pt", padding=True).to(device)
        prompt_len = inputs["input_ids"].shape[1]
        with torch.inference_mode():
            outputs = model.generate(**inputs, **gen_kwargs)
        if device == "mps":
            torch.mps.synchronize()
        decoded = [
            "{" + tokenizer.decode(outputs[i][prompt_len:], skip_special_tokens=True).strip()
            for i in range(len(user_prompts))
        ]
    return decoded


def _run_llm_chat(system_prompt: str, user_prompt: str, max_new_tokens: int = 230, temperature: float = 0.35) -> str:
    return _run_llm_chat_batch(system_prompt, [user_prompt], max_new_tokens=max_new_tokens, temperature=temperature)[0]


def _repair_json_backslashes(text: str) -> str:
    """Fix invalid escapes emitted by LLMs in JSON (e.g. \\' -> ', \\( -> \\\\(, \\sin -> \\\\sin)."""
    text = text.replace("\\'", "'")
    return re.sub(r'(?<!\\)\\(?!["\\/bfnrtu])', r"\\\\", text)


def _extract_json_payload(raw_text: str) -> Optional[Any]:
    """Parse JSON object or array cleanly from LLM text output, repairing LaTeX escapes and missing closing brace."""
    cleaned = raw_text.strip()
    fence_match = re.search(r"```(?:json)?\s*([\s\S]*?)```", cleaned, re.I)
    if fence_match:
        cleaned = fence_match.group(1).strip()

    variants = [cleaned, _repair_json_backslashes(cleaned)]
    if cleaned.startswith("{") and not cleaned.endswith("}"):
        variants.append(_repair_json_backslashes(cleaned + "}"))

    for candidate in variants:
        try:
            return json.loads(candidate)
        except Exception:
            pass

    for opener, closer in [("[", "]"), ("{", "}")]:
        start = cleaned.find(opener)
        end = cleaned.rfind(closer)
        if start != -1 and end > start:
            snippet = cleaned[start : end + 1]
            for variant in (snippet, _repair_json_backslashes(snippet)):
                try:
                    return json.loads(variant)
                except Exception:
                    pass
    return None


def _normalize_text(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9\s]", " ", (text or "").lower())).strip()


def _try_sympy_eval(opt_text: str) -> Optional[float]:
    """Attempt to reduce pure numeric / simple fraction / expression options to float via SymPy."""
    s = (opt_text or "").strip()
    if not s:
        return None
    # Reject strings with explanatory prose words
    s_clean = re.sub(r"\$", "", s)
    s_clean = re.sub(r"\\frac\{([^{}]+)\}\{([^{}]+)\}", r"(\1)/(\2)", s_clean)
    s_clean = re.sub(r"\\sqrt\{([^{}]+)\}", r"sqrt(\1)", s_clean)
    s_clean = s_clean.replace("\\pi", "pi").replace("^", "**")
    # Strip common trailing units only if entire body before unit is math
    unit_stripped = re.sub(r"\s*(m/s\^?2|m/s|km/h|kg|mol|kJ/mol|J/mol|kJ|Hz|Ohm|V|A|N|J|W|K|cm|m|s|%)\s*$", "", s_clean, flags=re.I).strip()
    if not re.fullmatch(r"[0-9+\-*/().\s**pi sqrt]+", unit_stripped):
        return None
    try:
        expr = parse_expr(unit_stripped, transformations=_SYMPY_TRANSFORMS, evaluate=True)
        val = complex(expr.evalf())
        if abs(val.imag) > 1e-9:
            return None
        fval = float(val.real)
        if np.isfinite(fval):
            return fval
    except Exception:
        return None
    return None


def _options_are_mathematically_distinct(options: List[str]) -> bool:
    norm_seen = set()
    numeric_vals: List[float] = []
    for opt in options:
        norm = _normalize_text(opt)
        if not norm or norm in norm_seen:
            return False
        norm_seen.add(norm)
        val = _try_sympy_eval(opt)
        if val is not None:
            for prev in numeric_vals:
                if abs(prev - val) <= max(1e-6, 1e-4 * max(abs(prev), abs(val))):
                    return False
            numeric_vals.append(val)
    return True


def _is_near_duplicate(stmt: str, existing_norms: List[str]) -> bool:
    cand_norm = _normalize_text(stmt)
    if not cand_norm:
        return True
    cand_words = set(cand_norm.split())
    for prev in existing_norms:
        if cand_norm == prev:
            return True
        prev_words = set(prev.split())
        if cand_words and prev_words:
            jaccard = len(cand_words & prev_words) / max(1, len(cand_words | prev_words))
            if jaccard >= 0.72:
                return True
    return False


def _is_grounded_in_passages(statement: str, explanation: List[str], passages: List[str]) -> bool:
    """Verify semantic/lexical grounding against retrieved PDF chunks."""
    if not passages:
        return False
    combined_source = _normalize_text(" ".join(passages))
    src_tokens = {w for w in combined_source.split() if len(w) >= 4}
    q_tokens = {w for w in _normalize_text(statement + " " + " ".join(explanation)).split() if len(w) >= 4}
    overlap = len(src_tokens & q_tokens)
    if overlap >= 2:
        return True

    # Semantic cosine check fallback for paraphrased physics/math/CS concepts
    try:
        vecs = embed_texts([statement, " ".join(passages)[:1500]])
        sim = float(np.dot(np.array(vecs[0]), np.array(vecs[1])))
        return sim >= 0.35
    except Exception:
        return overlap >= 1


def validate_mcq_candidate(
    cand: Dict[str, Any],
    exam_id: str,
    requested_question_type: str,
    passages: List[str],
    existing_norms: List[str],
) -> Tuple[bool, Optional[Dict[str, Any]], str]:
    """
    Validate structural, mathematical, examination-pattern, deduplication, and grounding constraints.
    Returns (is_valid, cleaned_dict, reason).
    """
    if not isinstance(cand, dict):
        return False, None, "Candidate is not a JSON object"
    if cand.get("insufficient_context"):
        return False, None, str(cand.get("reason") or "Insufficient context in PDF")

    profile = EXAM_PROFILES.get(exam_id, EXAM_PROFILES["jee-main"])
    allowed_types = profile["supported_mcq_formats"]
    q_type = (cand.get("questionType") or requested_question_type or "SINGLE_CORRECT").upper()

    # Explicitly reject non-MCQ types that must never appear — NUMERICAL / NAT / descriptive
    if q_type in ("NUMERICAL", "NAT", "DESCRIPTIVE", "FILL_IN_THE_BLANK", "SHORT_ANSWER", "LONG_ANSWER"):
        return False, None, f"Disallowed non-MCQ format explicitly flagged by LLM: {q_type}"

    if q_type not in allowed_types:
        q_type = profile["default_mcq_format"]
    if q_type not in ("SINGLE_CORRECT", "MULTIPLE_CORRECT"):
        return False, None, f"Disallowed non-MCQ format: {q_type}"

    statement = re.sub(r"\s+", " ", str(cand.get("statement") or cand.get("question") or "")).strip()
    if len(statement) < 18 or "_____" in statement:
        return False, None, "Statement too short or looks like fill-in-the-blank"

    if _is_near_duplicate(statement, existing_norms):
        return False, None, "Duplicate or near-duplicate question statement"

    raw_opts = cand.get("options")
    if not isinstance(raw_opts, list) or len(raw_opts) != 4:
        return False, None, "MCQ must have exactly 4 options (A, B, C, D)"

    cleaned_opts: List[str] = []
    for o in raw_opts:
        txt = o.get("text") if isinstance(o, dict) else str(o)
        txt = re.sub(r"^\s*(?:\(?[A-Da-d]\)?[.):\-\s]+)", "", str(txt or "").strip()).strip()
        if not txt:
            return False, None, "Empty option detected"
        cleaned_opts.append(txt)

    if not _options_are_mathematically_distinct(cleaned_opts):
        return False, None, "Duplicate or mathematically equivalent options detected"

    correct_indices: List[int] = []
    if q_type == "MULTIPLE_CORRECT":
        raw_corr_list = cand.get("correctOptions")
        if isinstance(raw_corr_list, list):
            for idx in raw_corr_list:
                if isinstance(idx, int) and 0 <= idx <= 3 and idx not in correct_indices:
                    correct_indices.append(idx)
                elif isinstance(idx, str) and idx.strip().upper() in ("A", "B", "C", "D"):
                    mapped = "ABCD".index(idx.strip().upper())
                    if mapped not in correct_indices:
                        correct_indices.append(mapped)
        if not correct_indices and cand.get("correctIndex") is not None:
            ci = cand.get("correctIndex")
            if isinstance(ci, int) and 0 <= ci <= 3:
                correct_indices = [ci]
        if not correct_indices:
            return False, None, "No valid correct options provided for MULTIPLE_CORRECT"
        primary_correct = correct_indices[0]
    else:
        raw_ci = cand.get("correctIndex")
        if raw_ci is None:
            raw_ci = cand.get("correctOption")
        if isinstance(raw_ci, str) and raw_ci.strip().upper() in ("A", "B", "C", "D"):
            raw_ci = "ABCD".index(raw_ci.strip().upper())
        if not isinstance(raw_ci, int) or raw_ci not in (0, 1, 2, 3):
            return False, None, f"Invalid single-correct answer index: {raw_ci}"
        primary_correct = raw_ci
        correct_indices = [raw_ci]

    raw_exp = cand.get("explanation") or cand.get("stepByStepSolution") or []
    if isinstance(raw_exp, str):
        exp_steps = [s.strip() for s in re.split(r"\n+", raw_exp) if s.strip()]
    elif isinstance(raw_exp, list):
        exp_steps = [str(s).strip() for s in raw_exp if str(s).strip()]
    else:
        exp_steps = []

    if not exp_steps or len(" ".join(exp_steps)) < 15:
        return False, None, "Missing or insufficient explanation"

    if not _is_grounded_in_passages(statement, exp_steps, passages):
        return False, None, "Generated MCQ failed grounding check against uploaded PDF passages"

    return True, {
        "questionType": q_type,
        "statement": statement,
        "options": cleaned_opts,
        "correctOption": primary_correct,
        "correctOptions": correct_indices,
        "explanation": exp_steps,
        "topicName": str(cand.get("topic") or "").strip(),
    }, "VERIFIED"


def _extract_mcqs_with_regex(chunks: List[DocumentChunk]) -> List[Dict[str, Any]]:
    """
    Mode A step 1: Deterministically extract existing verbatim MCQs printed inside PDF chunks.
    Preserves original stem, A/B/C/D options, and explicit answer keys when present.
    """
    extracted: List[Dict[str, Any]] = []
    pattern = re.compile(
        r"(?:^|\n)\s*(?:Q\.?\s*\d+|\d+\.)\s+(.+?)\n\s*(?:\([Aa]\)|[Aa]\.)\s*(.+?)\n\s*(?:\([Bb]\)|[Bb]\.)\s*(.+?)\n\s*(?:\([Cc]\)|[Cc]\.)\s*(.+?)\n\s*(?:\([Dd]\)|[Dd]\.)\s*(.+?)(?=(?:\n\s*(?:Ans(?:wer)?|Sol|Q\.?\s*\d+|\d+\.))|$)",
        re.S,
    )
    ans_pattern = re.compile(r"Ans(?:wer)?\s*[:.\-]?\s*\(?([A-Da-d])\)?", re.I)

    for ch in chunks:
        txt = ch.text or ""
        for m in pattern.finditer(txt):
            stmt = re.sub(r"\s+", " ", m.group(1)).strip()
            opts = [re.sub(r"\s+", " ", m.group(k)).strip() for k in range(2, 6)]
            tail = txt[m.end() : m.end() + 180]
            ans_m = ans_pattern.search(tail)
            if not ans_m:
                continue
            correct_idx = "ABCD".index(ans_m.group(1).upper())
            extracted.append({
                "statement": stmt,
                "options": opts,
                "correctIndex": correct_idx,
                "explanation": [
                    f"Extracted directly from page {ch.page_number} of the uploaded study material. Verified answer key in document: Option {'ABCD'[correct_idx]}."
                ],
                "questionType": "SINGLE_CORRECT",
                "sourceType": "MATERIAL_EXTRACTED",
                "chunk": ch,
            })
    return extracted


def _synthesize_batch_with_llm(
    exam_id: str,
    canonical_subject_id: str,
    chunks: List[DocumentChunk],
    mode_tag: str,  # "MATERIAL_ADAPTED" | "AI_GENERATED"
    difficulty: str,
    question_type: str,
    chapter_name: Optional[str],
    topic_name: Optional[str],
    needed: int,
    existing_norms: List[str],
) -> List[Dict[str, Any]]:
    """
    Use Qwen/Qwen2.5-1.5B-Instruct with TRUE left-padded GPU batching on Apple M5 MPS.
    Each lane receives a distinct excerpt + distinct question angle so 5, 10, 20, or 25
    diverse, grounded MCQs generate in ~6–10 seconds in a single batched forward pass.
    """
    t_start = time.time()
    profile = EXAM_PROFILES.get(exam_id, EXAM_PROFILES["jee-main"])
    subject_meta = CANONICAL_SUBJECTS.get(canonical_subject_id, {"name": canonical_subject_id})
    subject_name = subject_meta["name"]

    if question_type not in profile["supported_mcq_formats"]:
        question_type = profile["default_mcq_format"]

    all_passage_texts = [ch.text for ch in chunks if ch.text]
    if not all_passage_texts:
        raise ValueError("Uploaded PDF lacks readable text chunks for MCQ generation.")

    if mode_tag == "MATERIAL_ADAPTED":
        mode_directive = "Adapt a concept, law, definition, or formula from the excerpt into a practice MCQ."
    else:
        mode_directive = "Create a NEW original MCQ inspired by the excerpt (do not copy verbatim)."

    msq_instruction = (
        '"questionType":"MULTIPLE_CORRECT","correctOptions":[0,1] (zero-based 0-3, 2-3 correct), mark "(One or more correct)" in stem'
        if question_type == "MULTIPLE_CORRECT"
        else '"questionType":"SINGLE_CORRECT","correctIndex":0 (ZERO-BASED integer: 0, 1, 2, or 3 — never 4)'
    )

    system_prompt = (
        "You are a competitive exam MCQ author. Output ONLY ONE compact valid JSON object — no markdown, no extra text. "
        "Keep statement <= 28 words, each option <= 10 words, explanation to 1 short sentence. "
        "Never generate fill-in-the-blank, descriptive, or open numerical questions."
    )

    focus_chapter = chapter_name or (chunks[0].chapter_title if chunks else subject_name)
    focus_topic = topic_name or ""

    def _build_lane_prompt(lane_idx: int) -> Tuple[str, DocumentChunk]:
        src_chunk = chunks[lane_idx % len(chunks)]
        excerpt = src_chunk.text[:320].rsplit(" ", 1)[0] if len(src_chunk.text) > 320 else src_chunk.text
        angle = _QUESTION_ANGLES[lane_idx % len(_QUESTION_ANGLES)]
        topic_line = f" | Topic: {focus_topic}" if focus_topic else ""
        prompt = (
            f"Exam: {profile['abbreviation']} | Subject: {subject_name} | Chapter: {focus_chapter}{topic_line} | Difficulty: {difficulty}\n"
            f"Variation #{lane_idx + 1} Angle: {angle}\n"
            f"Format: {msq_instruction}\n"
            f"Task: {mode_directive}\n"
            f"Excerpt (p.{src_chunk.page_number}): {excerpt}\n"
            f'JSON: {{"questionType":"{question_type}","topic":"short topic","statement":"complete question ending with ?","options":["first choice text","second choice text","third choice text","fourth choice text"],"correctIndex":0,"correctOptions":[0],"explanation":["1 short step"]}}'
        )
        return prompt, src_chunk

    validated_results: List[Dict[str, Any]] = []
    seen_norms = list(existing_norms)

    # Offset lane selection by already-existing questions so subsequent calls pick fresh angles & chunks
    lane_offset = len(seen_norms)
    # Single primary GPU batch with generous overshoot so 5, 10, 20, or 25 MCQs finish in ONE pass (~6-10s on M5 MPS)
    if needed <= 2:
        primary_count = 6
    elif needed <= 5:
        primary_count = needed + 4
    elif needed <= 10:
        primary_count = needed + 6
    else:
        primary_count = min(needed + 10, 35)
    lane_specs = [_build_lane_prompt(lane_offset + i) for i in range(primary_count)]
    prompts = [spec[0] for spec in lane_specs]
    lane_chunks = [spec[1] for spec in lane_specs]

    # Single batched call with 240 tokens (prevents JSON truncation while staying ~6-10s on M5 MPS)
    raw_outputs = _run_llm_chat_batch(system_prompt, prompts, max_new_tokens=240, temperature=0.65)

    for idx, raw in enumerate(raw_outputs):
        if len(validated_results) >= needed:
            break
        parsed = _extract_json_payload(raw)
        candidates = []
        if isinstance(parsed, dict):
            if parsed.get("insufficient_context"):
                logger.warning("Lane %d insufficient_context: %s", idx, parsed.get("reason"))
                continue
            candidates = [parsed]
        elif isinstance(parsed, list):
            candidates = parsed[:1]
        else:
            logger.warning("Lane %d JSON parse failed. Raw=%r", idx, raw[:180])
        for cand in candidates:
            ok, cleaned, _ = validate_mcq_candidate(
                cand=cand,
                exam_id=exam_id,
                requested_question_type=question_type,
                passages=[lane_chunks[idx].text] + all_passage_texts[:2],
                existing_norms=seen_norms,
            )
            if ok and cleaned:
                stmt_norm = _normalize_text(cleaned["statement"])
                seen_norms.append(stmt_norm)
                existing_norms.append(stmt_norm)
                cleaned["sourceType"] = mode_tag
                cleaned["chunk"] = lane_chunks[idx]
                validated_results.append(cleaned)
                break
            logger.warning("Rejected lane %d: %s", idx, _)

    # Skip a second GPU round unless we have almost no results and are still well within budget
    shortfall = needed - len(validated_results)
    elapsed = time.time() - t_start
    if shortfall > 0 and (len(validated_results) < max(1, int(needed * 0.5)) or elapsed < 5.5):
        topup_n = max(6, min(shortfall + 4, 12)) if len(validated_results) == 0 else min(shortfall + 3, 12)
        top_specs = [_build_lane_prompt(lane_offset + primary_count + i) for i in range(topup_n)]
        top_raw = _run_llm_chat_batch(
            system_prompt,
            [s[0] for s in top_specs],
            max_new_tokens=240,
            temperature=0.8,
        )
        for idx, raw in enumerate(top_raw):
            if len(validated_results) >= needed:
                break
            parsed = _extract_json_payload(raw)
            if isinstance(parsed, dict) and not parsed.get("insufficient_context"):
                ok, cleaned, _ = validate_mcq_candidate(
                    cand=parsed,
                    exam_id=exam_id,
                    requested_question_type=question_type,
                    passages=[top_specs[idx][1].text] + all_passage_texts[:2],
                    existing_norms=seen_norms,
                )
                if ok and cleaned:
                    stmt_norm = _normalize_text(cleaned["statement"])
                    seen_norms.append(stmt_norm)
                    existing_norms.append(stmt_norm)
                    cleaned["sourceType"] = mode_tag
                    cleaned["chunk"] = top_specs[idx][1]
                    validated_results.append(cleaned)

    logger.info(
        "Generated %d/%d %s MCQs (%s) via batched MPS in %.2fs",
        len(validated_results),
        needed,
        mode_tag,
        exam_id,
        time.time() - t_start,
    )

    # Raise only if BOTH extraction and LLM adaptation produced zero valid results
    if not validated_results and mode_tag != "MATERIAL_ADAPTED":
        raise ValueError("Uploaded PDF lacks sufficient content to generate grounded MCQs for this selection.")

    return validated_results


def generate_mcqs_from_document_rag(
    db: Session,
    doc: Document,
    exam_id: str,
    canonical_subject_id: str,
    difficulty: str = "MEDIUM",
    question_source: str = "BOTH",  # "MATERIAL_BASED" | "AI_GENERATED" | "BOTH"
    question_type: str = "SINGLE_CORRECT",
    chapter_name: Optional[str] = None,
    topic_name: Optional[str] = None,
    count: int = 5,
    existing_statements: Optional[List[str]] = None,
) -> List[Dict[str, Any]]:
    """
    Execute the complete decoupled RAG + Generative AI MCQ pipeline for a processed uploaded PDF.
    """
    count = max(1, min(int(count or 5), 25))
    existing_norms = [_normalize_text(s) for s in (existing_statements or []) if s]

    query_text = " ".join(p for p in [chapter_name, topic_name, CANONICAL_SUBJECTS.get(canonical_subject_id, {}).get("name", "")] if p)
    chunks = retrieve_relevant_chunks(
        db=db,
        document_id=doc.id,
        query=query_text,
        chapter_title=chapter_name,
        topic_name=topic_name,
        top_k=max(6, min(count, 20)),
    )
    if not chunks:
        raise ValueError(f"Document '{doc.title}' has no indexed text chunks available for generation.")

    q_src = (question_source or "BOTH").upper()
    if q_src not in ("MATERIAL_BASED", "AI_GENERATED", "BOTH"):
        q_src = "BOTH"

    results: List[Dict[str, Any]] = []

    if q_src in ("MATERIAL_BASED", "BOTH"):
        mat_target = count if q_src == "MATERIAL_BASED" else max(1, count // 2)

        # 1. Try deterministic extraction of verbatim MCQs present in the PDF
        mcq_chunks = retrieve_relevant_chunks(
            db=db,
            document_id=doc.id,
            query=query_text,
            chapter_title=chapter_name,
            topic_name=topic_name,
            top_k=8,
            prefer_mcq_blocks=True,
        )
        extracted_candidates = _extract_mcqs_with_regex(mcq_chunks)
        for ext in extracted_candidates:
            if len(results) >= mat_target:
                break
            ok, cleaned, _ = validate_mcq_candidate(
                cand=ext,
                exam_id=exam_id,
                requested_question_type=question_type,
                passages=[ext["chunk"].text],
                existing_norms=existing_norms,
            )
            if ok and cleaned:
                existing_norms.append(_normalize_text(cleaned["statement"]))
                cleaned["sourceType"] = "MATERIAL_EXTRACTED"
                cleaned["chunk"] = ext["chunk"]
                results.append(cleaned)

        # 2. Adapt concepts/theory from uploaded material chunks via LLM for any remaining material slots
        remaining_mat = mat_target - len(results)
        if remaining_mat > 0:
            adapted = _synthesize_batch_with_llm(
                exam_id=exam_id,
                canonical_subject_id=canonical_subject_id,
                chunks=chunks,
                mode_tag="MATERIAL_ADAPTED",
                difficulty=difficulty,
                question_type=question_type,
                chapter_name=chapter_name,
                topic_name=topic_name,
                needed=remaining_mat,
                existing_norms=existing_norms,
            )
            results.extend(adapted)

    if q_src in ("AI_GENERATED", "BOTH"):
        # For BOTH mode: fill all the way to `count` regardless of how many
        # material-based questions were produced (handles cases where extraction
        # yields fewer than count // 2).
        ai_target = count if q_src == "AI_GENERATED" else max(0, count - len(results))
        if ai_target > 0:
            ai_items = _synthesize_batch_with_llm(
                exam_id=exam_id,
                canonical_subject_id=canonical_subject_id,
                chunks=chunks,
                mode_tag="AI_GENERATED",
                difficulty=difficulty,
                question_type=question_type,
                chapter_name=chapter_name,
                topic_name=topic_name,
                needed=ai_target,
                existing_norms=existing_norms,
            )
            results.extend(ai_items)

    if not results:
        raise ValueError(
            "Unable to generate validated MCQs grounded in this document selection. "
            "Try selecting a broader chapter or ensure the PDF contains clear explanatory text."
        )

    return results
