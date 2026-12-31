"""studio's own sound-effect pack, made here with numpy (royalty-free, no download), and the effects stem laid out
sample-exact: every sound starts on the first frame its picture shows (scenes.py hits), at 48 kHz.

The old pack was decoded MP3s placed with ffmpeg adelay (whole milliseconds, MP3 decoder delay, a whoosh that only
peaks 0.26 s in and a placement 0.1 s early on purpose): sounds landed up to ~4 frames off the picture. Here every
sound is designed to start at sample 0 with a fast attack (it reaches -20 dB of its peak within 15 ms), so the moment
it is heard is the moment it is placed.

  whoosh  a panel, card or plate moving in (air sweep, peaks at 70 ms, tails 0.4 s)
  pop     a tile, row or sticker popping in (pitch drop 1.1 kHz -> 420 Hz, 90 ms)
  tick    a check mark or a step lighting up (bright, 50 ms)
  click   a button press, send, the frame corners (40 ms)
  snip    a cut landing on a waveform (two quick blade clicks)
  ding    a finished moment: exported, the reply sent (soft bell, 0.9 s)
  hit     the hook's pattern interrupt: a punch-in in the first second (low thump + a snap on top, 0.3 s)

Round 4 (17 Oct, editor range): reactions for every niche, not only app demos.
  boom    the meme "vine boom": a deep sub drop with a long tail (a shock, a 🤯, a "wait what", 0.7 s)
  scratch a record scratch: the comedy stop, an eye-roll, a "no" (0.32 s)
  cash    a cash register "ka-ching": money said, a price, a win (0.55 s)
  shutter a camera shutter: a freeze frame, a photo, a "look at this" (0.14 s)
  bell    a phone notification: a text, a DM, a call (0.45 s)
  riser   a short rise into a reveal or a cut (filter sweeping up over 0.6 s, full level from its first frame)"""
from __future__ import annotations

import math
import wave

import numpy as np

SR = 48000
# level of each sound's peak under her loudest moment (dB): subtle, always under the voice (Tenfold rule: SFX < voice)
UNDER = {"whoosh": 9.0, "pop": 11.0, "tick": 13.0, "click": 12.0, "snip": 11.0, "ding": 14.0, "hit": 8.0,
         "boom": 7.0, "scratch": 10.0, "cash": 12.0, "shutter": 12.0, "bell": 13.0, "riser": 12.0}
# what each sound is for, in the planner's words (the gallery and the edit file's reasons read these)
USE = {"whoosh": "a panel, card or plate moving in", "pop": "a tile, row or sticker popping in", "tick": "a check mark or step lighting up",
       "click": "a button press", "snip": "a cut landing", "ding": "a finished moment", "hit": "the hook's pattern interrupt",
       "boom": "a shock or a 🤯 (the meme boom)", "scratch": "the comedy stop: an eye-roll, a no", "cash": "money, a price, a win",
       "shutter": "a freeze frame or a photo", "bell": "a text, a DM, a call", "riser": "the rise into a reveal or a cut"}


def _t(sec: float) -> np.ndarray:
    return np.arange(int(sec * SR)) / SR


def _onepole_lp(x: np.ndarray, fc: np.ndarray) -> np.ndarray:
    a = np.exp(-2 * np.pi * fc / SR)
    y = np.empty_like(x)
    acc = 0.0
    for i in range(len(x)):
        acc = (1 - a[i]) * x[i] + a[i] * acc
        y[i] = acc
    return y


def _stereo(m: np.ndarray, pan: float = 0.0) -> np.ndarray:
    l, r = math.cos((pan + 1) * math.pi / 4), math.sin((pan + 1) * math.pi / 4)
    return np.stack([m * l * 1.414, m * r * 1.414], axis=1)


def make(name: str, seed: int = 7) -> np.ndarray:
    """One sound, stereo float32, peak 1.0, starting at sample 0."""
    rng = np.random.default_rng(seed)
    if name == "whoosh":
        t = _t(0.42)
        n = rng.standard_normal(len(t))
        fc = 700 + 3600 * np.exp(-((t - 0.07) / 0.06) ** 2) + 900 * np.exp(-t / 0.2)
        hp = n - _onepole_lp(n, np.full(len(t), 350.0))
        band = _onepole_lp(hp, fc)
        env = np.where(t < 0.07, np.sin(np.pi * t / 0.14) ** 2, np.exp(-(t - 0.07) / 0.11))
        body = 0.25 * np.sin(2 * np.pi * (95 * t - 40 * t * t)) * np.exp(-t / 0.08) * np.minimum(1, t / 0.01)
        m = band * env / max(1e-9, np.abs(band * env).max()) + body
        s = np.stack([m * (1.0 - 0.25 * np.clip(t / 0.3, 0, 1)), m * (0.75 + 0.25 * np.clip(t / 0.3, 0, 1))], axis=1)  # moves across
    elif name == "pop":
        t = _t(0.09)
        f = 420 + 680 * np.exp(-t / 0.012)
        ph = 2 * np.pi * np.cumsum(f) / SR
        m = np.sin(ph) * np.exp(-t / 0.028) * np.minimum(1, t / 0.0008)
        m += 0.25 * rng.standard_normal(len(t)) * np.exp(-t / 0.002)
        s = _stereo(m)
    elif name == "tick":
        t = _t(0.05)
        m = (np.sin(2 * np.pi * 2350 * t) + 0.4 * np.sin(2 * np.pi * 3700 * t)) * np.exp(-t / 0.012) * np.minimum(1, t / 0.0005)
        s = _stereo(m, 0.1)
    elif name == "click":
        t = _t(0.04)
        n = rng.standard_normal(len(t))
        hp = n - _onepole_lp(n, np.full(len(t), 1800.0))
        m = (0.7 * hp + 0.6 * np.sin(2 * np.pi * 1650 * t)) * np.exp(-t / 0.006) * np.minimum(1, t / 0.0004)
        s = _stereo(m)
    elif name == "snip":
        t = _t(0.12)
        n = rng.standard_normal(len(t))
        hp = n - _onepole_lp(n, np.full(len(t), 3000.0))
        e = np.exp(-t / 0.005) + 0.8 * np.exp(-np.clip(t - 0.035, 0, None) / 0.006) * (t >= 0.035)
        m = (hp + 0.5 * np.sin(2 * np.pi * 4200 * t)) * e * np.minimum(1, t / 0.0004)
        s = _stereo(m, -0.1)
    elif name == "ding":
        t = _t(0.9)
        m = sum(a * np.sin(2 * np.pi * 1318.5 * r * t) * np.exp(-t / d) for a, r, d in ((1, 1, 0.35), (0.45, 2.76, 0.16), (0.25, 5.4, 0.07), (0.3, 2.0, 0.25)))
        m = m * np.minimum(1, t / 0.002)
        s = _stereo(m)
    elif name == "hit":
        t = _t(0.3)
        f = 52 + 110 * np.exp(-t / 0.03)
        ph = 2 * np.pi * np.cumsum(f) / SR
        m = np.sin(ph) * np.exp(-t / 0.09) * np.minimum(1, t / 0.0015)
        n = rng.standard_normal(len(t))
        m += 0.35 * (n - _onepole_lp(n, np.full(len(t), 2500.0))) * np.exp(-t / 0.004)
        s = _stereo(m)
    elif name == "boom":
        t = _t(0.7)
        f = 38 + 140 * np.exp(-t / 0.045)
        ph = 2 * np.pi * np.cumsum(f) / SR
        m = np.sin(ph) * np.exp(-t / 0.22) * np.minimum(1, t / 0.002)
        m += 0.5 * np.sin(2 * np.pi * np.cumsum(f * 0.5) / SR) * np.exp(-t / 0.35) * np.minimum(1, t / 0.004)  # the sub octave under it
        n = rng.standard_normal(len(t))
        m += 0.3 * _onepole_lp(n, np.full(len(t), 900.0)) * np.exp(-t / 0.012)  # the slap on top
        s = _stereo(m)
    elif name == "scratch":
        t = _t(0.32)
        n = rng.standard_normal(len(t))
        # three pulls of the record: the noise band sweeps down, up, down, each a little shorter
        fc = np.where(t < 0.12, 2600 - 1700 * t / 0.12, np.where(t < 0.21, 900 + 1900 * (t - 0.12) / 0.09, 2800 - 2100 * (t - 0.21) / 0.11))
        hp = n - _onepole_lp(n, np.full(len(t), 500.0))
        band = _onepole_lp(hp, fc)
        env = np.where(t < 0.12, 1.0, np.where(t < 0.21, 0.85, 0.7)) * np.where((t > 0.115) & (t < 0.125) | (t > 0.205) & (t < 0.215), 0.15, 1.0)
        tone = 0.35 * np.sin(2 * np.pi * np.cumsum(fc * 0.25) / SR)
        m = (band / max(1e-9, np.abs(band).max()) + tone) * env * np.minimum(1, t / 0.0015) * np.exp(-np.clip(t - 0.27, 0, None) / 0.02)
        s = _stereo(m, -0.15)
    elif name == "cash":
        t = _t(0.55)
        # the drawer: two metallic clinks, then the bell
        m = np.zeros(len(t))
        for at, fr in ((0.0, 3150.0), (0.07, 2650.0)):
            tt = np.clip(t - at, 0, None)
            m += (np.sin(2 * np.pi * fr * tt) + 0.5 * np.sin(2 * np.pi * fr * 1.41 * tt)) * np.exp(-tt / 0.018) * (t >= at)
        n = rng.standard_normal(len(t))
        m += 0.4 * (n - _onepole_lp(n, np.full(len(t), 2500.0))) * np.exp(-t / 0.004)
        tb = np.clip(t - 0.12, 0, None)
        m += 0.9 * sum(a * np.sin(2 * np.pi * 2093 * r * tb) * np.exp(-tb / d) for a, r, d in ((1, 1, 0.3), (0.5, 2.4, 0.12), (0.3, 4.1, 0.06))) * (t >= 0.12)
        m *= np.minimum(1, t / 0.0006)
        s = _stereo(m, 0.1)
    elif name == "shutter":
        t = _t(0.14)
        n = rng.standard_normal(len(t))
        hp = n - _onepole_lp(n, np.full(len(t), 1500.0))
        # the mirror up, the curtain, the mirror down: three clicks
        e = np.exp(-t / 0.004) + 0.7 * np.exp(-np.clip(t - 0.03, 0, None) / 0.012) * (t >= 0.03) + 0.9 * np.exp(-np.clip(t - 0.09, 0, None) / 0.005) * (t >= 0.09)
        m = (hp + 0.4 * np.sin(2 * np.pi * 1900 * t)) * e * np.minimum(1, t / 0.0004)
        s = _stereo(m)
    elif name == "bell":
        t = _t(0.45)
        m = np.zeros(len(t))
        for at, fr in ((0.0, 1760.0), (0.11, 2217.0)):  # two notes up, like a phone
            tt = np.clip(t - at, 0, None)
            m += (np.sin(2 * np.pi * fr * tt) + 0.35 * np.sin(2 * np.pi * fr * 2.0 * tt) + 0.2 * np.sin(2 * np.pi * fr * 3.01 * tt)) * np.exp(-tt / 0.14) * (t >= at)
        m *= np.minimum(1, t / 0.0015)
        s = _stereo(m, 0.05)
    elif name == "riser":
        t = _t(0.6)
        n = rng.standard_normal(len(t))
        fc = 300 + 5200 * (t / 0.6) ** 2
        hp = n - _onepole_lp(n, np.full(len(t), 180.0))
        band = _onepole_lp(hp, fc)
        tone = 0.3 * np.sin(2 * np.pi * np.cumsum(110 + 330 * t / 0.6) / SR)
        env = np.minimum(1, t / 0.004) * (0.55 + 0.45 * t / 0.6) * np.exp(-np.clip(t - 0.56, 0, None) / 0.012)
        m = (band / max(1e-9, np.abs(band).max()) + tone) * env
        s = np.stack([m * (0.8 + 0.2 * np.cos(2 * np.pi * 1.5 * t)), m * (0.8 - 0.2 * np.cos(2 * np.pi * 1.5 * t))], axis=1)
    else:
        raise ValueError(name)
    s = s / max(1e-9, np.abs(s).max())
    return s.astype(np.float32)


def onset(x: np.ndarray, rel_db: float = -20.0) -> float:
    """Seconds from the start to the first 1 ms where the sound reaches rel_db of its peak."""
    m = np.abs(x).max(axis=1) if x.ndim == 2 else np.abs(x)
    n = len(m) // 48 * 48
    env = m[:n].reshape(-1, 48).max(axis=1)
    k = int(np.argmax(env >= env.max() * 10 ** (rel_db / 20)))
    return k / 1000.0


def stem(hits: list[dict], D: float, voice_peak_db: float) -> tuple[np.ndarray, list[dict]]:
    """hits [{t, sound, why}] -> (stereo float32 at 48 kHz, laid-out list with sample, gain, onset)."""
    out = np.zeros((int(math.ceil(D * SR)) + SR, 2), np.float32)
    cache: dict[str, np.ndarray] = {}
    laid = []
    for h in hits:
        snd = h["sound"]
        if snd.startswith("ref:"):
            # the reference's own hit (refsound.py), as loud against her loudest word as it was against his
            if snd not in cache:
                from . import refsound as REFS
                from .dissect import cache_dir
                cache[snd] = REFS.hit_sample(cache_dir(), snd)
            if cache[snd] is not None:
                x, level = cache[snd]
                under = -(level + 1.0)   # the sample's peak is at -1 dBFS
            else:  # not on this machine: studio's own sound for that element
                snd = h.get("alt") or "pop"
        if not snd.startswith("ref:"):
            if snd not in cache:
                cache[snd] = make(snd)
            x, under = cache[snd], UNDER[snd]
        gain = 10 ** ((voice_peak_db - under) / 20)
        i0 = int(round(h["t"] * SR))
        seg = out[i0:i0 + len(x)]
        seg += x[: len(seg)] * gain
        laid.append(dict(h, sound=snd, sample=i0, gain_db=round(voice_peak_db - under, 1), onset_ms=round(onset(x) * 1000, 1)))
    return out[: int(round(D * SR))], laid


def write_wav(path: str, x: np.ndarray, sr: int = SR) -> None:
    y = np.clip(x, -1, 1)
    with wave.open(path, "wb") as w:
        w.setnchannels(y.shape[1] if y.ndim == 2 else 1)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes((y * 32767).astype("<i2").tobytes())


def read_wav(path: str) -> np.ndarray:
    with wave.open(path, "rb") as w:
        n, ch, sw, sr = w.getnframes(), w.getnchannels(), w.getsampwidth(), w.getframerate()
        raw = w.readframes(n)
    assert sw == 2, "16-bit wav expected"
    x = np.frombuffer(raw, "<i2").astype(np.float32) / 32768
    x = x.reshape(-1, ch)
    if ch == 1:
        x = np.repeat(x, 2, axis=1)
    if sr != SR:
        idx = np.arange(int(len(x) * SR / sr)) * sr / SR
        x = np.stack([np.interp(idx, np.arange(len(x)), x[:, c]) for c in range(2)], axis=1).astype(np.float32)
    return x
