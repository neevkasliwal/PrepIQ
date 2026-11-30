import pytest
from fastapi.testclient import TestClient
from backend.app.main import app

client = TestClient(app)

def test_health():
    res = client.get("/health")
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "healthy"

def test_login_demo_user():
    res = client.post("/api/auth/login", json={
        "email": "aarav.sharma@prepiq.edu",
        "password": "MockPassword123"
    })
    assert res.status_code == 200
    data = res.json()
    assert "token" in data
    assert data["user"]["email"] == "aarav.sharma@prepiq.edu"
    assert data["user"]["name"] == "Aarav Sharma"

def test_login_invalid():
    res = client.post("/api/auth/login", json={
        "email": "wrong@example.com",
        "password": "badpassword"
    })
    assert res.status_code == 401

def test_register_and_get_profile():
    email = f"test_{pytest.importorskip('uuid').uuid4().hex[:6]}@example.com"
    reg_res = client.post("/api/auth/register", json={
        "name": "Integration Student",
        "email": email,
        "password": "TestPassword123!",
        "targetExamId": "jee-main",
        "examYear": 2025,
        "targetScore": 250
    })
    assert reg_res.status_code == 201
    token = reg_res.json()["token"]

    # Access /api/users/me with Bearer token
    me_res = client.get("/api/users/me", headers={"Authorization": f"Bearer {token}"})
    assert me_res.status_code == 200
    assert me_res.json()["email"] == email
