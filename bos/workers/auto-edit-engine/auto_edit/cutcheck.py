"""Frame check, from the finished draft (not the plan): the last frame before and the first frame after every cut, side
by side on one sheet, plus three automatic flags a person would catch by eye:
  black  - a frame at the cut is (nearly) black: a gap in the timeline;
  flash  - the first frame after the cut matches neither side: a stray frame of the wrong shot;
  late   - the frame after the cut still matches the shot before, and the change comes a frame later: the cut is a frame late."""
from __future__ import annotations

import cv2
import numpy as np

from .media import FPS, decode_frames

TW, TH = 216, 384


def _d(a: np.ndarray, b: np.ndarray) -> float:
    return float(np.abs(a.astype(np.int16) - b.astype(np.int16)).mean())


def flags(prev: np.ndarray, at: np.ndarray, nxt: np.ndarray, before2: np.ndarray | None = None) -> list[str]:
    out = []
    if prev.mean() < 10 or at.mean() < 10:
        out.append("black")
    d_pa, d_an, d_pn = _d(prev, at), _d(at, nxt), _d(prev, nxt)
    if d_an > 12 and d_pa > 12 and d_pn < min(d_an, d_pa) * 0.6:
        out.append("flash")
    if d_pa < 4 and d_an > 15 and (before2 is None or _d(before2, prev) < 4):
        out.append("late")
    return out


def cut_sheet(draft: str, edit: dict, out_jpg: str, title: str = "", cols: int = 3) -> dict:
    cuts = [float(c) for c in edit.get("cuts") or []]
    frames = decode_frames(draft, FPS, TW, TH)
    n = len(frames)
    take_of = {}
    clips = sorted([x for x in edit["items"] if x["kind"] == "clip" and x["enabled"]], key=lambda x: x["start"])
    for c in clips:
        take_of[round(c["start"], 3)] = c["name"].split("·")[-1].strip()
    results, tiles = [], []
    for k, t in enumerate(cuts):
        f = int(round(t * FPS))
        if f < 1 or f >= n:
            results.append(dict(cut=k + 1, t=t, frame=f, flags=["outside the draft"]))
            continue
        prev, at, nxt = frames[f - 1], frames[f], frames[min(n - 1, f + 1)]
        fl = flags(prev, at, nxt, frames[f - 2] if f >= 2 else None)
        results.append(dict(cut=k + 1, t=round(t, 3), frame=f, flags=fl))
        before, after = prev.copy(), at.copy()
        for img, lab in ((before, f"frame {f - 1}"), (after, f"frame {f}")):
            cv2.rectangle(img, (0, TH - 24), (TW, TH), (0, 0, 0), -1)
            cv2.putText(img, lab, (6, TH - 7), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (235, 235, 235), 1, cv2.LINE_AA)
        head = np.full((30, TW * 2 + 6, 3), 24, np.uint8)
        verdict = ", ".join(fl) if fl else "ok"
        col = (80, 80, 255) if fl else (120, 220, 120)
        cv2.putText(head, f"cut {k + 1}  {t:.2f}s  {verdict}", (6, 21), cv2.FONT_HERSHEY_SIMPLEX, 0.55, col, 1, cv2.LINE_AA)
        to = take_of.get(round(t, 3), "")
        if to:
            cv2.putText(head, f"-> {to}"[:22], (TW + 10, 21), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (200, 200, 200), 1, cv2.LINE_AA)
        pair = np.hstack([before, np.full((TH, 6, 3), 255, np.uint8), after])
        tiles.append(cv2.copyMakeBorder(np.vstack([head, pair]), 6, 6, 6, 6, cv2.BORDER_CONSTANT, value=(12, 12, 12)))
    if tiles:
        h, w = tiles[0].shape[:2]
        while len(tiles) % cols:
            tiles.append(np.full((h, w, 3), 12, np.uint8))
        grid = np.vstack([np.hstack(tiles[i:i + cols]) for i in range(0, len(tiles), cols)])
    else:
        grid = np.full((60, 600, 3), 12, np.uint8)
    band = np.full((34, grid.shape[1], 3), 18, np.uint8)
    bad = sum(1 for r in results if r["flags"])
    cv2.putText(band, f"{title}  frame check: {len(cuts)} cuts, {bad} flagged  (left: last frame before the cut, right: first frame after)"[:140],
                (8, 23), cv2.FONT_HERSHEY_SIMPLEX, 0.55, (235, 235, 235), 1, cv2.LINE_AA)
    cv2.imwrite(out_jpg, np.vstack([band, grid]), [cv2.IMWRITE_JPEG_QUALITY, 88])
    return dict(cuts=len(cuts), flagged=bad, sheet=out_jpg, results=results)
