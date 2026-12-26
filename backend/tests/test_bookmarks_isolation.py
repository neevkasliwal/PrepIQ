"""
Tests for bookmark and notebook user-isolation fixes.
Verifies that:
1. A user can only see their own notebooks and bookmarks.
2. A user cannot delete another user's bookmark.
3. A user cannot add a bookmark to another user's notebook.
"""
import uuid
import pytest
from fastapi.testclient import TestClient
from backend.app.main import app

client = TestClient(app)


def _register(prefix: str):
    email = f"{prefix}_{uuid.uuid4().hex[:6]}@example.com"
    res = client.post(
        "/api/auth/register",
        json={
            "name": f"Test {prefix}",
            "email": email,
            "password": "TestPassword123!",
            "targetExamId": "jee-main",
        },
    )
    assert res.status_code == 201
    data = res.json()
    return data["user"]["id"], {"Authorization": f"Bearer {data['token']}"}


def test_notebooks_isolated_per_user():
    _, h_a = _register("nb_a")
    _, h_b = _register("nb_b")

    # User A creates a notebook
    nb_res = client.post(
        "/api/notebooks",
        headers=h_a,
        json={"title": "User A Notebook", "description": "Private", "color": "#3b82f6"},
    )
    assert nb_res.status_code == 201
    nb_a_id = nb_res.json()["id"]

    # User B's notebook list must NOT contain User A's notebook
    b_nbs = client.get("/api/notebooks", headers=h_b).json()
    assert nb_a_id not in {nb["id"] for nb in b_nbs}

    # User A's list must contain it
    a_nbs = client.get("/api/notebooks", headers=h_a).json()
    assert nb_a_id in {nb["id"] for nb in a_nbs}


def test_bookmarks_isolated_per_user():
    _, h_a = _register("bk_a")
    _, h_b = _register("bk_b")

    # Create a notebook for User A
    nb = client.post(
        "/api/notebooks",
        headers=h_a,
        json={"title": "A Private NB", "description": "", "color": "#10b981"},
    ).json()

    # Bookmark a known PYQ question (seeded)
    bm_res = client.post(
        "/api/bookmarks",
        headers=h_a,
        json={"questionId": "seed-phy-lom-pyq-1", "notebookId": nb["id"]},
    )
    assert bm_res.status_code == 201
    bm_id = bm_res.json()["id"]

    # User B must not see User A's bookmark in their list
    b_bms = client.get("/api/bookmarks", headers=h_b).json()
    assert bm_id not in {b["id"] for b in b_bms}


def test_cannot_delete_other_users_bookmark():
    _, h_a = _register("del_a")
    _, h_b = _register("del_b")

    nb = client.post(
        "/api/notebooks",
        headers=h_a,
        json={"title": "A NB", "description": "", "color": "#6366f1"},
    ).json()

    bm_res = client.post(
        "/api/bookmarks",
        headers=h_a,
        json={"questionId": "seed-phy-lom-pyq-1", "notebookId": nb["id"]},
    )
    assert bm_res.status_code == 201
    bm_id = bm_res.json()["id"]

    # User B trying to delete User A's bookmark must get 403 or 404
    del_res = client.delete(f"/api/bookmarks/{bm_id}", headers=h_b)
    assert del_res.status_code in (403, 404)

    # Confirm it still exists for User A
    a_bms = client.get("/api/bookmarks", headers=h_a).json()
    assert bm_id in {b["id"] for b in a_bms}


def test_cannot_bookmark_into_other_users_notebook():
    _, h_a = _register("xnb_a")
    _, h_b = _register("xnb_b")

    # User A's notebook
    nb = client.post(
        "/api/notebooks",
        headers=h_a,
        json={"title": "A Only NB", "description": "", "color": "#f59e0b"},
    ).json()

    # User B tries to add a bookmark into User A's notebook → must be 403
    res = client.post(
        "/api/bookmarks",
        headers=h_b,
        json={"questionId": "seed-phy-lom-pyq-1", "notebookId": nb["id"]},
    )
    assert res.status_code == 403
