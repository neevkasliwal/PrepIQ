import pytest
from fastapi.testclient import TestClient
from backend.app.main import app
from backend.app.services.document_service import process_pdf_document

client = TestClient(app)

def test_get_documents_api():
    res = client.get("/api/documents")
    assert res.status_code == 200
    docs = res.json()
    assert isinstance(docs, list)
    assert len(docs) > 0
    
    # Check that our uploaded or seeded document contains authentic chapters
    first_doc = docs[0]
    assert "extractedChapters" in first_doc
    assert len(first_doc["extractedChapters"]) > 1
    chapter_names = [c["name"] for c in first_doc["extractedChapters"]]
    assert any("Chemical Bonding" in name or "Coordination" in name for name in chapter_names)

def test_chapter_extraction_domain_matching():
    chapters = process_pdf_document(
        "uploads/doc-09612bde_Inorganic Chemistry V Joshi Cengage.pdf",
        "Inorganic Chemistry V Joshi Cengage"
    )
    assert len(chapters) == 12
    # Verify exact chapters from V Joshi Cengage index
    names = [c["name"] for c in chapters]
    assert "Chemical Bonding (Part-A)" in names
    assert "Coordination Compounds" in names
    assert "General Principles of Extraction of Metals (Metallurgy)" in names
    assert "Qualitative Inorganic Analysis" in names
    assert "s-Block Elements (Alkali & Alkaline Earth Metals)" in names
    assert "p-Block Elements (Groups 13 to 18)" in names
    assert "d-Block Elements (Transition Metals)" in names
    assert "Periodic Table & Periodic Properties" in names
    assert "Chemical Bonding (Part-B)" in names
    assert "Hydrogen and Its Compounds" in names
    assert "f-Block Elements (Lanthanoids & Actinoids)" in names
    assert "Quantum Numbers & Electronic Configuration" in names
