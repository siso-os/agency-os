# The shelf

725 open charts and parts from 40 libraries, already in the kit's colours, light and dark, with their licences. **Arc UI is whole
and first** (137 parts), then the chart libraries in catalogue order: Evil Charts, Bklit, shadcn/ui, Ssych and the rest.

Take from `bos/` first: those parts know loading, empty, error and stale, both languages and the phone. Take from here when the bank has
no such chart or part.

**See them running:** https://business-os-kit.siso-show.pages.dev/#/shelf

```sh
node bos/bin/parts.mjs shelf sankey           # find one; or a kind (bars, forms), or a maker ("arc ui")
node bos/bin/parts.mjs take arc:donut-chart   # copy it, all it leans on and its licence into src/taken, and say what to install
```

In an app made from the kit it is `npm run parts -- take arc:donut-chart`. A file the app has changed stays as the app made it.

## What is here

| Path | What it is |
|---|---|
| `vendor/<library>/` | the parts as you take them: their code, an example with made-up rows, `licences/` |
| `catalogue.json` | one line for each part: what it is, who made it, its files and packages. Written by `shelve.mjs`; never by hand |
| `shelf.css` | the colour and shape names these libraries use, each pointed at a `--sys-*` role, so a look changes them all |
| `package.json` | the packages some parts need, at the versions they are drawn with. Not a workspace: an app installs only what its part asks for |
| `intake/` | how they got here: `shelve.mjs` (copy, recolour, name), `roles.mjs`, `arc.json`, our own examples, and `left-out.json` with the reason for each one we refused |

## Rules

- **MIT, ISC, BSD or Apache only**, and the licence travels with the part. Nothing copied from a paid tier: Arc UI sells some of its
  parts, and those are not here. Nothing from 21st.dev, and no AGPL.
- **No server but the app's.** A part that fetched a photo, a map or a script from its maker's site draws it or brings it instead.
  No part holds a provider's key.
- **Our colours.** Fixed colours become roles; a part that cannot be recoloured is left out.
- `test/shelf.test.ts` holds all of this. After a change, look at them: `node shelf/intake/shoot.mjs --out /tmp/shots` draws every part
  in a real browser and says which came out empty or broken (`--mode dark`, `--phone`, `--look moss`, `--only <ids>`).

`shelve.mjs` reads a folder of downloaded libraries (`STAGE`), which is not kept in the repo.
