import uuid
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
    email = f"test_{uuid.uuid4().hex[:6]}@example.com"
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

    # Access /api/users/me with valid Bearer token
    me_res = client.get("/api/users/me", headers={"Authorization": f"Bearer {token}"})
    assert me_res.status_code == 200
    assert me_res.json()["email"] == email


def test_invalid_token_returns_401_not_demo_user():
    """
    A malformed or garbage Bearer token must return 401, not silently
    fall back to the demo user (security regression guard).
    """
    res = client.get("/api/users/me", headers={"Authorization": "Bearer obviously_invalid_token_xyz"})
    assert res.status_code == 401


def test_expired_or_wrong_signature_token_returns_401():
    """
    A JWT signed with a different key must return 401 on protected routes.
    """
    # Create a token with a different secret
    from jose import jwt as jose_jwt
    bad_token = jose_jwt.encode({"sub": "user-aarav-sharma", "exp": 9999999999}, "wrong-secret", algorithm="HS256")
    res = client.get("/api/users/me", headers={"Authorization": f"Bearer {bad_token}"})
    assert res.status_code == 401


def test_duplicate_registration_rejected():
    """Registering twice with the same email must return 400."""
    email = f"dup_{uuid.uuid4().hex[:6]}@example.com"
    payload = {
        "name": "Dup User",
        "email": email,
        "password": "TestPassword123!",
        "targetExamId": "neet",
    }
    first = client.post("/api/auth/register", json=payload)
    assert first.status_code == 201
    second = client.post("/api/auth/register", json=payload)
    assert second.status_code == 400


def test_register_short_password_rejected():
    res = client.post("/api/auth/register", json={
        "name": "Short Pass",
        "email": f"short_{uuid.uuid4().hex[:6]}@example.com",
        "password": "12",
    })
    assert res.status_code == 400
