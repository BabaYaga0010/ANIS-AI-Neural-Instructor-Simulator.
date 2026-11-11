from fastapi import APIRouter, Depends
from pydantic import BaseModel

from .. import memory
from ..deps import rate_limit
from ..models import User

router = APIRouter(prefix="/api", tags=["memory"])


class MemoryIn(BaseModel):
    content: str


@router.get("/memory")
def get_memory(user: User = Depends(rate_limit)):
    return {"content": memory.read(), "path": "data/memory.md"}


@router.put("/memory")
def put_memory(body: MemoryIn, user: User = Depends(rate_limit)):
    memory.write(body.content)
    return {"content": memory.read(), "ok": True}
