"""Dead space at the start and end of one take, found when the take is uploaded (`auto-edit prepare`), so the edit after
her last shot starts from takes that already begin on first word or move.

  start  first word (VAD: ffmpeg silencedetect) cut in PAD_IN before it; if she moves first (a gesture into the
         line), up to GESTURE_MAX of that movement stays. A take with no speech starts PAD_MOTION before she moves
         (freezedetect: the picture still = frame change under FREEZE_NOISE for FREEZE_MIN).
  end    the silence that runs to the end of the take starts after her last word: TAIL_HOLD of it stays (her "hold still
         1 second" covers the transition), the rest goes. A take with no speech ends TAIL_HOLD after the movement settles.

Nothing is re-encoded: the window is in and out points on the original file, cached by the file's SHA-256, so the edit
reads it back for free. Thresholds are the plan's (auto-edit plan §4) and the proof's (proof.py, 21 Oct 2026)."""
from __future__ import annotations

import hashlib
import os
import re

from .media import ffmpeg_path, jdump, jload, sha256_file

VAD_DB, VAD_MIN = -35, 0.25            # silence = under -35 dBFS for 0.25 s+
FREEZE_NOISE, FREEZE_MIN = 0.003, 0.30  # still = frame change under 0.3% for 0.3 s+
PAD_IN = 0.05                          # cut in 50 ms before first word (video-use's cut padding)
GESTURE_MAX = 0.25                     # a movement into the line keeps at most this much before the word
PAD_MOTION = 0.10                      # a take with no speech: cut in this long before she moves
TAIL_HOLD = 0.25                       # kept after the last word (or the last movement)
EDGE = 0.05                            # a silence / freeze starting this close to 0 is the take's lead


def _code() -> str:
    with open(os.path.abspath(__file__), "rb") as fh:
        return hashlib.sha1(fh.read()).hexdigest()[:8]


def spans(log: str, kind: str, dur: float) -> list[tuple[float, float]]:
    """ffmpeg silencedetect / freezedetect stderr -> [(start, end)]; one still running at the end closes at `dur`."""
    ss = [float(x) for x in re.findall(rf"{kind}_start: (-?[\d.]+)", log)]
    se = [float(x) for x in re.findall(rf"{kind}_end: ([\d.]+)", log)]
    return [(max(0.0, a), se[i] if i < len(se) else dur) for i, a in enumerate(ss)]


def window(silences: list[tuple[float, float]], freezes: list[tuple[float, float]], dur: float) -> dict:
    """Where the take really starts and ends, from its silence and still maps (pure: tested without ffmpeg)."""
    lead = next((b for a, b in silences if a < EDGE), None)
    speech_on = lead if lead is not None and lead < dur - 0.05 else (0.0 if lead is None else None)
    still = next((b for a, b in freezes if a < EDGE), None)
    motion_on = still if still is not None and still < dur - 0.05 else (0.0 if still is None else None)
    if speech_on is not None:
        start = speech_on - PAD_IN
        if motion_on is not None and motion_on < speech_on:
            start = min(start, max(motion_on, speech_on - GESTURE_MAX))
        tail = [a for a, b in silences if a > speech_on + 0.1 and b >= dur - 0.1]
        end = (tail[0] + TAIL_HOLD) if tail else dur
        basis = "speech"
    elif motion_on is not None:
        start = motion_on - PAD_MOTION
        settle = [a for a, b in freezes if a > motion_on + 0.1 and b >= dur - 0.1]
        end = (settle[0] + TAIL_HOLD) if settle else dur
        basis = "motion"
    else:  # silent and still the whole way: nothing to trim against
        start, end, basis = 0.0, dur, "none"
    start, end = max(0.0, start), min(dur, end)
    if end - start < 0.3:
        start, end, basis = 0.0, dur, "too short to trim"
    return dict(length=round(dur, 3), speech_on=None if speech_on is None else round(speech_on, 3),
                motion_on=None if motion_on is None else round(motion_on, 3), cut_in=round(start, 3), cut_out=round(end, 3),
                removed_start=round(start, 3), removed_end=round(dur - end, 3), kept=round(end - start, 3), basis=basis)


def measure(path: str, dur: float) -> dict:
    """One ffmpeg pass over the take: silences and stills together (the detectors log at info level, so no -v error)."""
    import subprocess

    log = subprocess.run([ffmpeg_path(), "-hide_banner", "-nostdin", "-nostats", "-i", path,
                          "-af", f"silencedetect=noise={VAD_DB}dB:d={VAD_MIN}", "-vf", f"freezedetect=n={FREEZE_NOISE}:d={FREEZE_MIN}",
                          "-f", "null", "-"], capture_output=True, text=True).stderr or ""
    return window(spans(log, "silence", dur), spans(log, "freeze", dur), dur)


def window_cached(path: str, dur: float, cache: str, use_cache: bool = True) -> dict:
    d = os.path.join(cache, "trim")
    os.makedirs(d, exist_ok=True)
    p = os.path.join(d, f"{sha256_file(path)[:32]}-{_code()}.json")
    if use_cache and os.path.isfile(p):
        return jload(p)
    w = measure(path, dur)
    jdump(w, p + ".tmp")
    os.replace(p + ".tmp", p)
    return w
