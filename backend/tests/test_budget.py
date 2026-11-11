import uuid
from datetime import datetime, timezone

from sqlmodel import Session as OrmSession

from app.db import engine
from app.models import BudgetLedger, User
from tests.conftest import signup_verify_login


def test_budget_cap_enforced(client):
    email = f"budget-{uuid.uuid4().hex[:8]}@supmti.ac.ma"
    token = signup_verify_login(client, email=email, password="motdepasse10!")
    # exhaust the 1000-token monthly cap directly in the ledger
    from sqlmodel import select
    with OrmSession(engine) as db:
        u = db.exec(select(User).where(User.email == email)).one()
        db.add(BudgetLedger(user_id=u.id, tokens=1000, created_at=datetime.now(timezone.utc)))
        db.commit()
    r = client.post("/api/ask", json={"question": "c'est quoi le cycle de vie ?"},
                    headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 429
    assert r.json()["detail"]["error"]["code"] == "budget_exceeded"


def test_ask_demo_answer_with_sources(client):
    email = f"ask-{uuid.uuid4().hex[:8]}@supmti.ac.ma"
    token = signup_verify_login(client, email=email, password="motdepasse10!")
    r = client.post("/api/ask", json={"question": "cycle de vie onCreate onResume"},
                    headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 200
    body = r.json()
    assert body["tokens_used"] == 0
    assert body["mode"] == "demo-answer"
    assert body["sources"], "expected sources"
    assert "demo-answer" in body["answer_md"]
