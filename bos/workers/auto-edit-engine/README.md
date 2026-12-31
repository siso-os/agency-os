# Studio Auto-Edit Worker

Local CPU worker that sits beside the Agency OS app (`packages/siso-blocks/bos/workspace/`),
dissects a reference film (beats, cuts, words, motion, look), applies that edit plan onto raw takes,
and emits an `edit.json` file that opens directly inside the Studio browser editor.

## Layout
- `auto_edit/` — Python analysis, planning, subtitle, look, audio, and cut-check modules (no cloud API billing).
  - `vision.py` — Apple Vision on macOS; `pytesseract` OCR fallback on Linux (returns `[]` cleanly when missing); OpenCV Haar cascade for faces everywhere.
- `validate-edit.mjs` — Dependency-free validator checking `edit.json` against the Studio editor contract.
- `AGENT_RULES.md` — Distilled video rules for agents working in Studio.
- `worker.env.example` — Template configuration (keep real `worker.env` private with `chmod 600`).
- `requirements.txt` — Permissively licensed CPU dependencies (pins `av<19` for `faster-whisper`).
- `tests/` — Unit tests for pure worker helpers and contract validation.

## Quick Checks
```bash
node validate-edit.mjs path/to/edit.json
python3 -m pytest tests/test_worker_basic.py
```
