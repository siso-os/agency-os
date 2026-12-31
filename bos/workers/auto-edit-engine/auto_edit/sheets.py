"""Proof pictures: reference on top, draft below, one tile per shot (the middle frame), like plan v7 section 7."""
from __future__ import annotations

import cv2
import numpy as np

from .media import decode_frames

TW, TH = 144, 256


def frame_at(path: str, t: float) -> np.ndarray:
    try:
        f = decode_frames(path, 30, TW * 2, TH * 2, start=max(0.0, t), dur=0.05)
        return cv2.resize(f[0], (TW, TH)) if len(f) else np.zeros((TH, TW, 3), np.uint8)
    except Exception:
        return np.zeros((TH, TW, 3), np.uint8)


def contact_sheet(ref: str, draft: str, edit: dict, out_png: str, title: str, maxn: int = 12) -> None:
    clips = sorted([x for x in edit["items"] if x["kind"] == "clip"], key=lambda x: x["start"])
    pick = clips if len(clips) <= maxn else [clips[int(round(i))] for i in np.linspace(0, len(clips) - 1, maxn)]
    rows = []
    for path in (ref, draft):
        tiles = []
        for k, c in enumerate(pick):
            f = frame_at(path, c["start"] + c["duration"] / 2)
            label = c["id"][1:]
            cv2.rectangle(f, (0, 0), (40, 22), (0, 0, 0), -1)
            cv2.putText(f, label, (4, 17), cv2.FONT_HERSHEY_SIMPLEX, 0.55, (0, 255, 255), 1, cv2.LINE_AA)
            tiles.append(cv2.copyMakeBorder(f, 2, 2, 2, 2, cv2.BORDER_CONSTANT, value=(30, 30, 30)))
        rows.append(np.hstack(tiles))
    w = rows[0].shape[1]

    def band(text: str) -> np.ndarray:
        b = np.full((28, w, 3), 18, np.uint8)
        cv2.putText(b, text, (6, 20), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (235, 235, 235), 1, cv2.LINE_AA)
        return b

    cv2.imwrite(out_png, np.vstack([band(title), band("top: the reference (shot mid-frames)"), rows[0],
                                    band("bottom: the auto-edit draft from raw takes (same moments)"), rows[1]]))
