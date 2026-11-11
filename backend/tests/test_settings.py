from tests.conftest import signup_verify_login


def _auth(client):
    token = signup_verify_login(client)
    return {"Authorization": f"Bearer {token}"}


def test_settings_ai_roundtrip_with_key_hint(client):
    h = _auth(client)
    # initially: no profile key
    r = client.get("/api/settings/ai", headers=h)
    assert r.status_code == 200
    assert r.json()["assistant"]["has_key"] is False
    assert r.json()["assistant"]["key_hint"] == ""

    secret = "sk-test-1234567890abcdefgh"
    r = client.put("/api/settings/ai", json={
        "assistant": {"endpoint": "https://llm.example.com/v1", "model": "my-model", "api_key": secret},
        "vlm": {"api_key": "vlm-secret-key-9999"},
    }, headers=h)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["assistant"]["has_key"] is True
    assert body["assistant"]["endpoint"] == "https://llm.example.com/v1"
    assert body["assistant"]["model"] == "my-model"
    hint = body["assistant"]["key_hint"]
    assert hint.startswith("sk-t") and hint.endswith("efgh")
    assert secret not in r.text  # never echo the full key
    assert body["vlm"]["has_key"] is True
    assert "vlm-secret-key-9999" not in r.text

    # persisted across GETs
    r = client.get("/api/settings/ai", headers=h)
    assert r.json()["assistant"]["key_hint"] == hint

    # empty api_key clears the key
    r = client.put("/api/settings/ai", json={"assistant": {"api_key": ""}}, headers=h)
    assert r.json()["assistant"]["has_key"] is False
    assert r.json()["assistant"]["key_hint"] == ""
    # vlm key untouched
    assert r.json()["vlm"]["has_key"] is True


def test_settings_ai_test_no_key(client):
    h = _auth(client)
    r = client.post("/api/settings/ai/test", json={"which": "assistant"}, headers=h)
    assert r.status_code == 200
    assert r.json() == {"ok": False, "error": "no_key"}


def test_settings_ai_test_unreachable_endpoint(client):
    h = _auth(client)
    client.put("/api/settings/ai", json={
        "assistant": {"endpoint": "http://127.0.0.1:9/v1", "model": "m", "api_key": "sk-x" * 4}},
        headers=h)
    r = client.post("/api/settings/ai/test", json={"which": "assistant"}, headers=h)
    assert r.status_code == 200
    body = r.json()
    assert body["ok"] is False
    assert body["error"]
    assert body["source"] == "profile"


def test_settings_ai_test_validation(client):
    h = _auth(client)
    r = client.post("/api/settings/ai/test", json={"which": "bogus"}, headers=h)
    assert r.status_code == 400


def test_settings_requires_auth(client):
    assert client.get("/api/settings/ai").status_code == 401
    assert client.put("/api/settings/ai", json={}).status_code == 401
    assert client.post("/api/settings/ai/test", json={"which": "vlm"}).status_code == 401
