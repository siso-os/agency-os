"""Beat grid of the reference's sound with librosa (lab exp 5: F 0.905 on music + speech, tempo right, no octave errors).
librosa's beats land ~34 ms late on these mixes, so the grid is moved 30 ms earlier."""
from __future__ import annotations

import numpy as np

OFFSET_S = -0.030


def beat_grid(wav_path: str) -> dict:
    import librosa

    y, sr = librosa.load(wav_path, sr=22050, mono=True)
    if len(y) < sr or float(np.abs(y).max()) < 1e-4:
        return dict(bpm=None, beats=[], confidence=0.0)
    tempo, beats = librosa.beat.beat_track(y=y, sr=sr, units="time")
    onset = librosa.onset.onset_strength(y=y, sr=sr)
    # confidence: how much of the onset energy sits on the beats (1 = every beat is a clear hit)
    fr = librosa.time_to_frames(beats, sr=sr)
    fr = fr[fr < len(onset)]
    conf = float(np.clip(onset[fr].mean() / (onset.mean() + 1e-6) / 3, 0, 1)) if len(fr) else 0.0
    grid = [round(max(0.0, float(b) + OFFSET_S), 3) for b in beats]
    return dict(bpm=round(float(np.atleast_1d(tempo)[0]), 1), beats=grid, confidence=round(conf, 2))


def snap(t: float, beats: list[float], tol: float) -> tuple[float, bool]:
    """Move a cut onto the nearest beat if it is within `tol` seconds; returns (time, snapped)."""
    if not beats:
        return t, False
    b = min(beats, key=lambda x: abs(x - t))
    return (round(b, 3), True) if abs(b - t) <= tol else (t, False)
