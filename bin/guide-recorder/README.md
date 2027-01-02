# Guide Recorder (`packages/siso-blocks/bin/guide-recorder`)

Commercial-safe, declarative script-to-video guide compiler and CI staleness gate for Agency OS.

## What it produces

From one declarative JSON guide script (`id`, `title`, `lang`, `route`, `tts`, `steps[]`), `record.mjs` generates:

1. `steps.md` — written step-by-step walkthrough with timestamps, routes, and target UI selectors.
2. `captions.vtt` — valid WebVTT subtitles synchronized to each narrated audio segment.
3. `timeline.json` — audio/video assembly timeline with per-step durations, SHA-256 hashes, and a deterministic `referenceFingerprint` of referenced routes and selectors.
4. `audio/<nn>-<step-id>.<ext>` — per-step narrated audio assets.

## Commercial-Safe TTS Licence Policy (Fail-Closed)

`tts-adapter.mjs` **only** accepts vetted commercial-safe TTS engines:

| Engine | Licence | Commercial use |
|---|---|---|
| `vieneu-tts` | Apache-2.0 | Allowed |
| `kokoro` | Apache-2.0 | Allowed |
| `piper` | MIT | Allowed |
| `elevenlabs` | Commercial API | Allowed |

Personal-use-only OS system TTS engines (`macOS say`, `apple-tts`, `windows-tts`, `sapi`, etc.) and personal-use OS system voices (`Linh`, `Samantha`, `Alex`, `Siri`, `Microsoft Zira`, etc.) are **explicitly refused** with `ForbiddenVoiceLicenseError`, even if passed under an approved engine name. Unknown engines and non-commercial/copyleft licences (`CC-BY-NC`, `GPL`, `AGPL`, `personal`) also fail closed.

## Usage

```bash
# Record a guide (dry-run generates deterministic WAV + captions + steps + timeline)
node packages/siso-blocks/bin/guide-recorder/record.mjs \
  --script path/to/guide.json \
  --out dist/guides/create-invoice

# CI staleness gate: fails (exit 1) when referenced UI selectors or routes drift
node packages/siso-blocks/bin/guide-recorder/stale.mjs \
  --guides path/to/guides/ \
  --src packages/siso-blocks/bos/workspace/src \
  --timeline dist/guides/create-invoice/timeline.json

# Run unit + planted-fault tests
node --test packages/siso-blocks/bin/guide-recorder/guide-recorder.test.mjs
```
