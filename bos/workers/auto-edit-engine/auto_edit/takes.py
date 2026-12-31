"""raw takes, measured once each: where the camera cuts inside a take (never put a jump cut inside one shot: the lab's
drafts got extra cuts from this), and per 0.2 s step whether a face is in frame, how much moves, how sharp it is."""
from __future__ import annotations

import os

import numpy as np

from . import cuts as CUT
from . import vision
from .media import decode_frames, probe

STEP = 0.2  # seconds per measurement
W, H = 180, 320
REACH_LOOK = 3.5    # the end of a take is searched this far back for the creator reaching for the phone to stop it
REACH_MIN = 10.0    # an edge band (left, right, bottom) differs this much (0-255) from the settled picture...
REACH_X = 2.5       # ...and this many times its own settled level, from the reach to the very end
REACH_LEAN = 0.08   # or the face has moved this far (0-1 of the frame) from where it sat...
REACH_BACK = 0.8    # the reach goes back this far at most...
REACH_STAY = 1.8    # ...while an edge band stays this many times its talking level
REACH_GROW = 0.08   # ...or come this much closer to the lens (its width), through to the end


def analyse_take(take: dict) -> dict:
    path = take["path"]
    P = probe(path)
    fps = 1 / STEP
    small = decode_frames(path, 10, W, H)  # 10 fps: enough for cuts and motion
    # the decoded length, not the header's: a recorder bug wrote 3600 s (and 0.0002 fps) into a 39 s take
    dur = min(P.duration, len(small) / 10) if len(small) else P.duration
    hard, _grad = CUT.detect(small, k=3)
    shots, s = [], 0.0
    for c in hard:
        shots.append((s, c / 10))
        s = c / 10
    shots.append((s, dur))
    g = small.mean(axis=3)
    diff = np.r_[0, np.abs(np.diff(g, axis=0)).mean(axis=(1, 2))]
    n = int(dur * fps)
    motion = np.array([diff[int(i * STEP * 10):int((i + 1) * STEP * 10) + 1].mean() if int(i * STEP * 10) < len(diff) else 0 for i in range(n)])
    import cv2

    sharp = np.array([float(cv2.Laplacian(cv2.cvtColor(small[min(len(small) - 1, int(i * STEP * 10))], cv2.COLOR_BGR2GRAY), cv2.CV_32F).var())
                      for i in range(n)])
    # faces twice a second at 360x640 (Vision handles that size well); spread to the 0.2 s steps
    face = np.zeros(n)
    face_x = np.full(n, 0.5)
    face_y = np.full(n, 0.36)
    face_box: list = [None] * n   # the face's box per step, 0-1 of the frame (x0, y0, x1, y1): graphics keep off it
    big = decode_frames(path, 2, 360, 640)
    fw, fh = big.shape[2], big.shape[1]
    for j, f in enumerate(big):
        fs = vision.faces(f)
        if fs:
            b = max(fs, key=lambda b: (b[2] - b[0]) * (b[3] - b[1]))
            lo, hi = int(j * 0.5 / STEP), min(n, int((j + 1) * 0.5 / STEP))
            face[lo:hi] = 1
            face_x[lo:hi] = (b[0] + b[2]) / 2 / fw
            face_y[lo:hi] = (b[1] + b[3]) / 2 / fh
            for k in range(lo, hi):
                face_box[k] = [round(b[0] / fw, 3), round(b[1] / fh, 3), round(b[2] / fw, 3), round(b[3] / fh, 3)]
    return dict(id=take["id"], path=path, name=os.path.basename(path), angle=take.get("angle"), duration=round(dur, 3),
                width=P.width, height=P.height, has_audio=P.has_audio, shots=[(round(a, 3), round(b, 3)) for a, b in shots],
                motion=motion.round(3).tolist(), sharp=sharp.round(1).tolist(), face=face.tolist(), face_x=face_x.round(3).tolist(),
                face_y=face_y.round(3).tolist(), face_box=face_box, reach=reach_at(small, dur))


def reach_at(small: np.ndarray, dur: float, fps: float = 10.0) -> float | None:
    """When the creator reaches for the phone to stop recording: an arm comes in at the edge of the frame and stays until
    the take ends. Each edge band (left, right, bottom) is compared with the settled picture before it; the reach is the
    start of the last run, through to the end, where one band changes a lot (REACH_MIN) and far more than it did while
    they were talking (REACH_X). None when the take ends clean."""
    n = len(small)
    k = int(REACH_LOOK * fps)
    if n < k:
        return None
    g = small[n - k:].astype(np.float32).mean(axis=3)
    settle = int(1.2 * fps)
    ref = np.median(g[:settle], axis=0)
    h, w = ref.shape
    bands = [(slice(h // 3, h), slice(0, w // 6)), (slice(h // 3, h), slice(w - w // 6, w)), (slice(h - h // 4, h), slice(0, w))]
    d = np.array([[float(np.abs(f[b] - ref[b]).mean()) for b in bands] for f in g])
    base = np.median(d[:settle], axis=0) + 1.0
    sig = list(((d >= REACH_MIN) & (d >= REACH_X * base)).T)  # one signal per edge band
    # leaning in: the face drifts off its settled place (a creator who gestures at the edge all along still leans to stop)
    boxes = []
    for f in small[n - k:]:
        fs = vision.faces(f)
        boxes.append(max(fs, key=lambda b: (b[2] - b[0]) * (b[3] - b[1])) if fs else None)
    seen = [b for b in boxes[:settle] if b is not None]
    if seen:
        c0 = np.median([[(b[0] + b[2]) / 2 / w, (b[1] + b[3]) / 2 / h, (b[2] - b[0]) / w] for b in seen], axis=0)
        move = np.array([1.0 if b is None else max(abs((b[0] + b[2]) / 2 / w - c0[0]), abs((b[1] + b[3]) / 2 / h - c0[1])) for b in boxes])
        grow = np.array([1.0 if b is None else (b[2] - b[0]) / w / c0[2] - 1 for b in boxes])  # closer to the lens
        sig.append((move >= REACH_LEAN) | (grow >= REACH_GROW))
    # each signal still on at the end is followed back to where its run began (a one-frame dip does not end it); the
    # reach is the earliest of those. Signals are not pooled: a hand gesturing at one edge while talking, then the arm
    # coming in at the other, is a reach at the arm, not at the gesture.
    starts = []
    for hot in sig:
        if not hot[-1]:
            continue
        j = len(hot) - 1
        while j > 0 and (hot[j - 1] or (j > 1 and hot[j - 2])):
            j -= 1
        if j >= settle:
            starts.append(j)
    if not starts:
        return None
    i = min(starts)
    # the arm is found once it is far over its talking level; it was already in the edge, a little less far over, a moment
    # before (Oliver #6 take 3: found at 13.8 s, the arm is in the left edge from 13.4 s). Follow an edge band that stays
    # over REACH_STAY times its level, unbroken from there to the found reach, back by up to REACH_BACK.
    j = i
    while j - 1 >= max(1, i - int(REACH_BACK * fps)) and any(
            all(d[x, c] >= max(REACH_MIN, REACH_STAY * base[c]) for x in range(j - 1, i + 1)) for c in range(d.shape[1])):
        j -= 1
    return round(min(dur, (n - k + j) / fps), 2)
