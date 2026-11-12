from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from . import config
from .db import init_db
from .routers import admin, ask, assistant, auth, documents, ingest, memory, modules, quiz, search, sessions, settings

app = FastAPI(title="Virtual Teacher API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[config.FRONTEND_ORIGIN],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(Exception)
async def unhandled(request: Request, exc: Exception):
    import uuid
    record_id = uuid.uuid4().hex[:12]
    return JSONResponse(status_code=500,
                        content={"error": {"code": "internal", "message": "Internal error",
                                           "record_id": record_id}})


for r in (auth.router, modules.router, sessions.router, ingest.router, ask.router, assistant.router,
          quiz.router, search.router, documents.router, admin.router, settings.router, memory.router):
    app.include_router(r)


@app.on_event("startup")
def _startup():
    config.DATA_DIR.mkdir(parents=True, exist_ok=True)
    init_db()
