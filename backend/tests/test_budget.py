import uuid
from datetime import datetime, timezone

from sqlmodel import Session as OrmSession
from sqlmodel import select

from app.db import engine
from app.models import BudgetLedger, User
from tests.conftest import signup_verify_login


def test_budget_cap_enforced(client):
    username = f"budget{uuid.uuid4().hex[:8]}"
    token = signup_verify_login(client, username=username, email=f"{username}@supmti.ac.ma",
                                password="motdepasse10!")
    # exhaust the 1000-token monthly cap directly in the ledger
    with OrmSession(engine) as db:
        u = db.exec(select(User).where(User.username == username)).one()
        db.add(BudgetLedger(user_id=u.id, tokens=1000, created_at=datetime.now(timezone.utc)))
        db.commit()
    r = client.post("/api/ask", json={"question": "c'est quoi le cycle de vie ?"},
                    headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 429
    assert r.json()["detail"]["error"]["code"] == "budget_exceeded"


def test_settings_test_endpoint_also_budget_capped(client):
    username = f"budget2{uuid.uuid4().hex[:8]}"
    token = signup_verify_login(client, username=username, email=f"{username}@supmti.ac.ma",
                                password="motdepasse10!")
    with OrmSession(engine) as db:
        u = db.exec(select(User).where(User.username == username)).one()
        db.add(BudgetLedger(user_id=u.id, tokens=1000, created_at=datetime.now(timezone.utc)))
        db.commit()
    r = client.post("/api/settings/ai/test", json={"which": "assistant"},
                    headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 429


def test_ask_demo_answer_with_sources(client):
    username = f"ask{uuid.uuid4().hex[:8]}"
    token = signup_verify_login(client, username=username, email=f"{username}@supmti.ac.ma",
                                password="motdepasse10!")
    r = client.post("/api/ask", json={"question": "cycle de vie onCreate onResume"},
                    headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 200
    body = r.json()
    assert body["tokens_used"] == 0
    assert body["mode"] == "demo-answer"
    assert body["source"] == "demo-answer"
    assert body["sources"], "expected sources"
    assert "demo-answer" in body["answer_md"]
