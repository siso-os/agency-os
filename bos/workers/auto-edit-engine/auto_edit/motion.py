"""Inside each shot: punch-in zooms (ORB + RANSAC with a geometric filter, lab F1 0.64: the weak part), freeze frames
(lab 7/7) and frame-blended slow motion (lab 5/6). Plus transition types for gradual boundaries. Captions are masked
out first: a static caption breaks feature matching (lab exp 7)."""
from __future__ import annotations

import cv2
import numpy as np

_orb = cv2.ORB_create(1500)


def caption_mask(h: int, w: int, bands: list[tuple[int, int]]) -> np.ndarray:
    m = np.full((h, w), 255, np.uint8)
    for y0, y1 in bands:
        m[max(0, y0):max(0, y1)] = 0
    return m


def pair_affine(a: np.ndarray, b: np.ndarray, mask: np.ndarray):
    ka, da = _orb.detectAndCompute(a, mask)
    kb, db = _orb.detectAndCompute(b, mask)
    if da is None or db is None or len(ka) < 12 or len(kb) < 12:
        return None, 0.0
    m = cv2.BFMatcher(cv2.NORM_HAMMING, crossCheck=True).match(da, db)
    if len(m) < 12:
        return None, 0.0
    pa = np.float32([ka[x.queryIdx].pt for x in m])
    pb = np.float32([kb[x.trainIdx].pt for x in m])
    M, inl = cv2.estimateAffinePartial2D(pa, pb, method=cv2.RANSAC, ransacReprojThreshold=2.0)
    if M is None or inl is None:
        return None, 0.0
    return M, float(inl.mean())


def _scale(M) -> float:
    return float(np.hypot(M[0, 0], M[1, 0]))


def classify_transition(gray: np.ndarray, c: int, mask: np.ndarray, k: int = 5) -> str:
    """Lab rules (20/21 right): slide = big horizontal shift; zoomin = sustained scale > 1.05; wipe = change in few columns."""
    n = len(gray)
    a, b = max(1, c - k), min(n - 1, c + k)
    dxs, scales, conc = [], [], []
    for i in range(a, b + 1):
        p, q = np.float32(gray[i - 1]).copy(), np.float32(gray[i]).copy()
        p[mask == 0] = p.mean()
        q[mask == 0] = q.mean()
        (dx, _dy), resp = cv2.phaseCorrelate(p, q)
        dxs.append(dx if resp > 0.1 else 0)
        M, inl = pair_affine(gray[i - 1], gray[i], mask)
        scales.append(_scale(M) if M is not None and inl > 0.15 else 1.0)
        col = np.abs(q - p).mean(0)
        s_ = np.sort(col)[::-1]
        conc.append(s_[:len(s_) // 10].sum() / (s_.sum() + 1e-6))
    dxs, scales, conc = np.array(dxs), np.array(scales), np.array(conc)
    if np.max(np.abs(dxs)) > 35:
        return "slideleft" if dxs[np.argmax(np.abs(dxs))] < 0 else "slideright"
    if np.sum(scales > 1.05) >= 2:
        return "zoomin"
    if np.sum(conc > 0.3) >= 3:
        return "wipeleft"
    return "fade"


def runs(flags, min_len: int) -> list[tuple[int, int]]:
    out, s = [], None
    for i, v in enumerate(list(flags) + [False]):
        if v and s is None:
            s = i
        if not v and s is not None:
            if i - s >= min_len:
                out.append((s, i - 1))
            s = None
    return out


def analyse_shots(gray: np.ndarray, mask: np.ndarray, shots: list[tuple[int, int]], fps: float) -> dict:
    """gray: all frames (H x W, the size the mask was made for). shots: (first, last) frame of each shot."""
    n, H, W = gray.shape
    ratio = np.full(n, np.nan)
    diff = np.zeros(n)
    resid = np.full(n, np.nan)
    keep = mask > 0
    for a, b in shots:
        for i in range(a + 1, b + 1):
            M, inl = pair_affine(gray[i - 1], gray[i], mask)
            ratio[i] = _scale(M) if M is not None and inl > 0.15 else np.nan
            diff[i] = float(np.mean(cv2.absdiff(gray[i], gray[i - 1])[keep]))
            if a < i < b:
                pred = (gray[i - 1].astype(np.float32) + gray[i + 1]) / 2
                resid[i] = float(np.mean(np.abs(gray[i] - pred)[keep]))
    zooms = []
    for a, b in shots:
        if b - a < 3:
            continue
        lg = np.log(np.nan_to_num(ratio[a + 1:b + 1], nan=1.0))
        for ev in _zoom_events(list(range(a + 1, b + 1)), lg, fps):
            f0 = int(round(ev["t_start"] * fps))
            f1 = min(n - 1, int(round(ev["t_end"] * fps)))
            M, _inl = pair_affine(gray[f0], gray[f1], mask)
            if M is None:
                continue
            A, t = M[:, :2], M[:, 2]
            s = float(np.sqrt(abs(np.linalg.det(A))))
            try:
                cxy = np.linalg.solve(np.eye(2) - A, t)
            except np.linalg.LinAlgError:
                continue
            centre = float(np.hypot((cxy[0] - W / 2) / W, (cxy[1] - H / 2) / H))
            rot = float(np.degrees(np.arctan2(M[1, 0], M[0, 0])))
            # a digital punch-in scales about a point near the frame centre with almost no rotation
            if centre < 0.5 and abs(rot) < 4 and 1.04 < s < 1.35:
                zooms.append(dict(t_start=ev["t_start"], t_end=ev["t_end"], scale=round(s, 3), confidence=round(max(0.0, 1 - centre), 2)))
    freezes = []
    for a, b in shots:
        for s, e in runs(diff[a + 1:b + 1] < 0.6, 4):
            freezes.append(dict(t_start=round((a + s) / fps, 3), t_end=round((a + 1 + e) / fps, 3)))
    slow = []
    for a, b in shots:
        r, d = resid[a + 1:b], diff[a + 1:b]
        if len(r) < 8:
            continue
        low = (r / (d + 1e-3)) < 0.25
        alt = np.array([np.sum(low[i:i + 8]) >= 3 and np.sum(d[i:i + 8] > 0.6) >= 6 for i in range(len(low))])
        for s, e in runs(alt, 4):
            slow.append(dict(t_start=round((a + 1 + s) / fps, 3), t_end=round((a + 1 + e + 7) / fps, 3)))
    return dict(zooms=zooms, freezes=freezes, slow=slow, diff=diff)


def _zoom_events(frames: list[int], logs: np.ndarray, fps: float, thr: float = float(np.log(1.06)), win: int = 8) -> list[dict]:
    ev, i, n = [], 0, len(logs)
    cum = np.cumsum(logs)
    while i < n:
        j = min(n - 1, i + win)
        if cum[j] - (cum[i - 1] if i else 0) > thr:
            s = i
            while s < j and logs[s] < 0.004:
                s += 1
            e = j
            while e > s and logs[e] < 0.004:
                e -= 1
            ev.append(dict(t_start=round(frames[s] / fps - 1 / fps, 3), t_end=round(frames[e] / fps, 3)))
            i = j + 1
        else:
            i += 1
    return ev
