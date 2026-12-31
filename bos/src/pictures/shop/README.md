# Web shop photographs

Neutral room, category stage, and promise banner photographs bundled with the web shop template.

## Where they come from

Made for us on 31 Dec 2026 with an image model (Google Gemini), looked at one by one; no third-party licence is needed. Quiet natural tones (plaster, oak, linen, stone, daylight) so every picture sits cleanly beside any business's own action colour.

## Sizes and loading

- **Rooms** (`living-day`, `living-evening`, `kitchen-day`, `kitchen-evening`, `bedroom-day`, `bathroom-day`): `1440×960` and `720×480` WebP. Only the active room's day photo loads eagerly on the first page; evening and all other pictures load lazily.
- **Stages** (`stage-living`, `stage-storage`, `stage-kitchen`, `stage-table`, `stage-dining`, `stage-bedroom`, `stage-rugs`, `stage-light`, `stage-bath`, `stage-garden`, `stage-plain`): `960×1440` and `480×720` WebP. Upper 45 % stays calm for white headings over the house's deep-colour scrim; lower surface holds a product cut-out.
- **Banners** (`why-made` for a guarantee, `why-brought` for delivery, `why-back` for sending back, `why-shown` for a shop to come to; chosen by the sign of the promise): `1440×810` and `720×405` WebP. Calm left half for HTML copy (never baked into pixels).

## How to add a picture

1. Save both widths as WebP (`quality ~80`) inside this folder using `<name>-<large>.webp` and `<name>-<small>.webp`.
2. Keep the image free of text, digits, logos, faces, or strong saturated colour.
3. Add an entry to `SHOP_ROOMS`, `SHOP_STAGES`, or `SHOP_BANNERS` in `index.ts` using `pair(...)`, which gives the page and the server the same address, and add its English/Vietnamese keyword mapping in `bos/workspace/src/shop/lib/scenery.ts`.
