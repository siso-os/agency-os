# Studio Agent Video Rules

Distilled rules for agents building or cutting films in Studio. Every rule came from real render bugs and production passes.

## Timing & Audio
1. **Lock beat timings to spoken words first.** Run Whisper locally (`faster-whisper` CPU or Apple Silicon MLX) to get exact word timestamps before placing captions, zooms, or overlays.
2. **Never trust approximate seek positions.** Normalize variable-frame-rate (VFR) takes to constant frame rate (CFR 30 fps) before cutting or compositing; VFR input causes cutout drift that grows linearly across the timeline.
3. **Avoid rounded `tl.set` boundaries.** Always land state flips slightly inside or on exact frame ticks (`frame / fps`); rounding a cue time pushes it one frame late and flashes the previous element.
4. **Never play two sound effects at once.** Route every cue through a single debounced chime gate (`canRing`) with a minimum gap between triggers (90 ms clicks, 180 ms cues).

## Overlays, Alpha & Fonts
5. **Render complex overlays as transparent VP9 WebM clips.** Split the edit into independent insert jobs, render each one in parallel, and composite behind or in front of the speaker cutout.
6. **Avoid `-webkit-mask-image` in headless Chromium renders.** Use SVG clip paths or canvas masks instead — WebKit mask images silently fail to composite cleanly in automated frame pipes.
7. **Watch `autoAlpha` opacity overrides.** Never combine CSS `transition: opacity` with programmatic timeline alpha toggles on the same element; one overwrites the other during scrubbed frame captures.
8. **Self-host every caption font.** Convert WOFF2 caption fonts to TTF with `fonttools` + `brotli` for `libass` / FFmpeg burns so rendered cuts match the browser preview identically.
9. **Respect social safe zones.** Keep captions and key headlines inside the central vertical band (clear top 10%, bottom 18%, sides 8%) so platform UI chrome never covers text.

## Verification
10. **Verify cuts on the actual finished film.** Extract and inspect real rendered frames at every cut boundary (`cutcheck.py`) rather than trusting preview timeline snapshots.
11. **Record provenance on every block.** Tag every item in `edit.json` as `ref` (from example), `auto` (machine added), or `you` (human changed) so humans can toggle or audit machine work in one step.
12. **Validate `edit.json` before saving a version.** Run `node workers/auto-edit-engine/validate-edit.mjs <edit.json>` to catch bad IDs, negative timestamps, or unknown tracks/kinds.

## Cross-platform Dependencies
- **macOS**: Apple Vision (`pyobjc-framework-Vision`) reads on-screen text and detects faces on device.
- **Linux**: `pytesseract` + Tesseract OCR replaces Apple Vision for text detection (returning `[]` cleanly if unavailable); OpenCV Haar cascade handles face detection everywhere.
- **PyAV pin**: Keep `av<19` when installing `faster-whisper` to avoid breaking binary decoding on Python 3.12+.
- **Deterministic stage captures**: Drive real HTML/CSS preview controls and pipe frames straight into FFmpeg for reproducible explainer renders and zero per-film API billing.
