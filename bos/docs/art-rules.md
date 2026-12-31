# Art house style and rules

Reusable visual rules for generated and drawn art across the Agency OS.

## Palette separation and recolouring

- Never bake a single client's brand colour into static clay renders. Store a **neutral shaded form** (`<name>-<size>.webp`) and a **white alpha mask** (`<name>-<size>-mask.webp`) separately.
- Keep warm clay/ivory surfaces, paper, metal trims, and contact shadows intact outside the mask.
- Tint at runtime using the active look's `--sys-action` token through CSS `mask-image` and `mix-blend-mode: multiply` inside an isolated box (`isolation: isolate`). One picture serves every client look in light and dark mode with zero re-encoding.
- Deliver one square WebP of 320 px for the shape and one for its paint, each under 40 KB, in `src/scenery/clay/`; `clay-files.ts` names them, and a page fetches one when it draws it.

## Energy pairs (lit vs dim)

Every subject that stands for a state has two visual energy levels:

- **Lit**: full brand tint, clear presence — something is happening or reached.
- **Dim**: same silhouette and shading, muted saturation, no brand tint, no sparkles, no glow. Reads *not yet*, never *broken* or *sad*.

Art must never imply fake data. Never place a lit trophy, glowing dial, or celebration spot on an empty page or unset goal.

## Composition and layering

- **Layer stack**: CSS surface/ground -> optional subtle light or particle layer -> bare object with clean transparent alpha. Never bake card backgrounds, floor planes, or gradients into objects.
- **Overlay badges**: keep state marks (pause, check, warning, cross) separate from the base object so one object covers every state.
- **Three-quarter tilt**: keep isometric machined objects and soft-3D clay spots on a shared upper-left studio light and three-quarter angle so mixed sets sit coherently on one sheet.
- **Readability floor**: objects must read clearly at 64 px without hairline noise. Never bake letters, numbers, brand marks, or client UI chrome into illustrations.

## Selection hygiene

- Exclude any illustration containing a client mark, logo ring, product name, readable text, real person, or adult-only subject.
- Record each asset's source, licence, size, and SHA-256 receipt when pulling new packs.
