# Atlas

The Atlas draws one house: its goals, its work hour by hour and day by day, and its tokens. It reads them from files
the house keeps, and draws them in the UI kit's side shell. The same page code runs two ways:

- **in an Agency OS box**, as a block, at `/b/atlas` (for people with `atlas.read`);
- **as a static site**, built from the same folder by `scripts/build.mjs`, for a house with no box yet.

It has no database and no model. Every request reads the folder through a small cache keyed on each file's time and
size; a build reads it once. Every sentence on a page is the house's own (see the last line of the contract).

The run view is lifted from the Projects Hub (`apps/projects`: `lib/goals.mjs`, `lib/ledger.mjs`, `lib/run-html.mjs`,
the `r-` rules of its stylesheet), typed and made tenant-free. The hub is unchanged and keeps drawing SISO's own run
view; this block imports nothing outside `packages/siso-blocks`.

## The contract

One folder per house, kept by that house in its own place. The block only reads it.

| File | What it holds |
|---|---|
| `atlas.json` | `{ "name": "<the house's name>", "timeZone": "<IANA zone>", "client": "<the client label its token rows carry, optional>" }`. Missing file: name "Atlas", zone UTC, no client. |
| `GOALS.md` | the goal tree, in the format `apps/projects/lib/goals.mjs` parses: `## 1. Project` headings, `- **1.1 Title** ▶ owner` goals, indented `- ✅ ...` sub-lines, marks ✅ done, ▶ in work, ○ not started, ⛔ needs you. |
| `records.json` | an array of rows (also accepted: `{ "records": [...] }`, and every `records/*.json` file, each an array; all are merged). |
| `usage.json` | optional. The spend block's usage answer (`{ "days": [...] }`, the shape of `GET /api/b/spend/usage`). Read only when the box has no spend block, and by the static build. |
| `now.json`, `branches.json`, `checks.json` | optional: the tracking parts of the house page (`src/track.ts` says each file's shape, `src/track-page.ts` draws them): Now, Next and Later, the branches not on main, the status checks. A file that is missing or not JSON says so in its own part, and the rest of the page is drawn. |

One row per record: `{ at, day, owner, ownerName, kind, text, detail, links, goal }`.
- `at`: ISO time, or null when the record has a day but no time. `day`: `YYYY-MM-DD` in the house's zone, always set.
- `kind`: `merged` (a merged pull request), `landed` (a status or log line), `said` (the client's or the founder's own
  words: the why), `report` (an agent's own report line; the page labels it a self-report).
- `text`: one sentence in the record's own words. `detail`: the whole record. `links`: `[{ label, url }]`, https only.
- `owner`: an id for who did it, or null. `ownerName`: their name, or null. `goal`: the goal id it serves (`1.2`), or null.
- A row with no readable `day`, an unknown `kind` or no `text` is left out and counted. The page says how many were
  left out, and the API lists each with its reason. The same row twice (same kind, at, day, owner and text) is drawn once.
- No model writes a word when a page is drawn. Every sentence on a page is a row's `text` or `detail`, a line of
  `GOALS.md`, or a number counted from them. Page chrome (headings, labels, empty states) is the only other text.

`test/fixtures/house/` is a made-up shop in this format: three days, all four kinds, two owners, three rows to leave
out, one duplicate, an image link and two models of tokens. Copy it to start a house's folder.

## What the pages show

- **The house** (`/b/atlas`, or `index.html`): a glance (goals in work, goals that need you, goals done, the last
  seven days' records and tokens), then the goals in bands (Needs you, In work, On the horizon, then Done, closed with
  its count), then day by day: the newest 14 days with a record or tokens, each with its records by kind and its tokens.
- **One day** (`/b/atlas/run/<day>`, or `run/<day>/index.html`): a glance (records by kind, owners at work, tokens,
  billed money and plan worth), then the day hour by hour, newest first, one group per owner (records that name no
  owner sit under "Owner not recorded"). Each record is its time,
  its kind (Merged, Landed, Said, Report) and its sentence; it opens in place to the rest of the record and its links.
  What was said is in quotation marks; a report is marked a self-report. An image link also shows as the image, asked for without a referrer, so the page's address is not sent to the image's host.
  The day before and the day after are linked, from the first day with a record up to today.
- **Every state says what it is**: no folder set, the folder missing, no records yet, no `GOALS.md`, a file that is
  not JSON, a zone the server does not know, rows left out, a day with no record, tokens not read (with the spend
  block's status), no token record. Money stays per currency, and billed API money stays apart from plan-seat worth.

## Run it in a box

The box mounts every block in its release, so a box on a release with `atlas` already serves it. Nothing to install
beyond the release:

1. Put the house's folder at `<BOX_ROOT>/atlas`, or set `ATLAS_DIR` to it. The block only reads it, so the house
   keeps writing it from its own place (a sync, a mount, a job that writes `records/<day>.json`).
2. Give people `atlas.read`. The box's role map gives CEO every capability and staff `atlas.read`; a host with its own
   map adds it there.
3. Behind Caddy, put `import <release>/atlas/block.caddy` inside the host's site block. It sends `/b/atlas*` to the
   api; without it, a site block that ends in its web app's fallback answers `/b/atlas` with the app's own not-found
   page.
4. Open `/b/atlas`. Without a session the page sends you to sign in (`ATLAS_SIGN_IN_PATH`, default `/sign-in`) and
   back; without `atlas.read` it answers a plain 403.

Tokens come from the spend block on the same box, asked with the visitor's own cookie (`GET /api/b/spend/usage`,
with `client` set to `atlas.json`'s `client`), so spend's own permission decides who sees them. A box with no spend
block (a 404) uses the folder's `usage.json`; any other answer means "tokens not read", and the page says so.

Settings (each an option of `createAtlasBlock()` too):

| Variable | What it is | Default |
|---|---|---|
| `ATLAS_DIR` | the house's folder | `<BOX_ROOT>/atlas` when `BOX_ROOT` is set, else none |
| `ATLAS_KIT_DIR` | the folder with the kit's `siso.css` and `siso.js` | `../ui-kit` in a release, `packages/ui/kit` in the monorepo |
| `ATLAS_HOST_NAME` | the name at the top of the side nav | `Agency OS` |
| `ATLAS_MARK` | the kit icon beside that name | none |
| `ATLAS_SIGN_IN_PATH` | where a visitor without a session goes, with `?next=` | `/sign-in` |
| `ATLAS_HOME_PATH` | the host's home, the nav's first row | `/` |

A bad setting stops the host starting, with the setting's name (`ATLAS_SETTINGS: ...`).

## Run it as a static site behind its own login

```sh
node atlas/scripts/build.mjs --dir <the house's folder> --out <site> [--base /path/] [--today YYYY-MM-DD]
# atlas: 6 pages written, 42 rows drawn, 3 rows left out (/abs/path/site)
```

It writes `index.html`, `run/index.html` (the newest day), `run/<day>/index.html` for every day from the first record
to today, and `assets/` (the kit's stylesheet and script and `atlas.css`, each hashed in its URL). Tokens come from the
folder's `usage.json`. `--base` is the path the site is served under (default `/`). Exit 0 built, 1 the folder could
not be read, 2 the command was asked wrong. It runs the block's `.ts` sources directly, so it needs Node 22.18 or newer
(on 22.6 to 22.17: `node --experimental-strip-types atlas/scripts/build.mjs ...`).

The built pages have no sign-in of their own, so serve them only behind one: a static host with an access gate in
front (for example Cloudflare Pages behind Cloudflare Access on the house's own name), or a web server with its own
login. Build again whenever the folder changes; the pages say "today" and "yesterday" only in a box, never in a build.

## The API

Three routes, each `{ data }`, behind the same session and `atlas.read`: `GET /api/b/atlas/goals`, `/days` and
`/day?day=YYYY-MM-DD`. Errors are 401 (no session), 403 (no `atlas.read`) and 422 (a day that is not a day). See
`API.md`, with one example answer each.

## Tests

```sh
cd packages/siso-blocks && npx vitest run atlas/test/
```

No Postgres and no network: rows, goals, tokens, the reader, every page state, the block on Hono with a fake host
and a fake spend block, and the static build. `install.sh` runs them without `DATABASE_URL_TEST`, since
`block.json` keeps no schema.

## Not built yet

- **The in-flight view** made by the block itself (open pull requests, running jobs), beside what landed; the tracking
  parts draw it from files a feeder writes.
- **The library of every link**: one page listing every link from every record, by kind and goal.
- **A page for the partner build standard**: it ships as a file in `atlas/docs/`, not yet drawn as a page.
