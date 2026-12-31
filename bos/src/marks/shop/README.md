# Web shop 3D marks, sale picture and silks

House-coloured 3D icons, the sale gift group cut-out, and silk backgrounds bundled with the web shop template.

## Where they come from

Made for us on 31 Dec 2026 with an image model (Google Gemini), looked at one by one; no third-party licence is needed. Painted in cobalt blue (around `#255ecb`), warm cream, and gold so `#bos-glaze` (same matrix as `bos/src/marks/ceramic.ts`) swaps only the blue to the business's `--sys-action` colour while leaving cream and gold untouched.

## Sizes and loading

- **Icons** (`truck`, `shield`, `back`, `card`, `help`, `chat`, `pin`, `store`, `cart`, `gift`, `clock`, `phone`, `paper`, `new`, `bag`, `tag`, `award`, `measure`): `128×128` and `64×64` WebP with alpha. Shown by `OwnIcon` at 28 px or larger; the drawn SVG set stays for smaller sizes and fallback.
- **Sale group** (`sale`): `1200×720` and `640×384` WebP with alpha, lazy-loaded at the right end of the sale band.
- **Silks** (`footer-silk` at `1920×1100` / `960×550`, `band-silk` at `1440×375` / `720×188`): WebP, lazy-loaded under a dark scrim in the house's deep colour so white text clears 4.5:1 across palettes.

## How to add a mark

1. Save both widths as transparent WebP (`quality ~80`) with clean edges on white and dark blue.
2. Paint only the house-colour parts in clean cobalt blue (`B` clearly above `R`), keeping cream and gold free of blue tint.
3. Add it to `SHOP_ICONS` (and `SHOP_ICON_NAMES`) in `index.ts` using `pair(...)`, which gives the page and the server the same address, and map it in `bos/workspace/src/shop/ui/kit/own-icon.tsx`.
4. Any file still waiting for final generated art uses a same-size plain stand-in in the worktree until replaced.
