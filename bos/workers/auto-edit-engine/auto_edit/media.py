"""FFmpeg and media helpers. FFmpeg runs as a separate program (never linked), so its licence stays its own."""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys
from dataclasses import dataclass

import numpy as np

FPS = 30
OUT_W, OUT_H = 1080, 1920


def ffmpeg_path() -> str:
    for cand in (os.environ.get("AUTO_EDIT_FFMPEG"), shutil.which("ffmpeg"), os.path.expanduser("~/bin/ffmpeg"),
                 "/opt/homebrew/bin/ffmpeg", "/usr/local/bin/ffmpeg"):
        if cand and os.path.isfile(cand) and os.access(cand, os.X_OK):
            return cand
    raise RuntimeError("ffmpeg not found: brew install ffmpeg, or set AUTO_EDIT_FFMPEG")


FF_TIMEOUT = float(os.environ.get("AUTO_EDIT_FF_TIMEOUT", 600))  # a guard only: the scheduler stall is fixed in render.py (22 Oct)


def ff(args: list[str], check: bool = True) -> subprocess.CompletedProcess:
    cmd = [ffmpeg_path(), "-hide_banner", "-nostdin", "-v", "error", "-y", *args]
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=FF_TIMEOUT)
    except subprocess.TimeoutExpired:  # a hung ffmpeg would hold the edit until the worker's timeout: run it once more
        try:
            r = subprocess.run(cmd, capture_output=True, text=True, timeout=FF_TIMEOUT)
        except subprocess.TimeoutExpired:
            raise RuntimeError(f"ffmpeg stuck for {FF_TIMEOUT:.0f} s twice") from None
    if check and r.returncode:
        raise RuntimeError(f"ffmpeg failed: {r.stderr[-3000:]}")
    return r


def encoder() -> list[str]:
    """Final encode. Apple's hardware H.264 on a Mac (fast, no GPL codec involved); libx264 elsewhere."""
    want = os.environ.get("AUTO_EDIT_ENCODER")
    if want == "libx264" or (want is None and sys.platform != "darwin"):
        return ["-c:v", "libx264", "-preset", "medium", "-crf", "19"]
    return ["-c:v", "h264_videotoolbox", "-b:v", "12M", "-maxrate", "16M", "-allow_sw", "1"]


def intermediate_encoder() -> list[str]:
    if os.environ.get("AUTO_EDIT_ENCODER") == "libx264" or sys.platform != "darwin":
        return ["-c:v", "libx264", "-preset", "ultrafast", "-crf", "12"]
    return ["-c:v", "h264_videotoolbox", "-b:v", "30M", "-allow_sw", "1"]


@dataclass
class Probe:
    duration: float
    fps: float
    frames: int
    width: int
    height: int
    has_audio: bool


def probe(path: str) -> Probe:
    """Video facts without ffprobe (not every ffmpeg build ships it): OpenCV for the picture, ffmpeg -i for audio."""
    import cv2

    if not os.path.isfile(path):
        raise FileNotFoundError(path)
    cap = cv2.VideoCapture(path)
    fps = cap.get(cv2.CAP_PROP_FPS) or FPS
    n = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    w, h = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)), int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    cap.release()
    r = subprocess.run([ffmpeg_path(), "-hide_banner", "-i", path], capture_output=True, text=True)
    err = r.stderr
    m = re.search(r"Duration: (\d+):(\d+):([\d.]+)", err)
    dur = int(m[1]) * 3600 + int(m[2]) * 60 + float(m[3]) if m else (n / fps if fps else 0.0)
    if n <= 0:
        n = int(round(dur * fps))
    return Probe(duration=dur, fps=fps, frames=n, width=w, height=h, has_audio=bool(re.search(r"Stream #.*Audio:", err)))


def decode_frames(path: str, fps: float, w: int, h: int, start: float = 0.0, dur: float | None = None, gray: bool = False) -> np.ndarray:
    """Frames resampled to `fps` and resized (cover-cropped) to w x h, as one numpy array."""
    vf = f"fps={fps},scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h}"
    args = ["-ss", f"{start:.3f}"] if start > 0 else []
    args += ["-i", path] + (["-t", f"{dur:.3f}"] if dur else [])
    pix = "gray" if gray else "bgr24"
    r = subprocess.run([ffmpeg_path(), "-v", "error", "-nostdin", *args, "-vf", vf, "-f", "rawvideo", "-pix_fmt", pix, "-"],
                       capture_output=True, check=True)
    a = np.frombuffer(r.stdout, np.uint8)
    ch = 1 if gray else 3
    return a.reshape(-1, h, w) if gray else a.reshape(-1, h, w, ch)


def extract_audio(path: str, out_wav: str, sr: int = 22050) -> bool:
    if not probe(path).has_audio:
        return False
    ff(["-i", path, "-vn", "-ac", "1", "-ar", str(sr), out_wav])
    return True


def sha256_file(path: str) -> str:
    import hashlib

    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def jdump(obj, path: str) -> None:
    with open(path, "w") as f:
        json.dump(obj, f, indent=1, ensure_ascii=False, default=float)
        f.write("\n")


def jload(path: str):
    with open(path) as f:
        return json.load(f)
