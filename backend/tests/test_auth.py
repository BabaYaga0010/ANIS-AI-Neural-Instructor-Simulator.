import uuid

from tests.conftest import signup_verify_login


def test_signup_rejects_non_supmti(client):
    r = client.post("/api/auth/signup", json={"email": "x@gmail.com", "password": "motdepasse10!", "full_name": "X"})
    assert r.status_code == 400


def test_signup_weak_password(client):
    r = client.post("/api/auth/signup", json={"email": "a@supmti.ac.ma", "password": "short", "full_name": "X"})
    assert r.status_code == 400


def test_full_auth_flow(client):
    email = f"flow-{uuid.uuid4().hex[:8]}@supmti.ac.ma"
    # unverified login -> 403
    client.post("/api/auth/signup", json={"email": email, "password": "motdepasse10!", "full_name": "Flow"})
    r = client.post("/api/auth/login", json={"email": email, "password": "motdepasse10!"})
    assert r.status_code == 403
    token = signup_verify_login(client, email=email, password="motdepasse10!")
    r = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 200
    assert r.json()["email"] == email
    assert r.json()["verified"] is True
    r = client.get("/api/sessions", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 200
    assert r.json()["total"] >= 2


def test_me_requires_auth(client):
    assert client.get("/api/auth/me").status_code == 401
