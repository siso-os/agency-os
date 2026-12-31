"""A quiet music bed for talk mode, made by the engine itself (numpy synthesis), so it is royalty-free by construction:
no library, no download, no subscription. A soft, modern "tech explainer" groove: warm pad chords, a round sub bass,
a felt kick, a light clap and closed hats, a slow pluck arpeggio. Written once per (style, length) into the cache as a
48 kHz stereo WAV normalised to about -16 LUFS; the mix sets its level under speaker voice and ducks it while she talks.

Styles: 'tech' (A minor, 96 BPM: Am F C G) and 'warm' (C major, 88 BPM: C Am F G); since 17 Oct 2026 also 'lofi' (74 BPM, jazzy
sevenths, no clap, soft hats: vlogs, GRWM, cooking), 'upbeat' (122 BPM, bright major, full drums: fitness, comedy, tips) and
'dramatic' (68 BPM, D minor, no drums, long pad: storytime, confessions). choose(kit, text) picks one from her kit's words."""
from __future__ import annotations

import os
import wave

import numpy as np

SR = 48000
STYLES = {
    "tech": dict(bpm=96, chords=[(57, 60, 64, 69), (53, 57, 60, 65), (48, 55, 60, 64), (55, 59, 62, 67)]),
    "warm": dict(bpm=88, chords=[(48, 55, 60, 64), (57, 60, 64, 69), (53, 57, 60, 65), (55, 59, 62, 67)]),
    # Fmaj7 Em7 Dm7 Cmaj7: the lo-fi loop (no clap, quiet hats, a slow swung pluck)
    "lofi": dict(bpm=74, chords=[(53, 57, 60, 64), (52, 55, 59, 62), (50, 53, 57, 60), (48, 52, 55, 59)], clap=0.0, hat=0.5, pluck=0.7, swing=0.12, kick=0.45, cutoff=700),
    # C G Am F: bright, full drums, a busier pluck
    "upbeat": dict(bpm=122, chords=[(48, 52, 55, 60), (55, 59, 62, 67), (57, 60, 64, 69), (53, 57, 60, 65)], clap=1.3, hat=1.4, pluck=1.3, kick=1.1, cutoff=1400),
    # Dm Bb Gm A: slow, no drums, the pad carries it
    "dramatic": dict(bpm=68, chords=[(50, 53, 57, 62), (46, 50, 53, 58), (43, 46, 50, 55), (45, 49, 52, 57)], clap=0.0, hat=0.0, kick=0.0, pluck=0.35, pad=1.8, cutoff=600),
}
# words in her kit (effectsTone, notes, music) that name a mood; the first style whose words match wins, 'tech' otherwise
MOODS = [
    ("dramatic", ("dramatic", "emotional", "sad", "serious", "storytime", "story time", "confession", "cinematic", "dark", "moody")),
    ("upbeat", ("upbeat", "energetic", "energy", "hype", "fun", "funny", "comedy", "fitness", "gym", "workout", "fast", "bright", "party")),
    ("lofi", ("lofi", "lo-fi", "chill", "calm", "cosy", "cozy", "soft", "relaxed", "vlog", "grwm", "cooking", "aesthetic", "jazzy")),
    ("warm", ("warm", "friendly", "cute", "gentle", "sweet")),
    ("tech", ("tech", "clean", "modern", "minimal", "business", "finance", "tips")),
]


def choose(kit: dict | None, text: str = "") -> str:
    """The bed style for her kit: an explicit kit['music'] style name wins, then mood words in her kit and the text."""
    k = kit or {}
    want = str(k.get("music") or "").strip().lower()
    if want in STYLES:
        return want
    words = " ".join(str(k.get(f) or "") for f in ("music", "effectsTone", "notes")).lower() + " " + str(text or "").lower()
    for style, keys in MOODS:
        if any(w in words for w in keys):
            return style
    return "tech"


def _hz(m: float) -> float:
    return 440.0 * 2 ** ((m - 69) / 12)


def _lowpass(x: np.ndarray, cutoff: float) -> np.ndarray:
    """Gentle low-pass in the frequency domain (whole-buffer, so no state to carry)."""
    X = np.fft.rfft(x, axis=0)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    g = 1 / np.sqrt(1 + (f / cutoff) ** 4)
    return np.fft.irfft(X * (g[:, None] if X.ndim == 2 else g), n=len(x), axis=0)


def _env(n: int, a: float, r: float) -> np.ndarray:
    t = np.arange(n) / SR
    e = np.minimum(1, t / max(a, 1e-4)) * np.exp(-t / max(r, 1e-4))
    k = min(n, int(0.015 * SR))  # every note ends at zero: no click when it is cut short
    if k:
        e[n - k:] *= np.linspace(1, 0, k)
    return e


def bar_loop(style: str = "tech", seed: int = 7) -> np.ndarray:
    S = STYLES.get(style, STYLES["tech"])
    g = lambda k, d=1.0: float(S.get(k, d))  # per-style levels: tech and warm keep every default, so they sound as before
    rng = np.random.default_rng(seed)
    beat = 60 / S["bpm"]
    bar = int(round(4 * beat * SR))
    n = bar * len(S["chords"])
    out = np.zeros((n, 2))
    t_bar = np.arange(bar) / SR
    for k, ch in enumerate(S["chords"]):
        o = k * bar
        # pad: detuned saws per note, slow swell, low-passed; a touch wider on the right
        pad = np.zeros((bar, 2))
        for m in ch:
            for det, side in ((-0.08, 0), (0.08, 1), (0.0, 0), (0.0, 1)):
                ph = (t_bar * _hz(m + det) + rng.random()) % 1.0
                pad[:, side] += 2 * ph - 1
        swell = np.minimum(1, t_bar / 0.6) * np.minimum(1, (t_bar[::-1]) / 0.25)
        pad *= swell[:, None] * 0.035 * g("pad")
        out[o:o + bar] += _lowpass(pad, g("cutoff", 900))
        # sub bass on the root: beats 1 and 3, and an off-beat push
        root = _hz(ch[0] - 24)
        for b0, ln in ((0, 1.6), (2, 1.0), (3.5, 0.45)):
            s = o + int(b0 * beat * SR)
            L = min(int(ln * beat * SR), n - s)
            tt = np.arange(L) / SR
            v = np.sin(2 * np.pi * root * tt) * _env(L, 0.01, 0.5) * 0.32
            out[s:s + L] += v[:, None]
        # pluck arpeggio, eighths, chord tones an octave up
        for e8 in range(8):
            m = ch[(e8 * 3) % 4] + 12
            s = o + int((e8 + (g("swing", 0.0) if e8 % 2 else 0.0)) * beat / 2 * SR)
            L = min(int(0.4 * SR), n - s)
            tt = np.arange(L) / SR
            v = (np.sin(2 * np.pi * _hz(m) * tt) + 0.3 * np.sin(4 * np.pi * _hz(m) * tt)) * _env(L, 0.004, 0.12) * 0.05 * g("pluck")
            out[s:s + L, 0] += v * (0.8 if e8 % 2 else 1.0)
            out[s:s + L, 1] += v * (1.0 if e8 % 2 else 0.8)
        # drums: felt kick 1 & 3, clap 2 & 4, closed hats on eighths
        for b in range(4):
            s = o + int(b * beat * SR)
            if b in (0, 2):
                L = min(int(0.35 * SR), n - s)
                tt = np.arange(L) / SR
                f = 45 + 75 * np.exp(-tt / 0.04)
                v = np.sin(2 * np.pi * np.cumsum(f) / SR) * _env(L, 0.002, 0.13) * 0.55 * g("kick")
                out[s:s + L] += v[:, None]
            else:
                L = min(int(0.2 * SR), n - s)
                nz = rng.standard_normal(L) * _env(L, 0.001, 0.05) * 0.10 * g("clap")
                out[s:s + L] += np.c_[nz, np.roll(nz, 40)]
        for e8 in range(8):
            s = o + int(e8 * beat / 2 * SR)
            L = min(int(0.05 * SR), n - s)
            nz = np.diff(rng.standard_normal(L + 1)) * _env(L, 0.0005, 0.012) * (0.035 if e8 % 2 else 0.02) * g("hat")
            out[s:s + L] += np.c_[nz * 0.9, nz]
    return out


def bed(seconds: float, style: str = "tech") -> np.ndarray:
    loop = bar_loop(style)
    reps = int(np.ceil(seconds * SR / len(loop))) + 1
    x = np.tile(loop, (reps, 1))[: int(seconds * SR)]
    n = len(x)
    fade_in, fade_out = int(0.4 * SR), int(min(2.0, seconds / 4) * SR)
    x[:fade_in] *= np.linspace(0, 1, fade_in)[:, None]
    x[n - fade_out:] *= np.linspace(1, 0, fade_out)[:, None]
    x = np.tanh(x * 1.2) / 1.2  # soft clip
    rms = np.sqrt((x ** 2).mean()) + 1e-9
    x *= 10 ** (-17 / 20) / rms  # about -16 LUFS for this kind of material
    return np.clip(x, -0.98, 0.98)


def write_bed(path: str, seconds: float, style: str = "tech") -> str:
    if os.path.isfile(path):
        return path
    os.makedirs(os.path.dirname(path), exist_ok=True)
    x = (bed(seconds, style) * 32767).astype("<i2")
    with wave.open(path + ".tmp", "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(x.tobytes())
    os.replace(path + ".tmp", path)
    return path


def bed_path(cache: str, seconds: float, style: str = "tech") -> str:
    return write_bed(os.path.join(cache, "music", f"bed-{style}-{int(np.ceil(seconds))}s.wav"), float(np.ceil(seconds)), style)
