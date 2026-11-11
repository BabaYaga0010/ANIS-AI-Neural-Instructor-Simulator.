from fastapi import APIRouter, Depends
from pydantic import BaseModel

from .. import ai_keys, rag
from ..db import get_session
from ..deps import check_budget, rate_limit, record_tokens, remaining_budget
from ..models import User

router = APIRouter(prefix="/api", tags=["assistant"])


class AskIn(BaseModel):
    question: str
    module_id: int | None = None
    session_id: int | None = None
    history: list[dict] | None = None


@router.post("/ask")
def ask(body: AskIn, user: User = Depends(rate_limit), db=Depends(get_session)):
    question = body.question.strip()
    if not question:
        from fastapi import HTTPException
        raise HTTPException(400, detail={"error": {"code": "validation", "message": "Question vide"}})
    check_budget(db, user.id)
    hits = rag.retrieve(db, question, body.module_id, body.session_id, k=6)
    ai = ai_keys.resolve(db, user.id)["assistant"]
    answer_md, sources, tokens, source = rag.answer(question, hits, db, body.module_id, body.session_id,
                                                    ai=ai, profile_id=user.id)
    record_tokens(db, user.id, tokens)
    return {"answer_md": answer_md, "sources": sources, "tokens_used": tokens,
            "remaining_budget": remaining_budget(db, user.id), "mode": source, "source": source}
