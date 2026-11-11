"""Assistant memory as a plain markdown file (context), not a database table.
Path: backend/data/memory.md — single-profile install. Injected into /api/ask.
"""
from datetime import datetime
from pathlib import Path

from . import config

PATH = Path(config.DATA_DIR) / "memory.md"
MAX_BYTES = 32 * 1024

def read() -> str:
    try:
        return PATH.read_text(encoding="utf-8")[:MAX_BYTES]
    except FileNotFoundError:
        return ""

def write(content: str) -> str:
    content = (content or "")[:MAX_BYTES]
    PATH.parent.mkdir(parents=True, exist_ok=True)
    PATH.write_text(content, encoding="utf-8")
    return content

def remember(fact: str) -> str:
    fact = " ".join((fact or "").split())[:500]
    if not fact:
        return read()
    line = f"- ({datetime.now().strftime('%Y-%m-%d %H:%M')}) {fact}\n"
    current = read()
    if not current.strip():
        current = "# Mémoire Virtual Teacher\n\n"
    PATH.parent.mkdir(parents=True, exist_ok=True)
    PATH.write_text(current + line, encoding="utf-8")
    return read()
