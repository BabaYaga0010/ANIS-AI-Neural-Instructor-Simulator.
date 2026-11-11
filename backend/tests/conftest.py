import os
import tempfile

import pytest

_tmp = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
os.environ["VT_DB_PATH"] = _tmp.name
os.environ["SECRET_KEY"] = "test-secret"
os.environ["ADMIN_EMAILS"] = "admin@supmti.ac.ma"
os.environ["BUDGET_TOKENS_PER_USER"] = "1000"

from fastapi.testclient import TestClient  # noqa: E402

from app import seed  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def seeded():
    seed.main()
    yield


@pytest.fixture()
def client():
    with TestClient(app) as c:
        yield c


def signup_verify_login(client, email="etudiant@supmti.ac.ma", password="motdepasse10!"):
    r = client.post("/api/auth/signup", json={"email": email, "password": password, "full_name": "Test Etudiant"})
    assert r.status_code in (201, 409)
    # pull token from dev inbox
    from app import config
    token = None
    with open(config.DEV_INBOX) as f:
        for line in f:
            if email in line:
                token = line.rsplit("token=", 1)[1].strip()
    assert token
    r = client.get(f"/api/auth/verify?token={token}", follow_redirects=False)
    assert r.status_code == 302
    r = client.post("/api/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200
    return r.json()["access_token"]
