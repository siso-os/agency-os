# Make a part for the Agency OS kit

A part is a piece of a screen that any business can use: a sign-in page, a profile, a work queue. It is taken whole and
never redrawn. This page is all you need to add one.

## Start from what exists

1. **Look here first.** `bos/src/catalogue.ts` lists every part with when to use it; `ui/src/index.ts` is the base kit
   (Button, Input, Field, Dialog, Drawer, Tabs, DataTable, Avatar, charts, all of Arc UI's look on our colours). Compose these.
2. **Then the UI Hub:** `siso uihub find <words>`, `siso uihub show <id>`, `siso uihub take <id> <folder>` (put it in a
   scratch folder, never in the kit). `OUR PICK` and `PICK` first; Arc UI (`arc:`) is the house favourite. Read the code,
   keep its best idea, and write it again on our tokens. Never one marked `[needs a key]`. MIT, ISC, Apache-2.0, BSD only.
3. **Say where it came from:** line 1 of the part is exactly `// uihub: siso:bos-<id>`; the library goes in the catalogue
   entry's `origin` ("shape from arc:login-centered, MIT, written again").

## What good looks like here

- **It shows, it does not explain.** A number is a bar, a person is a face, a state is a drawing. No paragraph tells the
  reader what the screen is.
- **One bold thing per screen,** everything else quiet. Generous type for the one thing (28 to 40 px, `--sys-font-display`),
  14 px for work.
- **Real product, not a template:** believable names, dates and amounts for a real trade; no "Lorem", no "John Doe", no "Acme".
- **Never:** glowing borders, gradient text, glass, neon, a box inside a box, a coloured stripe on a card's side, small
  capitals over headings, emoji as icons, a grid of identical icon cards.
- **Text** at least 12 px, contrast 4.5:1. **Touch** 44 px on a phone, inputs 16 px there. **Motion** 150 to 250 ms on
  transform and opacity only, off under `prefers-reduced-motion`.
- **Words** are plain, sentence case, and say what happens: "Send the code", not "Submit".

## The contract (tests check it)

- **Props** extend `BosCommon` (`status, why, onRetry, readOnly, className`) and draw through
  `<BosFrame status={status} why={why} onRetry={onRetry} label={t('x.label')} height={200}>{() => …}</BosFrame>`.
  Data and callbacks come in as props. No fetch, no router, no storage without a `store` prop.
- **Colour** only from `--sys-*` roles (`ui/tokens/default.css`): `--sys-canvas, -surface, -surface-sunken, -ink,
  -ink-muted, -line, -line-strong, -action, -action-tint, -action-ink, -ink-on-action, -ok/-warn/-crit/-info` with `-tint`
  and `-ink`. No hex, no `rgb()`, no Tailwind palette colour. Light, dark and all 12 looks then work without a line of yours.
  A part that must stand dark on a light page says `color-scheme: dark` and uses `--look-deep` as its ground.
- **CSS** goes in the folder's one file, inside `@layer kit { }`, classes `.bos-<thing>`; fold with container queries.
- **Words** in the folder's `words.ts`, Vietnamese and English, read with `useBosT()` from the folder's own `say.ts`, so a page brings only the words of what is on it (never from `core/i18n.ts`, which has the whole bank).
- **Icons** from `lucide-react` by name; ours are drawn in their place (`bos/src/icons`). A name we have not drawn fails the
  type check: use another, or say which you need. **Drawings:** `Scene`, `Emblem`, `Face` from `../art/index.ts`.
- **Money, dates, numbers** through `formatMoney`, `formatNumber`, `intlLocale(getLocale())`. Long lists through `useWindow`.
- **Every part has** a line in the folder's `index.ts`, an entry in its `catalogue.ts`, and a demo in its `demos.tsx` with all
  15 edge cases (`around()` from `../game/demos.tsx` fills the shared ones). `page: true` on a demo that fills the window.
- **Demo data is made up.** No client, partner or product name of ours anywhere (`node bin/tenant-guard.mjs` checks).

Read these three before you write: `bos/src/pages/work-queue.tsx`, `bos/src/pages/demos.tsx`, `bos/src/game/wins-card.tsx`.

## See it, then check it

```sh
node showroom/proof.mjs sign-in --out /tmp/proof       # pictures: desktop, dark, phone. Open them. Look hard.
npx tsc -p tsconfig.web.json --noEmit                   # types
npx vitest run bos/test/bank- -t "sign-in|invite"        # your parts' edge cases, in both languages
node bin/tenant-guard.mjs
```

A part is done when you have looked at its three pictures and would show them to a designer you admire.
