"""Fill each of the reference's shots with the best piece of her footage. Per shot, every 0.2 s window of every take
is scored: stays inside one camera shot of the take, face in frame when the reference shows a face, similar amount of
movement, sharp, not already used, and not the same take as the shot before (never its next second: that is no cut). Greedy, in shot order."""
from __future__ import annotations

import numpy as np

from .takes import STEP

STEP_BONUS = 2.5   # filmed shot by shot: her take for this shot's step beats any other take
DEAD_COST = 1.5    # a window in the dead space before she starts or after her hold (trim.py)


def _pct(values: np.ndarray) -> np.ndarray:
    if len(values) == 0:
        return values
    order = values.argsort().argsort()
    return order / max(1, len(values) - 1)


def plan_slots(slots: list[dict], takes: list[dict], need: list[float]) -> list[dict]:
    """slots: recipe slots (start/end/face/motion). need[i]: seconds of footage slot i must have (incl. transition handles).
    Returns one pick per slot: dict(take, inPt, score, why=[...], face, inside_one_shot)."""
    ref_m = _pct(np.array([s.get("motion", 0.0) for s in slots], float))
    # every candidate window of every take
    cands = []
    for ti, tk in enumerate(takes):
        steps = len(tk["face"])
        face = np.r_[0, np.cumsum(tk["face"])]
        mot = np.r_[0, np.cumsum(tk["motion"])]
        sh = np.r_[0, np.cumsum(tk["sharp"])]
        cands.append(dict(ti=ti, steps=steps, face=face, mot=mot, sharp=sh))
    all_m = np.concatenate([np.array(t["motion"], float) for t in takes]) if takes else np.zeros(0)
    all_s = np.concatenate([np.array(t["sharp"], float) for t in takes]) if takes else np.zeros(0)
    m_sorted, s_sorted = np.sort(all_m), np.sort(all_s)
    pct_of = lambda arr, v: float(np.searchsorted(arr, v) / max(1, len(arr) - 1)) if len(arr) else 0.5  # noqa: E731
    used: dict[int, list[tuple[float, float]]] = {i: [] for i in range(len(takes))}
    picks, prev, prev_end = [], None, -99.0
    for i, sl in enumerate(slots):
        L = need[i]
        k = max(1, int(np.ceil(L / STEP)))
        ref_face = float(sl.get("face", 0.5))
        best = None
        for c in cands:
            tk = takes[c["ti"]]
            last_start = tk["duration"] - L - 0.05
            if last_start < 0:
                continue
            for j in range(0, int(last_start / STEP) + 1):
                a, b = j * STEP, j * STEP + L
                e = min(c["steps"], j + k)
                if e <= j:
                    continue
                ff = (c["face"][e] - c["face"][j]) / (e - j)
                mm = pct_of(m_sorted, (c["mot"][e] - c["mot"][j]) / (e - j))
                ss = pct_of(s_sorted, (c["sharp"][e] - c["sharp"][j]) / (e - j))
                inside = any(sa + 0.05 <= a and b <= sb - 0.05 for sa, sb in tk["shots"])
                over = sum(max(0.0, min(b, ub) - max(a, ua)) for ua, ub in used[c["ti"]]) / L
                win = tk.get("window") or {}
                dead = (max(0.0, win["cut_in"] - a) + max(0.0, b - win["cut_out"])) / L if "cut_in" in win else 0.0
                own = sl.get("step") is not None and tk.get("step") == sl["step"]
                score = (1.2 * (1 - abs(ff - ref_face)) + 0.3 * ff + 0.8 * (1 - abs(mm - ref_m[i])) + 0.3 * ss
                         - (0 if inside else 1.0) - 2.0 * min(1.0, over) - (0.35 if prev == c["ti"] else 0.0)
                         - (1.5 if prev == c["ti"] and abs(a - prev_end) < 1.0 else 0.0)  # would read as no cut at all
                         - DEAD_COST * min(1.0, dead) + (STEP_BONUS if own else 0.0))
                if best is None or score > best[0]:
                    best = (score, c["ti"], a, ff, mm, inside, over, dead, own)
        if best is None:  # every take is shorter than the shot: use the longest one from its start, it will hold its last frame
            ti = int(np.argmax([t["duration"] for t in takes]))
            best = (-9.0, ti, 0.0, 0.0, 0.5, False, 0.0, 0.0, False)
        score, ti, a, ff, mm, inside, over, dead, own = best
        why = []
        if ff >= 0.75:
            why.append(f"face in frame {round(ff * 100)}%")
        elif ref_face < 0.5:
            why.append("no face needed (the reference shows none here)")
        else:
            why.append(f"face in frame only {round(ff * 100)}%: the best she has for this length")
        why.append("steady" if mm < 0.35 else "lively" if mm > 0.65 else "moderate movement")
        if not inside:
            why.append("crosses a cut in her take: no single shot is long enough")
        if over > 0.05:
            why.append("reuses footage already used: raw takes ran out")
        if own:
            why.append(f"her take for step {sl['step']} (she filmed this shot for it)")
        if dead > 0.05:
            why.append("runs into the dead space before she starts or after her hold: her take is shorter than the shot")
        used[ti].append((a, a + need[i]))
        picks.append(dict(take=takes[ti]["id"], ti=ti, inPt=round(a, 3), score=round(float(score), 3), why=why,
                          face=round(float(ff), 2), inside_one_shot=bool(inside)))
        prev, prev_end = ti, a + need[i]
    return picks
