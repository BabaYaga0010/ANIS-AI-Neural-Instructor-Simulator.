"""BBB playback ingestion pipeline — ported from tools/bbb-test/{main,normalize,keyframes}.py.
Public files only (whitelist in config.BBB_FILES). No auth bypass. XML defused."""
import json
import os
import re
import subprocess
import time
import xml.etree.ElementTree as ET
from pathlib import Path

import httpx

from .. import ai_keys, config

RECORDING_ID_RE = re.compile(r"([0-9a-f]{40}-\d+)")


def extract_recording_id(s: str) -> str | None:
    m = RECORDING_ID_RE.search(s.strip().rstrip("/"))
    return m.group(1) if m else None


def safe_parse(path: Path):
    text = Path(path).read_text(errors="ignore")
    text = re.sub(r"<!DOCTYPE[^>]*>", "", text, flags=re.S | re.I)
    text = re.sub(r"<!ENTITY[^>]*>", "", text, flags=re.S | re.I)
    return ET.fromstring(text)


def fmt_hms(sec: float) -> str:
    sec = int(sec)
    h, m, s = sec // 3600, (sec % 3600) // 60, sec % 60
    return f"{h}:{m:02d}:{s:02d}" if h else f"{m}:{s:02d}"


def download_all(rid: str, raw_dir: Path, log) -> dict:
    raw_dir.mkdir(parents=True, exist_ok=True)
    results = {}
    with httpx.Client(timeout=60, follow_redirects=True) as client:
        for name in config.BBB_FILES:
            url = f"{config.BBB_BASE}/{rid}/{name}"
            dest = raw_dir / name.replace("/", "__")
            if dest.exists() and dest.stat().st_size > 10_000:
                results[name] = ("ok-cached", dest.stat().st_size)
                log(f"OK   {name} (cached, {dest.stat().st_size / 1e6:.2f} MB)")
                continue
            try:
                with client.stream("GET", url) as r:
                    if r.status_code == 200:
                        with open(dest, "wb") as f:
                            for chunk in r.iter_bytes(1 << 16):
                                f.write(chunk)
                        results[name] = ("ok", dest.stat().st_size)
                        log(f"OK   {name} ({dest.stat().st_size / 1e6:.2f} MB)")
                    else:
                        results[name] = (f"http_{r.status_code}", 0)
                        log(f"MISS {name} (HTTP {r.status_code})")
            except Exception as e:
                results[name] = ("error", 0)
                log(f"ERR  {name} ({type(e).__name__})")
    return results


def parse_metadata(raw: Path) -> dict:
    f = raw / "metadata.xml"
    if not f.exists():
        return {}
    r = safe_parse(f)

    def txt(tag):
        el = r.find(tag)
        return (el.text or "").strip() if el is not None else ""

    meeting = r.find("meeting")
    pb = r.find("playback")
    dur_el = pb.find("duration") if pb is not None else None
    duration_ms = int((dur_el.text if dur_el is not None and dur_el.text else 0))
    start_ms = int(txt("start_time") or 0)
    ctx = r.find("meta/bbb-context-name")
    return {
        "title": meeting.get("name") if meeting is not None else txt("bbb-recording-name"),
        "course": (ctx.text if ctx is not None else "") or "",
        "date": time.strftime("%Y-%m-%d %H:%M", time.localtime(start_ms / 1000)) if start_ms else "",
        "duration_s": duration_ms / 1000,
        "participants": txt("participants"),
        "state": txt("state"),
    }


def parse_deskshare(raw: Path) -> list[tuple[float, float]]:
    f = raw / "deskshare.xml"
    if not f.exists():
        return []
    out = []
    for ev in safe_parse(f).findall("event"):
        out.append((float(ev.get("start_timestamp")), float(ev.get("stop_timestamp"))))
    return out


def extract_slides_text(raw: Path) -> list[str]:
    f = raw / "presentation_text.json"
    if not f.exists():
        return []
    try:
        data = json.loads(f.read_text(errors="ignore"))
    except Exception:
        return []
    lines, seen = [], set()

    def walk(o):
        if isinstance(o, dict):
            for v in o.values():
                walk(v)
        elif isinstance(o, list):
            for v in o:
                walk(v)
        elif isinstance(o, str):
            t = o.strip()
            if len(t) > 15 and t not in seen:
                seen.add(t)
                lines.append(t)

    walk(data)
    return lines


def _has_audio(path: Path) -> bool:
    """True only if ffprobe reports an audio stream. The screen-share video is silent — never transcribe it."""
    r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "a",
                        "-show_entries", "stream=codec_type", "-of", "csv=p=0", str(path)],
                       capture_output=True, text=True)
    return "audio" in r.stdout


def pick_audio(raw: Path) -> Path | None:
    # Prefer files WITH a real audio stream. The screen-share video may be silent —
    # transcribing it produces no text. webcams.webm carries the mixed professor audio.
    candidates = ["video__webcams.webm", "video__webcams.mp4", "audio.webm", "audio.mp4",
                  "video__audio.webm", "deskshare__deskshare.webm", "video__deskshare.webm",
                  "video__deskshare.mp4", "deskshare.webm", "deskshare.mp4"]
    fallback = None
    for cand in candidates:
        p = raw / cand
        if p.exists() and p.stat().st_size > 10_000:
            if _has_audio(p):
                return p
            fallback = fallback or p
    return fallback


def audio_duration(path: Path) -> float:
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                        "-of", "default=noprint_wrappers=1:nokey=1", str(path)],
                       capture_output=True, text=True)
    try:
        return float(r.stdout.strip())
    except Exception:
        return 0.0


def transcribe(audio: Path, clean: Path, log, nvcf_key: str | None = None, language: str = "fr-FR") -> dict | None:
    """Runs ONLY inside the ingest job. NVCF first if key provided; else faster-whisper local."""
    clean.mkdir(parents=True, exist_ok=True)
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-ss", "0"]
    cmd += ["-i", str(audio), "-ar", "16000", "-ac", "1", str(clean / "audio_16k.wav")]
    r = subprocess.run(cmd, capture_output=True)
    if r.returncode != 0 or not (clean / "audio_16k.wav").exists():
        log("ffmpeg audio extraction failed")
        return None
    wav = clean / "audio_16k.wav"
    # NVCF asr — same NVIDIA account as VLM; free developer tier; ~2s per 5 minutes of audio
    if nvcf_key:
        try:
            from .. import asr as asr_mod
            segs = asr_mod.transcribe_nvcf(wav, nvcf_key, log, language=language)
            if segs:
                return {"language": (language or "fr").split("-")[0], "segments": segs}
            log("NVCF returned nothing — falling back to local Whisper")
        except Exception as e:
            log(f"NVCF ASR failed ({e}) — falling back to local Whisper")
    try:
        from faster_whisper import WhisperModel
    except Exception:
        log("faster-whisper not installed — transcription skipped")
        return None
    model_name = os.environ.get("VT_WHISPER_MODEL", "tiny")
    log(f"Whisper model: {model_name}")
    model = WhisperModel(model_name, device="cpu", compute_type="int8")
    lang = os.environ.get("VT_LANGUAGE", "fr")  # French by default for SupMTI
    kwargs = dict(language=lang or None, vad_filter=True, beam_size=5, initial_prompt="Cours SupMTI — cours en français, vocabulaire réseau Linux.")
    segments, info = model.transcribe(str(wav), **kwargs)
    log(f"Detected language: {info.language} (prob {info.language_probability:.2f})")
    segs = [{"start": round(s.start, 2), "end": round(s.end, 2), "text": s.text.strip()} for s in segments]
    clean.mkdir(parents=True, exist_ok=True)
    (clean / "transcript.json").write_text(json.dumps(
        {"language": info.language, "segments": segs}, ensure_ascii=False, indent=2))
    return {"language": info.language, "segments": segs}


def extract_keyframes(raw: Path, windows, log, threshold=0.06, min_gap=8.0):
    """Change-detect keyframes inside share windows. ffmpeg scene score > threshold."""
    screen = raw / "deskshare__deskshare.webm"
    frames_dir = raw.parent / "lesson" / "frames"
    frames_dir.mkdir(parents=True, exist_ok=True)
    if not screen.exists():
        log("no deskshare__deskshare.webm — keyframes skipped")
        return []
    kept = []
    for wi, (s, e) in enumerate(windows, 1):
        dur = e - s
        cmd = ["ffmpeg", "-y", "-loglevel", "info", "-ss", str(s), "-t", str(dur),
               "-i", str(screen), "-vf", f"select='gt(scene,{threshold})',showinfo",
               "-vsync", "0", "-q:v", "4", str(frames_dir / f"_tmp_w{wi}_%05d.jpg")]
        r = subprocess.run(cmd, capture_output=True, text=True)
        pts = [float(m) for m in re.findall(r"pts_time:\s*([0-9.]+)", r.stderr)]
        files = sorted(frames_dir.glob(f"_tmp_w{wi}_*.jpg"))
        last, n = -1e9, 0
        for p, fpath in zip(pts, files):
            abs_t = s + p
            if abs_t - last < min_gap:
                fpath.unlink()
                continue
            last = abs_t
            n += 1
            dest = frames_dir / f"w{wi}_t{int(abs_t):05d}.jpg"
            fpath.rename(dest)
            kept.append({"t_s": round(abs_t, 1), "window": wi, "file": dest.name})
        if n == 0:
            dest = frames_dir / f"w{wi}_t{int(s):05d}.jpg"
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-ss", str(s), "-i", str(screen),
                            "-frames:v", "1", "-q:v", "4", str(dest)], check=False)
            if dest.exists():
                kept.append({"t_s": s, "window": wi, "file": dest.name})
        log(f"keyframes window {wi}: kept {n}")
    return kept


def vlm_notes(lesson: dict, log, vlm_cfg: dict | None = None) -> list[dict]:
    """VLM pass over keyframes — profile keys first, env keys second; else skip (never invent)."""
    import base64

    import httpx

    cfg = vlm_cfg or {}
    if not cfg.get("key"):
        log("VLM key not configured (profile or env) — screen notes skipped, [unclear] not fabricated")
        return []
    frames = lesson.get("keyframes") or []
    if not frames:
        log("no keyframes — VLM pass skipped")
        return []
    # locate frames dir from lesson payload if available
    frames_root = lesson.get("_frames_dir")
    prompt = ("Tu lis une capture d'écran de cours (SupMTI). Décris en français, en 3-6 puces, "
              "le contenu pédagogique visible (titre, notions, formules, code). "
              "Si l'image est illisible, réponds exactement '[unclear]'. N'invente rien.")
    notes = []
    for fr in frames[:12]:
        fpath = Path(frames_root) / fr["file"] if frames_root else None
        if fpath is None or not fpath.exists():
            continue
        try:
            b64 = base64.b64encode(fpath.read_bytes()).decode()
            r = httpx.post(
                ai_keys.chat_url(cfg["endpoint"]),
                headers={"Authorization": f"Bearer {cfg['key']}"},
                json={"model": cfg["model"],
                      "messages": [{"role": "user", "content": [
                          {"type": "text", "text": prompt},
                          {"type": "image_url", "image_url": {"url": f"data:image/jpeg;base64,{b64}"}}]}],
                      "max_tokens": 1800, "temperature": 0.1},
                timeout=180)
            r.raise_for_status()
            msg = r.json()["choices"][0]["message"]
            text = (msg.get("content") or "").strip()
            if not text:
                log(f"VLM frame {fr.get('file')}: content vide (raisonnement tronqué ou [unclear])")
                continue
            notes.append({"t_s": float(fr.get("t_s", 0.0)), "body": text})
        except Exception as e:
            msg = str(e)
            if cfg["key"] in msg:
                msg = msg.replace(cfg["key"], "***")
            log(f"VLM frame {fr.get('file')} failed: {type(e).__name__}: {msg[:200]}")
    log(f"VLM pass ({cfg.get('source', '?')} key): {len(notes)} note(s)")
    return notes
