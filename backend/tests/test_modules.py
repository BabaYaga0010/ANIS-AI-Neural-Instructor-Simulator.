from tests.conftest import signup_verify_login


def auth(client):
    return {"Authorization": f"Bearer {signup_verify_login(client)}"}


def test_list_modules_seeded(client):
    h = auth(client)
    r = client.get("/api/modules", headers=h)
    assert r.status_code == 200
    mods = {m["code"]: m for m in r.json()}
    assert {"RT301", "DM210"} <= set(mods)
    m = mods["RT301"]
    assert m["professor"] == "Pr. Bennani"
    for field in ("professor_email", "support_note", "semester", "description", "color"):
        assert field in m


def test_create_module_201_and_normalized(client):
    h = auth(client)
    r = client.post("/api/modules", headers=h, json={
        "code": "gi450 ", "name": "Génie logiciel", "professor": "Pr. X",
        "professor_email": "x@supmti.ac.ma", "support_note": "polycopié ch.1-4",
        "color": "#10b981", "semester": "S5", "description": "Cours de GL"})
    assert r.status_code == 201, r.text
    body = r.json()
    assert body["code"] == "GI450"
    assert body["support_note"] == "polycopié ch.1-4"
    assert body["semester"] == "S5"
    r = client.get("/api/modules", headers=h)
    assert any(m["code"] == "GI450" for m in r.json())


def test_create_duplicate_code_409(client):
    h = auth(client)
    r = client.post("/api/modules", headers=h, json={"code": "rt301", "name": "Dup"})
    assert r.status_code == 409
    assert r.json()["detail"]["error"]["code"] == "duplicate"


def test_patch_module(client):
    h = auth(client)
    mods = client.get("/api/modules", headers=h).json()
    mid = next(m["id"] for m in mods if m["code"] == "RT301")
    r = client.patch(f"/api/modules/{mid}", headers=h,
                     json={"professor_email": "bennani@supmti.ac.ma", "semester": "S5",
                           "support_note": "voir Moodle"})
    assert r.status_code == 200
    assert r.json()["professor_email"] == "bennani@supmti.ac.ma"
    assert r.json()["support_note"] == "voir Moodle"
    # code change clash → 409
    r = client.patch(f"/api/modules/{mid}", headers=h, json={"code": "DM210"})
    assert r.status_code == 409
    r = client.patch("/api/modules/99999", headers=h, json={"name": "x"})
    assert r.status_code == 404


def test_delete_module_204(client):
    h = auth(client)
    r = client.post("/api/modules", headers=h, json={"code": "TMP100", "name": "Temp"})
    mid = r.json()["id"]
    r = client.delete(f"/api/modules/{mid}", headers=h)
    assert r.status_code == 204
    r = client.delete(f"/api/modules/{mid}", headers=h)
    assert r.status_code == 404


def test_delete_module_in_use_409(client):
    h = auth(client)
    mods = client.get("/api/modules", headers=h).json()
    rt301 = next(m["id"] for m in mods if m["code"] == "RT301")
    r = client.delete(f"/api/modules/{rt301}", headers=h)
    assert r.status_code == 409
    assert r.json()["detail"]["error"]["code"] == "module_in_use"


def test_delete_document(client, tmp_path):
    h = auth(client)
    r = client.post("/api/documents", headers=h,
                    data={"module_id": "1", "type": "support"},
                    files={"file": ("support.pdf", b"%PDF-1.4 fake", "application/pdf")})
    assert r.status_code == 201, r.text
    did = r.json()["id"]
    r = client.delete(f"/api/documents/{did}", headers=h)
    assert r.status_code == 204
    r = client.get(f"/api/documents/{did}", headers=h)
    assert r.status_code == 404
    r = client.delete(f"/api/documents/{did}", headers=h)
    assert r.status_code == 404


def test_modules_require_auth(client):
    assert client.get("/api/modules").status_code == 401
    assert client.post("/api/modules", json={"code": "X1", "name": "x"}).status_code == 401
