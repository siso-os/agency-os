# Atlas feature map

What a visitor can do with Atlas, in their words, and how an agent drives and proves each feature without a browser.
Read this before you change or verify Atlas. Each feature's id (the word before the dash in its heading) is a `check`
id of the driver, and `test/verify.test.ts` fails when the two lists differ.

Driver: `node atlas/verify/atlas-agent.mjs` (run from `packages/siso-blocks`, Node 22.18 or newer, after `npm ci`)

Skill: [verify/SKILL.md](verify/SKILL.md) (launch, doctor, drive, evidence, cleanup)

## Baseline

- House: the fixture `test/fixtures/house/`, a made-up shop called Maple Street Tiles. It has three days of records
  (12 to 14 Nov 2026), all four kinds, two owners, three rows to leave out, one duplicate and two models of tokens.
  The clock is 2026-11-15 10:00 UTC. Pass `--dir <folder>` to drive a real house: journeys then check that every
  page agrees with the API, and skip the fixture's own facts.
- Visitors: `ceo` (every capability), `viewer` (`atlas.read`), `bot` (no capability), `none` (no session).
- Spend block: `--spend answers` (one day, 5,000,000 tokens, £7 billed), `absent` (no spend block, so tokens come from
  `usage.json`) or `forbidden` (spend answers 403).
- Look at any page as text: `node atlas/verify/atlas-agent.mjs page <path> [--as viewer]`. This prints the status, the
  headings, the glance numbers, the notes, the hours, the owners, the day links and the side nav. Look at the API with `api <path>`.

## Words

| Word | What the visitor sees | Where |
|---|---|---|
| house page | the house's name, a glance, the goals in bands, then day by day | `/b/atlas`, or `index.html` of a static build |
| glance | the row of numbers at the top of a page | every page |
| band | a group of goals: Needs you, In work, On the horizon, Done | house page |
| day page | one day hour by hour, newest first, one group per owner | `/b/atlas/run/<day>`; `/b/atlas/run` is the newest day |
| record | one line of work: Merged, Landed, Said (in quotation marks) or Report (a self-report) | day page |
| left out | a row the page could not draw, counted in a note with its reason | a note on every page |
| tokens | tokens on a day, billed money and plan worth, kept apart and per currency | glance, day by day |
| note | a line at the top that says what state the page is in | every page |

## Main flow

```mermaid
stateDiagram-v2
  [*] --> SignIn: no session (302)
  [*] --> Forbidden: no atlas.read (403)
  [*] --> House: atlas.read
  SignIn --> House: signed in, back to ?next
  House --> Day: a day in Day by day
  House --> Newest: /b/atlas/run
  Newest --> Day
  Day --> Day: the day before or after
  Day --> NoSuchDay: a path that is not a day (404)
  Day --> House: Home in the side nav
```

## house — The house page

The house page shows what the house is working on: how many goals are in work, need the owner or are done, the goals
in bands, and the newest days with a record or tokens.

- Sub-features: `house-glance` (the numbers), `house-bands` (goals by state), `house-days` (day by day).
- Reach: open `/b/atlas` in a box with `atlas.read`, or `index.html` of a static build.
- Drive: `node atlas/verify/atlas-agent.mjs check house`. To look: `... page /b/atlas`.
- Proves: the heading is the house's name from the API. "goals in work", "need you" and the Done band equal
  `GET /api/b/atlas/goals` counts. Every day `GET /api/b/atlas/days` lists is linked. Fixture: bands 2/2/3/2 and
  42 records in the last 7 days.
- Gotchas: "need you" counts goals and sub-lines marked ⛔ (`you + subsYou`), so it can be larger than the goals in
  the Needs you band. Pages say "today" and "yesterday" only in a box; a static build writes dates.

## day — One day hour by hour

A day page shows every record of one day, hour by hour, grouped by owner, with the day's glance and links to the days
on either side.

- Sub-features: `day-glance` (records by kind, owners, tokens), `day-hours` (hour groups), `day-nav` (day before
  and after), `day-newest` (`/run`), `day-missing` (404).
- Reach: choose a day under Day by day on the house page, or open `/b/atlas/run` for the newest day.
- Drive: `node atlas/verify/atlas-agent.mjs check day`. To look: `... page /b/atlas/run/2026-11-14`.
- Proves: the records number equals `GET /api/b/atlas/day` `counts.rows`, owners equal `owners`, and the hour groups
  plus the no-time group hold every record of the day. The day before is linked, and the side nav links back to
  the house page. `/run` draws the newest day. `/run/not-a-day` answers 404
  "No such day". Fixture: 2026-11-14 has 17 records and 2 owners, and links 2026-11-13.
- Gotchas: an hour group shows up to 3 records per owner and folds the rest behind "N records", so count the hour
  heading ("2 records · 1 owner"), not the visible lines. Records with no time get their own group at the end
  (marked `data-untimed`), and it counts toward the day's total.

## tokens — Tokens and money

The glance and each day show tokens, billed money and plan worth. They come from the spend block on the same box, from
the folder's `usage.json` when the box has no spend block, and never from a guess.

- Sub-features: `tokens-spend`, `tokens-file`, `tokens-not-read`.
- Reach: the house page's glance, each day in Day by day, and the day page's glance.
- Drive: `node atlas/verify/atlas-agent.mjs check tokens` (it runs all three spend modes itself).
- Proves: with spend answering, the day shows "5.0M tokens on the day" and "£7 billed". With no spend block, the API
  says `source: file` and the day shows "€0.40 billed". With spend refusing, the API says `not_read` and the house page
  says "Tokens not read."
- Gotchas: billed money and plan worth are never added together, and money stays per currency. Assert the exact
  glance text, not a sum.

## states — Every state says what it is

A page never hides a problem: rows it left out, a folder with no records, a file that is not JSON, a zone the server
does not know, or no folder at all each get a note at the top.

- Sub-features: `states-left-out`, `states-empty`, `states-invalid`, `states-zone`, `states-unset`.
- Reach: any page; the note sits above the glance.
- Drive: `node atlas/verify/atlas-agent.mjs check states` (it uses the `bare` and `wrapped` fixtures and an unset
  folder).
- Proves: the "N rows left out." note matches `left_out` in `GET /api/b/atlas/days`. Fixture: 42 rows, 3 left out,
  1 duplicate drawn once. The bare folder says "No records yet.". The wrapped folder names the file that is not JSON
  and the unknown zone. No folder says "No Atlas folder is set.".
- Gotchas: a duplicate is not left out. It is drawn once and counted in `duplicates`, not in the note.

## access — Who may look

Atlas is for people with `atlas.read`. Anyone else is sent to sign in or gets a plain refusal, and its pages are never
framed or cached.

- Sub-features: `access-sign-in`, `access-forbidden`, `access-headers`, `access-api`.
- Reach: open `/b/atlas` signed out, or as someone without `atlas.read`.
- Drive: `node atlas/verify/atlas-agent.mjs check access`. To look: `... page /b/atlas --as bot`.
- Proves: no session gets a 302 to `/sign-in?next=<the page>`. No `atlas.read` gets a 403 that names the permission. A
  reader's page has `x-frame-options: DENY`, `frame-ancestors 'none'` and `cache-control: no-store`. The API answers
  401 with no session and 403 without `atlas.read` on all three routes, and 422 for a day that is not a day.
- Gotchas: the sign-in path is the host's (`ATLAS_SIGN_IN_PATH`, default `/sign-in`). A host with its own path
  changes the redirect.

## static — The static site

A house with no box gets the same pages as a static site, built from the same code by `scripts/build.mjs`, to serve
behind its own login.

- Sub-features: `static-build`, `static-same-pages`, `static-no-sign-in`.
- Reach: `node atlas/scripts/build.mjs --dir <folder> --out <site> [--today YYYY-MM-DD]`, then open `<site>/index.html`.
- Drive: `node atlas/verify/atlas-agent.mjs check static` (it builds into a temporary folder and removes it).
- Proves: the build exits 0 and prints "N pages written". The static home has the box page's heading and the same
  bands. No static page has sign-in parts.
- Gotchas: the build needs the kit's `siso.css` and `siso.js` (`ATLAS_KIT_DIR`, default `packages/ui/kit` in the
  monorepo). A sparse checkout without `packages/ui/kit` fails here, and `doctor` says so.
