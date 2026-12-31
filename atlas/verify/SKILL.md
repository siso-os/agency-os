---
name: verify-atlas
description: "Use when you change, review or debug the Atlas block (packages/siso-blocks/atlas) and need proof its user flows still work: drives the real block in Node with atlas-agent.mjs, no browser, against the fixture house or a real house folder."
---

# Verify Atlas

Atlas draws one house: its goals, its work hour by hour and its tokens. This skill proves what a visitor sees still
works after a change, with one command, in under a second, with no browser. The features and their words are in
[`../FEATURE-MAP.md`](../FEATURE-MAP.md). Read it first. The driver is [`atlas-agent.mjs`](atlas-agent.mjs).

Everything below runs from `packages/siso-blocks`.

## Launch

There is no server to start. The driver mounts the real block (`src/server.ts`) on Hono in the same process, with a
stand-in host and a stand-in spend block, and sends the requests a browser would send.

1. `npm ci` once (it puts `hono` in `node_modules`).
2. Node 22.18 or newer (it runs the block's `.ts` sources directly).
3. The kit's `siso.css` and `siso.js` must be in `packages/ui/kit` (or set `ATLAS_KIT_DIR`).

## Doctor

`node atlas/verify/atlas-agent.mjs doctor` checks Node, `hono`, the kit's files and the house folder, and ends with
`PASS 4/4`. Run it first, and again after anything surprising. With `--dir <folder>` it reads that folder instead of
the fixture.

## Drive

- Every feature: `node atlas/verify/atlas-agent.mjs check`. It prints one line per step, then `PASS n/m`. It exits 1 if
  any step fails.
- One feature: `... check day` (ids: `house`, `day`, `tokens`, `states`, `access`, `static`; `... features` lists
  them).
- See a page as a visitor would, as text: `... page /b/atlas/run/2026-11-14 --as viewer`. Use this for a vague bug
  report or a screenshot: find the feature in the map, open its page, compare.
- See the API: `... api "/api/b/atlas/day?day=2026-11-14"`.
- A real house: add `--dir <folder>` (and `--spend absent`, the default with `--dir`, so tokens come from its
  `usage.json`). The journeys then check that every page agrees with the API. The fixture's own facts are skipped.

The fixture's facts (three days, 42 rows, 3 left out, 1 duplicate, two owners) are checked only on the fixture. When a
change moves one of them on purpose, change the fixture and the journey in the same commit, and say why.

The browser is still the right tool for how a page looks (layout, spacing, colour, phone width). For that, build the
static site (`node atlas/scripts/build.mjs --dir atlas/test/fixtures/house --out <site> --today 2026-11-15`) and run
the kit's page check on it (`hub.py check` in the `siso-ui` skill), then show it with `show-shots`.

## Evidence

- Write a proof file with every run you report: `... check --proof <your scratch folder>/atlas-proof.json`.
  It holds the time, the folder, the spend
  mode, the clock, and each step with what it observed.
- In a pull request, paste the `PASS n/m` line and the proof file's path. Paste any FAIL lines in full.
- A proof covers the features you ran. A feature you skipped is not verified through another one.

## Cleanup

The driver starts no process and opens no port. `check static` builds into a temporary folder and removes it. Nothing
else to clean. Keep the proof file.

## When the map is out of date

`test/verify.test.ts` fails when a feature heading in the map has no journey, or a journey has no heading. Fix the map
or the driver in the same change as the feature. For a full pass over every feature, use the `maintain-verification`
skill.
