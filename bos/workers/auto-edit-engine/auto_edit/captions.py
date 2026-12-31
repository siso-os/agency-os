"""On-screen text of the reference: what it says, when each line and word shows, where, and how it looks.
Frames are read at 10 fps (lab exp 4: 97.5% word recall, 0.055 s start error). The caption is the tallest text cluster."""
from __future__ import annotations

import difflib
import re
from collections import Counter

import cv2
import numpy as np

from . import vision

OCR_FPS = 10
OCR_W, OCR_H = 720, 1280

norm = lambda s: re.sub(r"[^A-Z0-9]", "", s.upper())  # noqa: E731
_edge = re.compile(r"^[^\w?!.,'’…:]+|[^\w?!.,'’…]+$")


def clean(word: str) -> str:
    return _edge.sub("", word)


def word_style(img: np.ndarray, box) -> dict | None:
    """Fill colour, whether it is a coloured (highlighted) word, a dark stroke, or a box behind it (lab ocr_vision.py)."""
    h, w = img.shape[:2]
    x0, y0, x1, y1 = [int(round(v)) for v in box]
    x0, y0, x1, y1 = max(0, x0), max(0, y0), min(w, x1), min(h, y1)
    roi = img[y0:y1, x0:x1]
    if roi.size == 0:
        return None
    hsv = cv2.cvtColor(roi, cv2.COLOR_BGR2HSV).reshape(-1, 3)
    px = roi.reshape(-1, 3)
    bright = hsv[:, 2] > 170
    if bright.sum() < 10:
        bright = hsv[:, 2] > np.percentile(hsv[:, 2], 80)
    fill, sat = px[bright], hsv[bright][:, 1]
    if len(fill) == 0:
        return None
    coloured = bool(np.mean(sat > 110) > 0.35)
    sel = fill[sat > 110] if coloured else fill[sat <= 110]
    if len(sel) == 0:
        sel = fill
    b, g, r = np.median(sel, axis=0)
    dark = float(np.mean(hsv[:, 2] < 45))
    m = int(0.25 * (y1 - y0) + 4)
    ring = img[max(0, y0 - m):min(h, y1 + m), max(0, x0 - m):min(w, x1 + m)]
    ring_v = cv2.cvtColor(ring, cv2.COLOR_BGR2HSV)[..., 2]
    rmask = np.ones(ring_v.shape, bool)
    rmask[m:m + (y1 - y0), m:m + (x1 - x0)] = False
    boxed = bool(rmask.any() and float(np.mean(ring_v[rmask] < 40)) > 0.8)
    return dict(fill=f"#{int(r):02X}{int(g):02X}{int(b):02X}", coloured=coloured, stroke=bool(dark > 0.12 and not boxed), boxed=boxed)


def read_frame(img: np.ndarray, t: float) -> dict | None:
    h = img.shape[0]
    obs = [o for o in vision.read_text(img)
           if o["conf"] >= 0.5 and (o["box"][3] - o["box"][1]) >= 0.025 * h and re.search("[A-Za-z]", o["text"])]
    if not obs:
        return None
    obs.sort(key=lambda o: -(o["box"][3] - o["box"][1]))
    main = obs[0]
    lh = main["box"][3] - main["box"][1]
    mc = (main["box"][1] + main["box"][3]) / 2
    lines = sorted([o for o in obs if abs((o["box"][1] + o["box"][3]) / 2 - mc) < 2.2 * lh], key=lambda o: o["box"][1])
    keys, raws, styles = [], [], []
    for o in lines:
        for wd, b in o["words"]:
            if norm(wd):
                keys.append(norm(wd))
                raws.append(clean(wd) or wd)
                styles.append(word_style(img, b))
    if not keys:
        return None
    st = [s for s in styles if s]
    act = [i for i, s in enumerate(styles) if s and s["coloured"]]
    return dict(t=t, keys=tuple(keys), raws=raws, active=act[0] if len(act) == 1 else None,
                active_fill=styles[act[0]]["fill"] if len(act) == 1 else None,
                y=(min(o["box"][1] for o in lines) + max(o["box"][3] for o in lines)) / 2 / h, line_h=lh / h,
                boxed=bool(st and np.mean([s["boxed"] for s in st]) > 0.5), stroke=bool(st and np.mean([s["stroke"] for s in st]) > 0.5),
                fill=next((s["fill"] for s in st if not s["coloured"]), None))


def _same_line(a: tuple, b: tuple) -> bool:
    """b continues a's line: identical, revealed further, or one misread word."""
    if a == b or b[:len(a)] == a or a[:len(b)] == b:
        return True
    return len(a) == len(b) and difflib.SequenceMatcher(None, "".join(a), "".join(b)).ratio() >= 0.8


def reconstruct(recs: list[dict | None], times: list[float], dt: float = 1 / OCR_FPS) -> dict:
    """Per-frame reads -> caption lines with word timings + the overall style."""
    keys = [r["keys"] if r else None for r in recs]
    for i in range(1, len(keys) - 1):  # one-frame glitches
        if keys[i] != keys[i - 1] and keys[i - 1] == keys[i + 1]:
            recs[i], keys[i] = recs[i - 1], keys[i - 1]
    groups: list[list[int]] = []
    for i, k in enumerate(keys):
        if k is None:
            continue
        # same line if it follows on, or after a blank read or two (a missed frame mid-reveal)
        if groups and i - groups[-1][-1] <= 3 and _same_line(keys[groups[-1][-1]], k):
            groups[-1].append(i)
        else:
            groups.append([i])
    lines = []
    for g in groups:
        if len(g) < 2:
            continue  # one 0.1 s read is noise
        seen = Counter(keys[i] for i in g)
        best = max(seen, key=lambda k: (len(k), seen[k]))
        raws = next(recs[i]["raws"] for i in g if keys[i] == best)
        n = len(best)
        wstart = [None] * n
        highlight = sum(recs[i]["active"] is not None for i in g) > len(g) / 2
        for i in g:
            r = recs[i]
            if highlight and r["active"] is not None and r["active"] < n and wstart[r["active"]] is None:
                wstart[r["active"]] = times[i]
            if not highlight:
                for j in range(min(n, len(r["keys"]))):
                    if wstart[j] is None:
                        wstart[j] = times[i]
        start, end = times[g[0]], round(times[g[-1]] + dt, 3)
        last = start
        for j in range(n):  # unseen words take the time of the word before
            wstart[j] = last = max(last, wstart[j] if wstart[j] is not None else last)
        words = [dict(word=raws[j] if j < len(raws) else best[j], start=round(wstart[j], 3),
                      end=round(wstart[j + 1] if j + 1 < n else end, 3)) for j in range(n)]
        revealed = not highlight and len({len(keys[i]) for i in g}) > 1
        lines.append(dict(text=" ".join(w["word"] for w in words), start=round(start, 3), end=end,
                          y=round(float(np.median([recs[i]["y"] for i in g])), 4), words=words,
                          anim="karaoke" if highlight else ("word" if revealed else "none")))
    good = [r for r in recs if r]
    style = None
    if good:
        hl = [r["active_fill"] for r in good if r["active_fill"]]
        fills = [r["fill"] for r in good if r["fill"]]
        style = dict(highlight=len(hl) > 0.3 * len(good), boxed=bool(np.mean([r["boxed"] for r in good]) > 0.5),
                     stroke=bool(np.mean([r["stroke"] for r in good]) > 0.5),
                     active_colour=Counter(hl).most_common(1)[0][0] if hl else None,
                     fill=Counter(fills).most_common(1)[0][0] if fills else None,
                     y=round(float(np.median([r["y"] for r in good])), 4), line_height=round(float(np.median([r["line_h"] for r in good])), 4))
    return dict(style=style, lines=lines)


def read_captions(frames_bgr: np.ndarray, fps: float = OCR_FPS) -> dict:
    times = [round(i / fps, 3) for i in range(len(frames_bgr))]
    recs = [read_frame(f, t) for f, t in zip(frames_bgr, times)]
    return reconstruct(recs, times, 1 / fps)
