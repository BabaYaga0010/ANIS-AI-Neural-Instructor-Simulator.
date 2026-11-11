import os
import tempfile

import pytest

_tmp = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
from cryptography.fernet import Fernet  # noqa: E402

os.environ["VT_DB_PATH"] = _tmp.name
os.environ["SECRET_KEY"] = "test-secret"
os.environ["ADMIN_EMAILS"] = "admin@supmti.ac.ma"
os.environ["BUDGET_TOKENS_PER_USER"] = "1000"
os.environ["VT_ENCRYPTION_KEY"] = Fernet.generate_key().decode()
os.environ["ASSISTANT_API_KEY"] = ""
os.environ["VLM_API_KEY"] = ""
os.environ["SEED_ADMIN"] = "0"
os.environ.pop("SUPNTI_STRICT", None)

import sqlite3  # noqa: E402

from fastapi.testclient import TestClient  # noqa: E402
from sqlmodel import SQLModel  # noqa: E402

from app import seed  # noqa: E402
from app.db import engine  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture(autouse=True)
def fresh_db():
    """Single-profile install: every test gets a clean DB (modules+sessions seeded, no profile)."""
    SQLModel.metadata.drop_all(engine)
    with sqlite3.connect(os.environ["VT_DB_PATH"]) as con:
        con.execute("DROP TABLE IF EXISTS transcript_fts")
        con.execute("DROP TABLE IF EXISTS notes_fts")
    seed.main()
    yield


@pytest.fixture()
def client():
    with TestClient(app) as c:
        yield c


def signup_verify_login(client, username="etudiant", email="etudiant@supmti.ac.ma",
                        password="motdepasse10!"):
    r = client.post("/api/auth/signup", json={"username": username, "email": email,
                                              "password": password, "full_name": "Test Etudiant"})
    assert r.status_code == 201, r.text
    from app import config
    token = None
    with open(config.DEV_INBOX) as f:
        for line in f:
            if email in line:
                token = line.rsplit("token=", 1)[1].strip()
    assert token
    r = client.get(f"/api/auth/verify?token={token}", follow_redirects=False)
    assert r.status_code == 302
    r = client.post("/api/auth/login", json={"username": username, "password": password})
    assert r.status_code == 200
    return r.json()["access_token"]
