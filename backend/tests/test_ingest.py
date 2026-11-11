from pathlib import Path

from app.ingest.pipeline import RECORDING_ID_RE, extract_recording_id


def test_recording_id_regex():
    rid = "4a008654c2b16f093ecfc8697e85ebc78ab8c806-1792527692812"
    assert extract_recording_id(f"https://visioconference.supmti.ac.ma/playback/presentation/2.3/{rid}") == rid
    assert extract_recording_id(rid) == rid
    assert extract_recording_id(f"  {rid}/  ") == rid
    assert extract_recording_id("https://example.com/nothing") is None
    assert extract_recording_id("") is None
    assert RECORDING_ID_RE.search("xxx 5ec6a4048d83a1bb0a23c9327195c582eb5eac1c-1792093994628 yyy")


def test_parse_local_raw_metadata():
    from app.ingest import pipeline
    raw = Path("/root/projects/virtual-teacher/tools/bbb-test/output/4a008654c2b16f093ecfc8697e85ebc78ab8c806-1792527692812/raw")
    if not raw.exists():
        return  # fixture not present on this machine
    meta = pipeline.parse_metadata(raw)
    assert meta["duration_s"] > 9000
    assert meta["participants"] == "179"
    windows = pipeline.parse_deskshare(raw)
    assert len(windows) >= 5
    assert all(e > s for s, e in windows)
