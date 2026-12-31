# Spend block API (for people's screens and for agents alike)

Every action the page does is one of these JSON routes under `/api/b/spend/`, behind the host's session guard (no
session 401). An agent calls them with the same session rules as a person.

- Answers: `{ "data": ... }`. Refusals: `{ "error": { "code", "message" }, "detail": message }` with 401
  `UNAUTHENTICATED`, 403 `FORBIDDEN` (capability), 404 `NOT_FOUND`, 409 `SPEND_ALREADY_ENDED`, 422 `INVALID_REQUEST` /
  `SPEND_IMPORT_REFUSED` (which also carries `data`: the preview), 503 `SPEND_UNAVAILABLE`.
- Capabilities (the host maps its roles): `spend.read`, `spend.write`, `spend.manage`.
- Money is whole minor units as text (`"20000"` is $200.00); pounds are `gbp_minor`, null when the charge has no rate yet.

| Method | Path | Needs | What |
|---|---|---|---|
| GET | `/me` | read | `{ id, name, roles, can: {read, write, manage}, clients, time_zone, today, fx: {on, error, unquoted} }` (`unquoted`: currencies the FX source said it does not quote, asked again after a day) |
| GET | `/month?m=YYYY-MM` | read | the month (default this one): `spent` (charges only: `gbp_minor`, `charges`, `no_rate`, `no_rate_original`), `by_kind`, `plans` (run rate in pounds, trials), `next_renewal`, `changes` (added, ended), `groups` (items by kind, each with its charges, commitment and `worth`), `usage` (billed, plan, sources, `plan_worth`), `fx`, `waste` (below), `limits` (below) |
| GET | `/usage?from=YYYY-MM-DD&to=YYYY-MM-DD&client=&by=day\|model` | read | tokens, requests and value per day and client (below). 422 `INVALID_REQUEST` for a bad day, from after to, more than 366 days, or an unknown `by` |
| GET | `/limits` | read | each SISO seat's plan limits as last read (below, "Plan limits") |
| GET | `/commitments` | read | every commitment |
| POST | `/commitments` | write | `{ vendor, item, amount \| amount_minor, currency, period: month\|year, started_on, anchor_on?, state?: active\|trial, kind?, client?, usage_key?, note? }` → 201 the commitment; its due charges post at once |
| PATCH | `/commitments/:id` | write | any of those fields; the rest stay. A state back to active or trial clears `ended_on` |
| POST | `/commitments/:id/end` | write | `{ ended_on? }` (default today): a day ahead makes it `cancelling` until then, else `ended`; no charge on or after that day. 409 if already ended |
| POST | `/import` | manage | `{ object: commitment\|charge\|usage_day\|bifrost\|token-ledger, rows?: [...] \| text?: "<file>", commit?: false }` → `{ counts: {new, same, changed, error}, rows: [{row, status, label, source_id, changes?, errors?}], read, skipped, notes, committed }`. A preview writes nothing; a commit writes all rows or none (422 `SPEND_IMPORT_REFUSED` with the preview when any row has an error). `object: seat-limits` takes `file: {machine, written_at, seats}` or `text` (that file) → `{ import, machine, seats, counts: {added, updated, same, older}, notes, committed }`: a seat's row takes only a newer read. `object: token-ledger-hours` takes `file: {machine, at, from, to, rows}` or `text` (that file) → `{ import, machine, from, to, rows, value_micro, hours: {added, replaced, same, kept}, notes, committed }`; 422 `SPEND_IMPORT_REFUSED` names every wrong row |
| GET | `/export?m=YYYY-MM` | read | `text/csv`: the month's charges, `attachment; filename="spend-YYYY-MM.csv"` |

## Usage per day and client

`GET /api/b/spend/usage` is the read for "what tokens did we spend, and what were they worth, per client per day":
people's screens and agents (the client Atlas) read the usage days from here; there is no second ledger.

- `from`, `to`: days, both ends counted, at most 366 days apart. `to` defaults to today and `from` to the first day of
  `to`'s month, so no dates is this month so far. Today is in `SPEND_TIME_ZONE` (`time_zone` in the answer); a usage
  day is the day its source gave it.
- `client`: an exact match on the stored client (`SISO`, not `siso`); left out or blank is every client. A row with no
  client has `client: ""`.
- `by=model` adds `models` to each day line: provider and model with the same measures, most valuable first.

One day line per day, client, `billed` and currency, oldest day first. Value in one currency is never added to
another's; `value_minor` is in that currency's minor units (`"2150"` USD is $21.50). `billed: false` is plan-seat
tokens at API list price (what they were worth, never Spent); `billed: true` is a gateway's API money (it reaches
Spent as posted charges). Every measure is a whole number as text. `totals` are per client, billed and currency over
the range, with `days`: the days that had usage.

```json
{ "data": {
  "from": "2026-11-01", "to": "2026-11-15", "client": "SISO", "by": "day", "time_zone": "Europe/London",
  "days": [
    { "day": "2026-11-14", "client": "SISO", "billed": false, "currency": "USD", "tokens_in": "1200",
      "tokens_out": "450000", "tokens_cache_read": "9800000", "tokens_cache_write": "310000", "requests": "640",
      "value_minor": "2150" }
  ],
  "totals": [
    { "client": "SISO", "billed": false, "currency": "USD", "days": 1, "tokens_in": "1200", "tokens_out": "450000",
      "tokens_cache_read": "9800000", "tokens_cache_write": "310000", "requests": "640", "value_minor": "2150" }
  ]
} }
```

The page: `GET /b/spend?m=YYYY-MM` (a session, else 302 to the sign-in path with `?next=`), and its files at
`GET /b/spend/assets/{siso.css,siso.js,spend.css,spend.js}`.

## Waste in the month

`GET /month` carries `waste`, built from `waste_hour` for the month's hours (in `SPEND_TIME_ZONE`):

- `span`: `{from, to, hours, machines}`: where the ledger's reading began and where it ended (UTC, to the second,
  inside the month; each import keeps its file's `from` and `to`), how many hours held use, from which machines. Hours
  imported before reads were kept fall back to the first hour's start and the last hour's end.
- `own`: `{micro, cents, calls}`, the plan tokens' worth at list price in those hours (every row but a house's).
- `lines`: each kind (`big`, `opsub`, `fetch`, `cold`) biggest first, `{kind, label, what, micro, cents, share, who}`;
  `share` is of `own`, a percentage with one decimal; `who` is `[{who, kind: thread|run, keys, micro, cents, share}]`,
  biggest first, `share` of that line.
- `top`: the two biggest lines that hold any waste.
- `no_owner`: `{micro, cents, share, calls, starters: [{who, micro, cents, calls, share}]}` for runs no thread owns,
  or null.
- `houses`: `[{client, micro, cents, calls}]`, a partner house's one total each, apart from every share.
- `stale`: in the current month, the ledger's last read (`span.to`) was more than three hours ago.

`micro` is millionths of a US dollar as text; `cents` is it rounded half up.

## Plan limits

`GET /limits` (and `limits` in `GET /month`) is built from `seat_limit` at the host's now:

- `at`: when the view was built.
- `seats`: by seat name, `[{seat, plan, machine, read_at, age_min, stale, error, bars, worst}]`. `stale` is true when the
  read is older than `stale_after_min`; `error` is why the newest try failed when it failed after `read_at`, else null.
  `bars` is the three windows in order, `[{window: five_hour|seven_day|fable, label, pct, resets_at, tone:
  ok|warn|bad|idle, reset_since}]`: `pct` null when the plan reported none; `reset_since` true when `resets_at` has
  passed since the read (its `pct` is no longer true and its tone is idle). `worst` is the highest `pct` still true.
- `stale`: the seats whose read is stale. `stale_after_min` (120), `warn_at` (80), `bad_at` (95).
