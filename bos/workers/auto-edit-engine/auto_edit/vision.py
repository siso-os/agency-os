"""On-device detectors for Studio auto-edit.

- On macOS: Apple Vision (free, on-device) reads on-screen text and detects faces.
- On Linux/other platforms: text reading falls back to pytesseract (Tesseract OCR) when
  installed (returns [] gracefully if missing), and faces fall back to OpenCV Haar cascades.
"""
from __future__ import annotations

import cv2
import numpy as np

try:  # pyobjc-framework-Vision (macOS)
    import Vision  # type: ignore
    from Foundation import NSData  # type: ignore

    HAVE_VISION = True
except Exception:  # pragma: no cover - not on macOS
    HAVE_VISION = False

try:  # pytesseract (Linux/cross-platform OCR fallback)
    import pytesseract  # type: ignore

    HAVE_TESSERACT = True
except Exception:  # pragma: no cover - optional dependency
    HAVE_TESSERACT = False

_haar = None


def _handler(img_bgr: np.ndarray):
    ok, buf = cv2.imencode(".png", img_bgr)
    if not ok:
        raise RuntimeError("Could not encode frame for Vision")
    data = NSData.dataWithBytes_length_(buf.tobytes(), len(buf))
    return Vision.VNImageRequestHandler.alloc().initWithData_options_(data, None)


def _box(bb, w: int, h: int) -> tuple[float, float, float, float]:
    """Vision's normalised bottom-left box -> pixel (x0, y0, x1, y1) with a top-left origin."""
    return (
        bb.origin.x * w,
        (1 - bb.origin.y - bb.size.height) * h,
        (bb.origin.x + bb.size.width) * w,
        (1 - bb.origin.y) * h,
    )


def _read_text_tesseract(img_bgr: np.ndarray) -> list[dict]:
    """Group Tesseract word detections by line into the same shape Vision returns."""
    if not HAVE_TESSERACT:
        return []
    try:
        rgb = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2RGB)
        data = pytesseract.image_to_data(rgb, output_type=pytesseract.Output.DICT)
    except Exception:
        return []
    lines: dict[tuple[int, int, int], list[tuple[str, float, tuple[float, float, float, float]]]] = {}
    n = len(data.get("text", []))
    for i in range(n):
        tok = (data["text"][i] or "").strip()
        try:
            conf = float(data["conf"][i])
        except Exception:
            conf = -1.0
        if not tok or conf < 30.0:
            continue
        key = (int(data["block_num"][i]), int(data["par_num"][i]), int(data["line_num"][i]))
        x = float(data["left"][i])
        y = float(data["top"][i])
        w = float(data["width"][i])
        h = float(data["height"][i])
        lines.setdefault(key, []).append((tok, conf / 100.0, (x, y, x + w, y + h)))
    out = []
    for entries in lines.values():
        text = " ".join(e[0] for e in entries)
        avg_conf = sum(e[1] for e in entries) / len(entries)
        x0 = min(e[2][0] for e in entries)
        y0 = min(e[2][1] for e in entries)
        x1 = max(e[2][2] for e in entries)
        y1 = max(e[2][3] for e in entries)
        out.append(
            dict(
                text=text,
                conf=avg_conf,
                box=(x0, y0, x1, y1),
                words=[(e[0], e[2]) for e in entries],
            )
        )
    return out


def read_text(img_bgr: np.ndarray) -> list[dict]:
    """Text lines: dict(text, conf, box, words=[(word, box)]). Accurate mode, no slang correction."""
    if not HAVE_VISION:
        return _read_text_tesseract(img_bgr)
    h, w = img_bgr.shape[:2]
    handler = _handler(img_bgr)
    req = Vision.VNRecognizeTextRequest.alloc().init()
    req.setRecognitionLevel_(0)
    req.setUsesLanguageCorrection_(False)
    req.setRecognitionLanguages_(["en-US"])
    handler.performRequests_error_([req], None)
    out = []
    for o in req.results() or []:
        c = o.topCandidates_(1)[0]
        text = str(c.string())
        box = _box(o.boundingBox(), w, h)
        words, pos = [], 0
        for tok in text.split(" "):
            if not tok:
                pos += 1
                continue
            try:
                wb, _err = c.boundingBoxForRange_error_((pos, len(tok)), None)
                words.append((tok, _box(wb.boundingBox(), w, h)))
            except Exception:
                words.append((tok, box))
            pos += len(tok) + 1
        out.append(dict(text=text, conf=float(c.confidence()), box=box, words=words))
    return out


def faces(img_bgr: np.ndarray) -> list[tuple[float, float, float, float]]:
    """Face boxes in pixels (x0, y0, x1, y1)."""
    h, w = img_bgr.shape[:2]
    if HAVE_VISION:
        handler = _handler(img_bgr)
        req = Vision.VNDetectFaceRectanglesRequest.alloc().init()
        handler.performRequests_error_([req], None)
        return [_box(o.boundingBox(), w, h) for o in (req.results() or []) if float(o.confidence()) >= 0.5]
    global _haar
    if _haar is None:
        _haar = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_default.xml")
    g = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2GRAY)
    return [
        (float(x), float(y), float(x + fw), float(y + fh))
        for x, y, fw, fh in _haar.detectMultiScale(g, 1.15, 5, minSize=(w // 12, w // 12))
    ]


def ocr_backend() -> str:
    """Report which OCR engine is active on this machine."""
    if HAVE_VISION:
        return "apple-vision"
    if HAVE_TESSERACT:
        return "tesseract"
    return "none"
