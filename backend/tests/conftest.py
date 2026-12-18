import os

os.environ.setdefault("SECRET_KEY", "test-secret-key-test-secret-key-123456")
os.environ.setdefault("DATABASE_URL", "postgresql+psycopg://vaultbank:vaultbank@localhost:5433/vaultbank_test")
os.environ["APP_ENV"] = "test"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import text  # noqa: E402

from app.core.database import Base, engine  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture(autouse=True)
def clean_db():
    Base.metadata.create_all(engine)
    with engine.begin() as conn:
        conn.execute(text("TRUNCATE ledger_entries, transfers, accounts, users CASCADE"))
    yield


@pytest.fixture
def client():
    return TestClient(app)


def make_user(client, email="alice@example.com", name="Alice Rao", password="correct-horse-1"):
    r = client.post("/api/v1/auth/register", json={"full_name": name, "email": email, "password": password})
    assert r.status_code == 201, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def make_account(client, headers, name="Main", balance="1000.00"):
    r = client.post("/api/v1/accounts", json={"account_name": name, "opening_balance": balance}, headers=headers)
    assert r.status_code == 201, r.text
    return r.json()


@pytest.fixture
def alice(client):
    return make_user(client)


@pytest.fixture
def bob(client):
    return make_user(client, "bob@example.com", "Bob Menon")
