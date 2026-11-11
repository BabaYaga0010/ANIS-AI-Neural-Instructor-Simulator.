import uuid

from tests.conftest import signup_verify_login


def test_signup_allows_non_supmti_by_default(client):
    r = client.post("/api/auth/signup", json={"username": "gmailuser1", "email": "x@gmail.com",
                                              "password": "motdepasse10!", "full_name": "X"})
    assert r.status_code == 201


def test_signup_strict_supmti(client, monkeypatch):
    from app import config
    monkeypatch.setattr(config, "SUPNTI_STRICT", True)
    r = client.post("/api/auth/signup", json={"username": "gmailuser2", "email": "x@gmail.com",
                                              "password": "motdepasse10!", "full_name": "X"})
    assert r.status_code == 400
    assert r.json()["detail"]["error"]["code"] == "invalid_email"


def test_signup_weak_password(client):
    r = client.post("/api/auth/signup", json={"username": "weakpassuser", "email": "a@supmti.ac.ma",
                                              "password": "short", "full_name": "X"})
    assert r.status_code == 400


def test_signup_invalid_username(client):
    r = client.post("/api/auth/signup", json={"username": "ab", "email": "a@supmti.ac.ma",
                                              "password": "motdepasse10!"})
    assert r.status_code == 400
    assert r.json()["detail"]["error"]["code"] == "invalid_username"


def test_status_and_single_profile_409(client):
    assert client.get("/api/auth/status").json() == {"has_profile": False}
    r = client.post("/api/auth/signup", json={"username": "firstuser", "email": "first@supmti.ac.ma",
                                              "password": "motdepasse10!"})
    assert r.status_code == 201
    assert client.get("/api/auth/status").json() == {"has_profile": True}
    # second signup — even a different username/email — is rejected
    r = client.post("/api/auth/signup", json={"username": "seconduser", "email": "second@supmti.ac.ma",
                                              "password": "motdepasse10!"})
    assert r.status_code == 409
    assert r.json()["detail"]["error"]["code"] == "profile_exists"


def test_full_auth_flow(client):
    username = f"flow{uuid.uuid4().hex[:8]}"
    email = f"{username}@supmti.ac.ma"
    client.post("/api/auth/signup", json={"username": username, "email": email,
                                          "password": "motdepasse10!", "full_name": "Flow"})
    r = client.post("/api/auth/login", json={"username": username, "password": "motdepasse10!"})
    assert r.status_code == 403
    from app import config
    verify_token = None
    with open(config.DEV_INBOX) as f:
        for line in f:
            if email in line:
                verify_token = line.rsplit("token=", 1)[1].strip()
    client.get(f"/api/auth/verify?token={verify_token}", follow_redirects=False)
    r = client.post("/api/auth/login", json={"username": username, "password": "motdepasse10!"})
    assert r.status_code == 200
    token = r.json()["access_token"]
    r = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 200
    body = r.json()
    assert body["email"] == email
    assert body["username"] == username
    assert body["verified"] is True
    assert body["study"] is None
    r = client.get("/api/sessions", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 200
    assert r.json()["total"] >= 2


def test_onboard_stores_study(client):
    token = signup_verify_login(client)
    mods = client.get("/api/modules", headers={"Authorization": f"Bearer {token}"}).json()
    mid = mods[0]["id"]
    r = client.post("/api/auth/onboard",
                    json={"study": {"year": "2A", "field": "RT", "modules": [mid],
                                    "goals": ["réviser les réseaux"], "level": "débutant"},
                          "accent": "fr"},
                    headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["onboarded"] is True
    assert body["study"]["year"] == "2A"
    assert body["study"]["modules_interest"] == [mid]
    assert body["study"]["goals"] == ["réviser les réseaux"]
    assert mid in body["modules"]
    # persisted on /me
    r = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert r.json()["study"]["field"] == "RT"


def test_patch_me_study(client):
    token = signup_verify_login(client)
    r = client.patch("/api/auth/me",
                     json={"study": {"year": "3A", "field": "GL", "goals": ["valider le semestre"]}},
                     headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 200
    assert r.json()["study"]["year"] == "3A"
    assert r.json()["study"]["goals"] == ["valider le semestre"]


def test_me_requires_auth(client):
    assert client.get("/api/auth/me").status_code == 401
