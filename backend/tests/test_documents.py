import pymupdf as fitz
from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.services.rag_service import extract_and_structure_pdf

client = TestClient(app)


def _make_pdf_bytes(pages: list[str]) -> bytes:
    doc = fitz.open()
    for text in pages:
        page = doc.new_page()
        page.insert_text((50, 72), text, fontsize=11)
    data = doc.tobytes()
    doc.close()
    return data


def _make_scanned_pdf_bytes(text: str) -> bytes:
    """Render text to a PNG raster image embedded inside a PDF (simulating a scanned PDF without text layer)."""
    src = fitz.open()
    src_page = src.new_page()
    src_page.insert_text((60, 120), text, fontsize=20)
    pix = src_page.get_pixmap(dpi=150)
    img_bytes = pix.tobytes("png")
    src.close()

    scanned = fitz.open()
    page = scanned.new_page(width=pix.width, height=pix.height)
    page.insert_image(page.rect, stream=img_bytes)
    out = scanned.tobytes()
    scanned.close()
    return out


def test_list_documents_api():
    res = client.get("/api/documents?examId=jee-main")
    assert res.status_code == 200
    assert isinstance(res.json(), list)


def test_pdf_extraction_structure_and_ocr(tmp_path):
    pdf_path = tmp_path / "thermodynamics_notes.pdf"
    pdf_path.write_bytes(_make_pdf_bytes([
        "Chapter 1: First Law of Thermodynamics\n\n"
        "1.1 Internal Energy and Heat\n"
        "The first law of thermodynamics states dQ = dU + dW. For an ideal gas, internal energy U depends only on temperature T.\n"
        "In an isothermal process, dT = 0 so dU = 0 and heat absorbed equals work done by the gas.",
        "1.2 Specific Heats Mayer Relation\n"
        "For one mole of an ideal gas, Cp - Cv = R where R is the universal gas constant. "
        "Q1. What is dU during isothermal expansion of an ideal gas?\n(A) Zero\n(B) Positive\n(C) Negative\n(D) Equal to dW\nAnswer: (A)",
    ]))

    parsed = extract_and_structure_pdf(str(pdf_path), "Thermodynamics Notes")
    assert parsed["page_count"] == 2
    assert parsed["ocr_used"] is False
    assert len(parsed["chapters"]) >= 1
    assert len(parsed["chunks"]) >= 2
    assert any(c["is_mcq_block"] for c in parsed["chunks"])
    assert len(parsed["chunks"][0]["embedding"]) == 384

    # Scanned image PDF OCR test
    scanned_path = tmp_path / "scanned_ohms_law.pdf"
    scanned_path.write_bytes(_make_scanned_pdf_bytes(
        "Chapter 1 Electricity\nOhm Law states V equals I times R.\nResistance is measured in Ohms."
    ))
    ocr_parsed = extract_and_structure_pdf(str(scanned_path), "Scanned Ohms Law")
    assert ocr_parsed["ocr_used"] is True
    combined_ocr = " ".join(c["text"] for c in ocr_parsed["chunks"]).lower()
    assert "ohm" in combined_ocr or "resistance" in combined_ocr


def test_blank_pdf_fails_gracefully(tmp_path):
    blank_doc = fitz.open()
    blank_doc.new_page()
    blank_bytes = blank_doc.tobytes()
    blank_doc.close()

    res = client.post(
        "/api/documents/upload",
        data={"examId": "jee-main", "subjectId": "sub-phy"},
        files={"file": ("empty_scan.pdf", blank_bytes, "application/pdf")},
    )
    assert res.status_code == 201
    body = res.json()
    assert body["status"] == "FAILED"
    assert body["errorMessage"]

    # Attempting generation on FAILED document must return a clear 400 error (never silent fallback)
    gen_res = client.post(
        "/api/questions/generate",
        json={
            "examId": "jee-main",
            "subjectId": "sub-phy",
            "sourceDocumentId": body["id"],
            "count": 2,
            "questionSource": "AI_GENERATED",
        },
    )
    assert gen_res.status_code == 400
    client.delete(f"/api/documents/{body['id']}")
