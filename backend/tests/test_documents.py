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
    
    # Check that documents returned contain authentic extracted chapters
    all_chapter_names = [c["name"] for d in docs for c in d.get("extractedChapters", [])]
    assert any("Chemical Bonding" in name or "Coordination" in name for name in all_chapter_names)
    assert any("Vectors" in name or "Dot" in name or "Planes" in name for name in all_chapter_names)

def test_vector_chapter_extraction():
    chapters = process_pdf_document(
        "uploads/doc-1fd017c2_Cengage vector and 3D geometry blunt library.pdf",
        "Cengage vector and 3D geometry blunt library"
    )
    assert len(chapters) == 7
    names = [c["name"] for c in chapters]
    assert "Introduction to Vectors & 3D Coordinates" in names
    assert "Dot (Scalar) Product & Projections" in names
    assert "Vector (Cross) Product & Geometrical Applications" in names
    assert "Scalar & Vector Triple Products" in names
    assert "Straight Lines in Three-Dimensional Space" in names
    assert "Planes in Three-Dimensional Space" in names
    assert "Line-Plane Intersections & Spheres in 3D" in names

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
