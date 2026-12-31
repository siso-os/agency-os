"""Reference reel -> recipe (cut points, transitions, beat grid, on-screen text with timing/position/style, zooms,
freezes, slow motion, colour, per-shot motion and faces). Done once per reference and cached by content hash."""
from __future__ import annotations

import os
import tempfile
import time

import numpy as np

from . import beats as B
from . import captions as CAP
from . import cuts as CUT
from . import look as LOOK
from . import motion as MOT
from . import vision
from .media import FPS, decode_frames, extract_audio, jdump, jload, probe, sha256_file

RECIPE_VERSION = 1
CUT_W, CUT_H = 180, 320
MOT_W, MOT_H = 360, 640


def cache_dir() -> str:
    d = os.environ.get("AUTO_EDIT_CACHE") or os.path.expanduser("~/.cache/studio-auto-edit")
    os.makedirs(os.path.join(d, "recipes"), exist_ok=True)
    return d


def recipe_key(video: str, audio: str | None) -> str:
    k = sha256_file(video)[:32]
    if audio:
        k += "-" + sha256_file(audio)[:16]
    return f"v{RECIPE_VERSION}-{k}"


def library_dirs() -> list[str]:
    """Recipe folders of the creative library (the harvest dissected every library reel once). AUTO_EDIT_LIBRARY_RECIPES,
    colon-separated; unset means none, so a reel outside the library keeps the old path."""
    return [d for d in (os.environ.get("AUTO_EDIT_LIBRARY_RECIPES") or "").split(":") if d and os.path.isdir(d)]


def library_recipe(key: str) -> dict | None:
    """The library's breakdown of this exact video (same content hash), or None. Same recipe version only."""
    for d in library_dirs():
        p = os.path.join(d, f"{key}.json")
        if os.path.isfile(p):
            try:
                r = jload(p)
            except (OSError, ValueError):
                continue
            if r.get("version") == RECIPE_VERSION and r.get("slots"):
                return r
    return None


def dissect_cached(video: str, audio: str | None = None, use_cache: bool = True) -> tuple[dict, bool]:
    """Returns (recipe, came_from_cache). A library reel's breakdown counts as cached (recipe["from_library"] is True):
    copied into this cache once, never studied again."""
    key = recipe_key(video, audio)
    path = os.path.join(cache_dir(), "recipes", f"{key}.json")
    if use_cache and os.path.isfile(path):
        r = jload(path)
        if r.get("version") == RECIPE_VERSION:
            return r, True
    lib = library_recipe(key) if use_cache and not audio else None
    if lib is not None:
        r = dict(lib, key=key, from_library=True)
        tmp = path + ".tmp"
        jdump(r, tmp)
        os.replace(tmp, path)
        return r, True
    r = dissect(video, audio)
    r["key"] = key
    tmp = path + ".tmp"
    jdump(r, tmp)
    os.replace(tmp, path)
    return r, False


def dissect(video: str, audio: str | None = None) -> dict:
    T: dict[str, float] = {}
    t0 = time.time()
    P = probe(video)
    fps = FPS if P.fps > 31 or P.fps < 20 else round(P.fps, 3)
    dur = P.duration

    t = time.time()
    small = decode_frames(video, fps, CUT_W, CUT_H)
    n = len(small)
    allc, grad = CUT.detect(small)
    T["cuts"] = time.time() - t

    t = time.time()
    ocr_frames = decode_frames(video, CAP.OCR_FPS, CAP.OCR_W, CAP.OCR_H)
    caps = CAP.read_captions(ocr_frames) if vision.HAVE_VISION else dict(style=None, lines=[], unavailable="needs Apple Vision (macOS)")
    T["captions"] = time.time() - t

    # rows the captions cover, to keep text out of motion and colour measurements
    def bands(h: int) -> list[tuple[int, int]]:
        out = []
        for ln in caps["lines"]:
            lh = (caps["style"] or {}).get("line_height", 0.05) or 0.05
            out.append((int((ln["y"] - 1.6 * lh) * h), int((ln["y"] + 1.6 * lh) * h)))
        return sorted(set(out))

    t = time.time()
    gray = decode_frames(video, fps, MOT_W, MOT_H, gray=True)[:n]
    mask = MOT.caption_mask(MOT_H, MOT_W, bands(MOT_H))
    cuts = []
    for c in allc:
        if c in grad:
            typ = MOT.classify_transition(gray, c, mask)
            cuts.append(dict(frame=int(c), t=round(c / fps, 3), type=typ, dur=0.2 if typ.startswith("slide") else 0.3, confidence=0.7))
        else:
            cuts.append(dict(frame=int(c), t=round(c / fps, 3), type="cut", dur=0.0, confidence=0.97))
    T["transitions"] = time.time() - t

    t = time.time()
    shots, s = [], 0
    for c in cuts:
        pad = 5 if c["type"] != "cut" else 0
        shots.append((s, c["frame"] - pad - 1))
        s = c["frame"] + pad
    shots.append((s, n - 1))
    shots = [(a, b) for a, b in shots if b - a >= 2]
    A = MOT.analyse_shots(gray, mask, shots, fps)
    T["motion"] = time.time() - t

    t = time.time()
    beat = dict(bpm=None, beats=[], confidence=0.0)
    with tempfile.TemporaryDirectory() as td:
        wav = os.path.join(td, "ref.wav")
        src = audio if audio else video
        if extract_audio(src, wav):
            beat = B.beat_grid(wav)
    T["beats"] = time.time() - t

    t = time.time()
    lab_mean, lab_std = LOOK.lab_stats(small[::max(1, int(fps // 2))], bands(CUT_H))
    T["look"] = time.time() - t

    t = time.time()
    bounds = [0.0] + [c["t"] for c in cuts] + [round(dur, 3)]
    slots = []
    for i in range(len(bounds) - 1):
        st, en = bounds[i], bounds[i + 1]
        if en - st <= 0:
            continue
        fa, fb = int(st * fps), max(int(st * fps) + 1, int(en * fps))
        sl = dict(id=len(slots) + 1, start=st, end=en,
                  transition_in=dict(type=cuts[i - 1]["type"], dur=cuts[i - 1]["dur"]) if i else dict(type="cut", dur=0.0),
                  motion=round(float(np.mean(A["diff"][fa + 1:fb])) if fb - fa > 1 else 0.0, 3))
        # faces: two looks per shot (Vision at 720x1280)
        hits, sizes = 0, []
        picks = sorted({min(len(ocr_frames) - 1, int((st + (en - st) * q) * CAP.OCR_FPS)) for q in (0.3, 0.7)})
        for k in picks:
            fs = vision.faces(ocr_frames[k])
            if fs:
                hits += 1
                sizes.append(max((b[2] - b[0]) / CAP.OCR_W for b in fs))
        sl["face"] = round(hits / len(picks), 2)
        sl["face_size"] = round(float(np.mean(sizes)), 3) if sizes else 0.0
        z = [e for e in A["zooms"] if st <= e["t_start"] < en]
        if z:
            sl["zoom"] = [dict(t=round(e["t_start"] - st, 3), dur=round(max(0.1, e["t_end"] - e["t_start"]), 3), to=e["scale"], confidence=e["confidence"]) for e in z]
        fz = [e for e in A["freezes"] if st <= e["t_start"] < en]
        if fz:
            sl["freeze"] = [dict(t=round(e["t_start"] - st, 3), len=round(e["t_end"] - e["t_start"], 3)) for e in fz]
        sm = [e for e in A["slow"] if st <= e["t_start"] < en]
        if sm:
            sl["speed"] = [dict(t=round(e["t_start"] - st, 3), until=round(min(en, e["t_end"]) - st, 3), x=0.5) for e in sm]
        slots.append(sl)
    T["faces"] = time.time() - t

    return dict(version=RECIPE_VERSION, reference=dict(file=os.path.basename(video), audio=os.path.basename(audio) if audio else None,
                                                      duration=round(dur, 3), fps=fps, width=P.width, height=P.height, has_audio=P.has_audio),
                bpm=beat["bpm"], beats=beat["beats"], beat_confidence=beat["confidence"], cuts=cuts, slots=slots,
                captions=caps, look=dict(lab_mean=[round(float(x), 3) for x in lab_mean], lab_std=[round(float(x), 3) for x in lab_std]),
                timing_s={k: round(v, 2) for k, v in T.items()}, total_s=round(time.time() - t0, 2))
