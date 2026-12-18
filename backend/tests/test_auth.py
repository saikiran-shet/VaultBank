from sqlalchemy import select

from app.core.database import SessionLocal
from app.models.entities import User
from tests.conftest import make_user


def test_register_hashes_password_with_argon2id(client):
    make_user(client)
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == "alice@example.com"))
        assert user.password_hash.startswith("$argon2id$")


def test_duplicate_email_rejected(client):
    make_user(client)
    r = client.post("/api/v1/auth/register", json={"full_name": "Alice", "email": "ALICE@example.com", "password": "another-long-pass"})
    assert r.status_code == 409


def test_weak_password_rejected(client):
    r = client.post("/api/v1/auth/register", json={"full_name": "Alice", "email": "a@example.com", "password": "short"})
    assert r.status_code == 422


def test_login_success_and_failure(client):
    make_user(client)
    ok = client.post("/api/v1/auth/login", json={"email": "alice@example.com", "password": "correct-horse-1"})
    assert ok.status_code == 200 and ok.json()["access_token"]
    bad = client.post("/api/v1/auth/login", json={"email": "alice@example.com", "password": "wrong-password"})
    assert bad.status_code == 401
    unknown = client.post("/api/v1/auth/login", json={"email": "nobody@example.com", "password": "wrong-password"})
    assert unknown.status_code == 401
    assert unknown.json()["detail"] == bad.json()["detail"]


def test_protected_routes_require_token(client):
    assert client.get("/api/v1/accounts").status_code == 401
    assert client.get("/api/v1/transactions").status_code == 401
    assert client.get("/api/v1/accounts", headers={"Authorization": "Bearer garbage"}).status_code == 401


def test_health(client):
    assert client.get("/health").json() == {"status": "ok"}
    assert client.get("/health/ready").status_code == 200
