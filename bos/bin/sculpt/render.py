"""Render the procedural clay models offline with a C++17 compiler, NumPy and Pillow."""

import argparse
import os
from pathlib import Path
import subprocess
import tempfile

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
MODELS = (
    "parcel", "report-bars", "invitation", "first-key", "star-medal", "gift",
    "trophy-cup", "flame", "rising-sun", "rest-moon", "rocket", "five-stars",
    "target", "headset", "stacked-books", "laurel", "handshake",
    "calendar-hourglass", "control-desk", "filing-cabinet", "headset-calendar", "ledger-coins", "recap-phone",
    "server-stack", "toolkit-box", "vault-shield", "voice-mic", "window-stack", "speech-bubbles",
    "checklist-board", "megaphone", "star-folder", "wallet-coins",
)
# What a trophy stands on (bos/src/awards/cabinet.tsx). No spot of its own: cut to its edge, and it lives with the cabinet.
BLOCK = "trophy-block"
# Warm porcelain under the studio light, down to deep brown in occluded areas.
RAMP = np.array([
    [40, 22, 26], [108, 68, 53], [188, 130, 99], [227, 181, 146],
    [247, 220, 192], [255, 248, 230], [255, 254, 249],
])


def paint(samples):
    light, coverage, pigment = samples.transpose(2, 0, 1)
    stops = [0, 72, 135, 180, 222, 247, 255]
    rgb = [np.interp(light, stops, channel) for channel in RAMP.T]
    base = Image.fromarray(np.dstack([*rgb, coverage]).astype("uint8"))
    # Let the upper-left highlight show through, even with a near-black brand.
    alpha = pigment * (0.96 - 0.21 * np.clip((light - 206) / 45, 0, 1)) * (coverage / 255)
    mask = Image.new("RGBA", base.size, "white")
    mask.putalpha(Image.fromarray(alpha.astype("uint8")))
    return base, mask


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=HERE.parent.parent / "src/scenery/clay", help="Where the spots go; the block goes to src/awards.")
    parser.add_argument("models", nargs="*", help="Render just these models. Defaults to all.")
    args = parser.parse_args()
    names = args.models or MODELS
    if unknown := set(names).difference(MODELS, [BLOCK]):
        parser.error(f"Unknown models: {', '.join(sorted(unknown))}")
    args.out.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as temp:
        exe = Path(temp) / "clay"
        subprocess.run([os.environ.get("CXX", "c++"), "-std=c++17", "-O3", "-ffast-math",
                        str(HERE / "clay.cpp"), "-o", str(exe)], check=True)
        for name in names:
            raw = subprocess.check_output([exe, str(MODELS.index(name) if name != BLOCK else -1)])
            samples = np.frombuffer(raw, dtype="uint8").reshape(480, 480, 3).astype("float32")
            base, mask = paint(samples)
            for suffix, image in [("", base), ("-mask", mask)]:
                path = args.out / f"{name}{suffix}.webp"
                if name == BLOCK:
                    # Seen from the studio's camera it is 1.86 wide and .9 high, of the 2 that a picture shows.
                    path = HERE.parent.parent / f"src/awards/block{suffix}.webp"
                    image = image.crop((17, 132, 463, 348))
                else:
                    image = image.resize((320, 320), Image.Resampling.LANCZOS)
                image.save(path, quality=89, method=4)
                if path.stat().st_size >= 40_000:
                    raise ValueError(f"{path} exceeds the clay budget")
            print(name, flush=True)


if __name__ == "__main__":
    main()
