"""Basic brand-free checks for Studio auto-edit worker modules and Linux OCR fallback."""
import json
import subprocess
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


class TestWorkerBasic(unittest.TestCase):
    def test_validate_edit_accepts_minimal_valid_file(self):
        sample = {
            "file": "sample.edit.json",
            "version": 1,
            "title": "Sample cut",
            "duration": 6.0,
            "ratio": "9:16",
            "strength": "more",
            "cuts": [0.0, 3.0],
            "items": [
                {
                    "id": "v1",
                    "track": "video",
                    "kind": "clip",
                    "name": "Opening",
                    "start": 0.0,
                    "duration": 3.0,
                    "source": "ref",
                    "enabled": True,
                },
                {
                    "id": "c1",
                    "track": "text",
                    "kind": "caption",
                    "name": "Hook",
                    "start": 0.2,
                    "duration": 2.4,
                    "source": "auto",
                    "enabled": True,
                },
            ],
        }
        with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as tf:
            json.dump(sample, tf)
            path = Path(tf.name)
        try:
            r = subprocess.run(["node", str(ROOT / "validate-edit.mjs"), str(path)], capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
            self.assertIn("valid: 2 items", r.stdout)
        finally:
            path.unlink(missing_ok=True)

    def test_validate_edit_rejects_bad_track(self):
        sample = {
            "file": "bad.edit.json",
            "duration": 3.0,
            "ratio": "9:16",
            "strength": "more",
            "cuts": [],
            "items": [
                {
                    "id": "x1",
                    "track": "bogus",
                    "kind": "clip",
                    "name": "Bad",
                    "start": 0.0,
                    "duration": 1.0,
                    "source": "you",
                    "enabled": True,
                }
            ],
        }
        with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as tf:
            json.dump(sample, tf)
            path = Path(tf.name)
        try:
            r = subprocess.run(["node", str(ROOT / "validate-edit.mjs"), str(path)], capture_output=True, text=True)
            self.assertEqual(r.returncode, 1)
        finally:
            path.unlink(missing_ok=True)

    def test_vision_declares_linux_fallback(self):
        src = (ROOT / "auto_edit" / "vision.py").read_text(encoding="utf-8")
        self.assertIn("pytesseract", src)
        self.assertIn("def ocr_backend", src)
        self.assertIn("haarcascade_frontalface_default.xml", src)


if __name__ == "__main__":
    unittest.main()
