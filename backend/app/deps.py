import threading
import time

from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlmodel import select

from . import config
from .db import get_session
from .models import BudgetLedger, User
from .security import decode_token

bearer = HTTPBearer(auto_error=False)


def current_user(creds: HTTPAuthorizationCredentials | None = Depends(bearer),
                 db=Depends(get_session)) -> User:
    if creds is None:
        raise HTTPException(401, detail={"error": {"code": "unauthorized", "message": "Missing bearer token"}})
    uid = decode_token(creds.credentials)
    if uid is None:
        raise HTTPException(401, detail={"error": {"code": "unauthorized", "message": "Invalid or expired token"}})
    user = db.get(User, uid)
    if user is None:
        raise HTTPException(401, detail={"error": {"code": "unauthorized", "message": "Unknown user"}})
    return user


def require_admin(user: User = Depends(current_user)) -> User:
    if user.role != "admin":
        raise HTTPException(403, detail={"error": {"code": "forbidden", "message": "Admin only"}})
    return user


def require_verified(user: User = Depends(current_user)) -> User:
    if not user.verified:
        raise HTTPException(403, detail={"error": {"code": "unverified", "message": "Email not verified"}})
    return user


# --- in-memory sliding window rate limiter: 30 req/min per user
class SlidingWindow:
    def __init__(self, limit: int, window_s: float = 60.0):
        self.limit = limit
        self.window = window_s
        self.hits: dict[int, list[float]] = {}
        self.lock = threading.Lock()

    def check(self, key: int) -> bool:
        now = time.time()
        with self.lock:
            lst = [t for t in self.hits.get(key, []) if now - t < self.window]
            if len(lst) >= self.limit:
                self.hits[key] = lst
                return False
            lst.append(now)
            self.hits[key] = lst
            return True


rate_limiter = SlidingWindow(config.RATE_LIMIT_PER_MIN, 60.0)


def rate_limit(user: User = Depends(current_user)) -> User:
    if not rate_limiter.check(user.id):
        raise HTTPException(429, detail={"error": {"code": "rate_limited", "message": "30 req/min max"}})
    return user


# --- monthly token budget
def month_start():
    from datetime import datetime, timezone
    now = datetime.now(timezone.utc)
    return now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)


def tokens_spent_this_month(db, user_id: int) -> int:
    rows = db.exec(select(BudgetLedger).where(BudgetLedger.user_id == user_id,
                                              BudgetLedger.created_at >= month_start())).all()
    return sum(r.tokens for r in rows)


def remaining_budget(db, user_id: int) -> int:
    return max(0, config.BUDGET_TOKENS_PER_USER - tokens_spent_this_month(db, user_id))


def check_budget(db, user_id: int):
    if remaining_budget(db, user_id) <= 0:
        raise HTTPException(429, detail={"error": {"code": "budget_exceeded",
                                                   "message": "Monthly token budget exhausted"}})


def record_tokens(db, user_id: int, tokens: int):
    db.add(BudgetLedger(user_id=user_id, tokens=tokens))
    db.commit()
