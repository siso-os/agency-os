"""Studio auto-edit engine: dissect a reference clip, copy its edit onto raw takes, render a draft.

Runs on an ordinary CPU machine without per-film billing. Apple Vision is used on macOS when
installed; on Linux, OCR falls back to pytesseract when available and faces use OpenCV Haar cascades.
"""
__version__ = "0.1.0"
