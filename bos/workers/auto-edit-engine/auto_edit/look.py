"""Colour. The reference's look is its Lab mean and spread (captions masked); new footage is moved halfway towards it
(Reinhard at 50%, lab exp 8: the safer setting, dE2000 5.98 -> 4.39), exported as a .cube LUT for ffmpeg's lut3d.
Her style kit's named filter (the editor's CSS looks) is approximated with ffmpeg's eq/colorchannelmixer."""
from __future__ import annotations

import cv2
import numpy as np


def to_lab(bgr_u8: np.ndarray) -> np.ndarray:
    return cv2.cvtColor(bgr_u8.astype(np.float32) / 255, cv2.COLOR_BGR2Lab)


def lab_stats(frames: np.ndarray, skip_rows: list[tuple[int, int]] | None = None) -> tuple[np.ndarray, np.ndarray]:
    m = np.ones(frames.shape[1:3], bool)
    for y0, y1 in skip_rows or []:
        m[max(0, y0):max(0, y1)] = False
    px = np.concatenate([to_lab(f)[m] for f in frames])
    return px.mean(0), px.std(0)


def reinhard(lab: np.ndarray, src, ref, strength: float) -> np.ndarray:
    (ms, ss), (mr, sr) = src, ref
    out = (lab - ms) * (sr / (ss + 1e-6)) + mr
    return lab + strength * (out - lab)


def write_cube(path: str, src, ref, strength: float, n: int = 33) -> None:
    g = np.linspace(0, 1, n)
    b, gg, r = np.meshgrid(g, g, g, indexing="ij")  # .cube order: red fastest, then green, then blue
    rgb = np.stack([r, gg, b], -1).reshape(-1, 1, 3).astype(np.float32)
    lab2 = reinhard(cv2.cvtColor(rgb, cv2.COLOR_RGB2Lab), src, ref, strength)
    out = np.clip(cv2.cvtColor(lab2.astype(np.float32), cv2.COLOR_Lab2RGB), 0, 1).reshape(-1, 3)
    with open(path, "w") as f:
        f.write(f'TITLE "studio-reference-match"\nLUT_3D_SIZE {n}\n')
        f.write("\n".join(f"{x:.5f} {y:.5f} {z:.5f}" for x, y, z in out) + "\n")


def kit_filter(name: str, k: float) -> str | None:
    """ffmpeg version of the editor's CSS filters (src/features/reel-editor/catalogue.ts FILTERS), k = intensity 0..1."""
    if k <= 0:
        return None
    if name == "warm":  # sepia(0.3k) saturate(1+0.2k) hue-rotate(-10k) brightness(1+0.04k)
        s = 0.3 * k
        return (f"colorchannelmixer=rr={1 - 0.607 * s:.3f}:rg={0.769 * s:.3f}:rb={0.189 * s:.3f}:gr={0.349 * s:.3f}:gg={1 - 0.314 * s:.3f}:"
                f"gb={0.168 * s:.3f}:br={0.272 * s:.3f}:bg={0.534 * s:.3f}:bb={1 - 0.869 * s:.3f},hue=h={-10 * k:.1f}:s={1 + 0.2 * k:.3f},"
                f"eq=brightness={0.04 * k * 0.5:.3f}")
    if name == "vivid":
        return f"eq=saturation={1 + 0.6 * k:.3f}:contrast={1 + 0.1 * k:.3f}"
    if name == "cool":
        return f"hue=h={12 * k:.1f}:s={1 + 0.1 * k:.3f},eq=brightness=0.01"
    if name == "bw":
        return f"hue=s={1 - k:.3f}"
    if name == "film":
        s = 0.18 * k
        return (f"colorchannelmixer=rr={1 - 0.607 * s:.3f}:rg={0.769 * s:.3f}:rb={0.189 * s:.3f}:gr={0.349 * s:.3f}:gg={1 - 0.314 * s:.3f}:"
                f"gb={0.168 * s:.3f}:br={0.272 * s:.3f}:bg={0.534 * s:.3f}:bb={1 - 0.869 * s:.3f},eq=contrast={1 + 0.12 * k:.3f}:saturation={1 - 0.1 * k:.3f}")
    return None  # natural / unknown
