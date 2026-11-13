"""ASR via NVIDIA NVCF — segment the WAV into 5-minute chunks, send sequentially,
reassemble. Falls back gracefully."""
import shutil
import subprocess
import tempfile
import time
from pathlib import Path

import httpx

NVCF_ASR_URL = "https://2b940e91-a70e-4483-a958-d50408b96589.invocation.api.nvcf.nvidia.com/v1/audio/transcriptions"
CHUNK_SECONDS = 300  # 5 minutes — fast per request


def _check_key(key: str | None) -> str:
    if not key or not key.strip():
        raise RuntimeError("NVIDIA NVCF key missing — add your NVIDIA key in Settings → Lecture d’écran (same key used for ASR).")
    return key.strip()


def transcribe_nvcf(wav: Path, key: str | None, log, language: str = "fr-FR") -> list[dict]:
    key = _check_key(key)
    if not wav.exists():
        log(f"ASR: WAV not found at {wav}")
        return []
    dur_s = _ffprobe_duration(wav)
    if dur_s is None:
        log("ASR: could not measure duration — skipped")
        return []
    log(f"ASR: audio {dur_s/60:.1f} min → chunks of {CHUNK_SECONDS//60} min")

    chunk_dir = Path(tempfile.mkdtemp(prefix="vt-asr-"))
    try:
        # Generate chunks
        chunks: list[tuple[float, Path]] = []
        n = int(-(-dur_s // CHUNK_SECONDS))
        for i in range(n):
            chunk = chunk_dir / f"chunk_{i}.wav"
            start = i * CHUNK_SECONDS
            t = subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-ss", str(start),
                                "-t", str(CHUNK_SECONDS), "-i", str(wav),
                                "-ar", "16000", "-ac", "1", str(chunk)],
                               capture_output=True)
            if t.returncode != 0 or not chunk.exists():
                log(f"ASR chunk {i}: ffmpeg failed")
                continue
            chunks.append((float(start), chunk))
        if not chunks:
            return []

        # Send to NVCF, sequential to stay kind on the free tier
        segments: list[dict] = []
        for start, chunk in chunks:
            try:
                with chunk.open("rb") as f:
                    r = httpx.post(
                        NVCF_ASR_URL,
                        headers={"Authorization": f"Bearer {key}"},
                        data={"language": language, "response_format": "json"},
                        files={"file": (chunk.name, f, "audio/wav")},
                        timeout=120,
                    )
                if r.status_code != 200:
                    log(f"ASR chunk t={int(start)}s failed HTTP {r.status_code} — {r.text[:120]}")
                    continue
                text = (r.json() or {}).get("text", "").strip()
                if not text:
                    log(f"ASR t={int(start)}s — empty")
                    continue
                end = min(start + CHUNK_SECONDS, dur_s)
                segments.append({"start": round(start, 2), "end": round(end, 2), "text": text})
                mm, ss = divmod(int(start), 60)
                log(f"ASR t={mm:02d}:{ss:02d} ({len(text)} chars) ✓")
            except Exception as e:
                log(f"ASR chunk t={int(start)}s error: {e}")
                time.sleep(1.0)
        return segments
    finally:
        shutil.rmtree(chunk_dir, ignore_errors=True)


def _ffprobe_duration(path: Path) -> float | None:
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                        "-of", "default=noprint_wrappers=1:nokey=1", str(path)],
                       capture_output=True, text=True)
    try:
        return float(r.stdout.strip())
    except Exception:
        return None
