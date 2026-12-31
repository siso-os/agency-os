# Spend: our ledger, fed by everything

What the business pays for, each month, in pounds: the plan seats and subscriptions with their renewal dates, the
charges they make, API money through a gateway, and, apart, what the plan seats' tokens were worth at the API list
price. One block, no engine beside it.

## The three objects

| Object | What it is | Where it comes from |
|---|---|---|
| commitment | a plan or a subscription: vendor, item, kind, every month or year, amount and currency, `started_on`, a renewal date (`anchor_on`), state (trial, active, cancelling, ended), `ended_on` | typed in once on the page (Add a cost), or imported |
| charge | money out on a day: vendor, item, kind (plan, api, software, compute, other), amount and currency, and the pounds with the rate that made them (`gbp_minor`, `fx_rate`, `fx_date`, `fx_source`) | posted by the block from commitments and billed usage, or imported |
| usage day | tokens (in, out, cache read, cache write) and requests for one day, key, provider and model, their value at list price, and `billed` | a Bifrost request log, token-ledger's `--rows` file, or imported |

Beside them, `waste_hour` holds where the plan tokens were wasted, hour by hour, and `waste_read` how far each
machine's ledger had read when its hours came in (below, "Where the plan was wasted"). `seat_limit` holds each SISO
seat's plan limits as last read (below, "Plan limits").

Every row has `client` (blank or one of `SPEND_CLIENTS`), `source` and `source_id` (unique together per object, so the
same file imported twice changes nothing), `note`, and its created and updated times. Every write is audited with its
before and after (`spend.audit`). Money is whole minor units of its own currency; amounts are parsed with BigInt,
never through a float.

## Spent, and what is not in it

- **Spent is charges only.** The page's big number and the export are the month's charges in pounds.
- **Plan charges post themselves.** For each renewal date from `started_on` up to today, while the state allows and
  before `ended_on`, there is exactly one charge keyed `commitment:<id>:<date>`. A seat entered on 14 Nov with
  `started_on` 3 Nov and its renewal on the 3rd shows its 3 Nov charge. A trial posts nothing; a cancelling plan
  posts until its end day, then turns ended by itself. Posting runs on mount, after every write, and hourly.
- **Billed usage is real money**, so it reaches Spent the same way: one api charge per usage source, provider, key,
  client, currency and month (`usage:<source>:<provider>:<key>:<client>:<currency>:<YYYY-MM>`). A Bifrost log is
  billed. An API invoice for a key the gateway already logs is the same money: import it as a charge only for keys
  the gateway does not see.
- **Plan-seat tokens are never charges.** token-ledger's rows are usage days with `billed=false`: the page shows what
  they were worth at list price, and a seat with a `usage_key` shows it in its drawer ("Worth at API list price").
- **A changed price** is best entered as ending the old commitment and adding the new one: editing a commitment's
  amount rewrites the charges it already posted.

## Pounds

Each charge gets the rate for its own day from `SPEND_FX_URL` (default: the ECB reference rate through Frankfurter
v2, `https://api.frankfurter.dev/v2/rates?date={date}&base={currency}&quotes=GBP&providers=ECB`, free and keyless),
cached in `spend.fx_rate`. A weekend or holiday takes the last rate before it. A rate published before the day asked
for is taken only once that day is over, so today's charge waits for today's fixing. Until a charge has a rate its
pounds are null: the page says "no rate yet" and leaves it out of the pounds, and the export's `fx_source` says
`no rate yet`. A GBP charge is its own pounds (rate 1). A failing source never fails a write; the page says it
failed, and the next run asks again. The fetch is injectable (`fx` option).

## Mounting

```ts
import { createSpendBlock } from "@siso-blocks/spend";
const spend = createSpendBlock(); // settings from SPEND_* (see block.json), or pass them as options
await migrateBlock(pool, spend);
spend.mount(app, host); // routes under /api/b/spend/, the page at /b/spend and its files at /b/spend/assets/*
// on shutdown: spend.stop() (or await spend.close()) clears the hourly timer
```

The host's session guard covers `/api/*`. The page at `/b/spend` reads `host.user(c)` itself: the host sets the user
there when a session exists (a soft session) and the page sends anyone else to `SPEND_SIGN_IN_PATH?next=…`. The page
is server-rendered in the UI kit's side shell; its stylesheet and script are served from the kit folder
(`SPEND_KIT_DIR`, default the release's `ui-kit`). It works at phone width.

## The page

"Spend, November": Spent in the month, Plans each month (with a trial's "+$20 if the … trial turns paid"), the next
renewal, adds and cancels, where the month went by kind, the items grouped by kind (Item, Source, Amount, Renews,
State; a row opens a drawer with the details, the charges and "Worth at API list price"), and the tokens apart. Add
a cost (a plan seat with its renewal date), Import a file (a preview first), Export the month. Empty and failure
states say what is true: "No charges in November yet.", "Bifrost: no requests logged this month.", "The ledger didn't
answer."

## Where the plan was wasted

The band under the glance answers "where did the plan go": the month's two biggest kinds of waste, each with its
dollars at list price, its share of what the plan tokens were worth, and who caused it, biggest first. The kinds are
the token ledger's own (`agents/harness/tokens/ledger.py`): long contexts (cache reads past 100k tokens), sub-agents
on Opus or Fable, Opus or Fable only reading (three or more read-only calls in a row), and cold restarts (a whole
context written again after the cache expired). One call can count under two kinds.

- **Who** is the owner thread the ledger named for the call's session. A run no thread owns is named by what started
  it, from its first prompt (the feed's `STARTERS`), else by its folder; one more line sums those runs and names
  their starters.
- **A partner house** is one total per hour (calls and dollars), named with its client, shown apart from the shares.
  Its seats are counted in its own house and never split here.
- **Exact.** Money is millionths of a dollar, so the page's cents are the ledger's sums rounded once.
- **The range is what the ledger read.** It runs from where the ledger's reading began to where it ended, to the
  minute (each import keeps its file's `from` and `to`), never to the top of the next hour: with 18:00 held and the
  ledger read to 18:08, it ends at 18:08, not 19:00. A read that runs past the month's end stops at it. Hours imported
  before reads were kept fall back to whole hours.
- **Stale** says so: in the current month, when the ledger's last read was over three hours ago, the band says the
  feed has sent nothing newer.

The rows come in as `token-ledger-hours` (below): the box's spend feed sums token-ledger's hour file
(`hours.json`, the one the Projects Hub run view reads) per hour, key and who on the laptop and sends only those
sums and names.

## Plan limits

The band under the glance answers "which seat is about to stop": one row per SISO seat with three bars, the 5-hour
window, the week and the week's Fable share, each with its % used and when it resets (UTC), then when the seat's
numbers were read. Amber from 80%, red from 95%; a window the plan did not report says "Not reported", and one whose
reset has passed since the read says "Reset" instead of an old %. A read older than two hours is **stale**: a note
names the seat and its age, its row says "Stale, over 2 h" and its bars go faint. When a seat's newest try failed but
its last read is still fresh, a note gives the reason. The band shows on the current month only: limits are now.

Import a local `limits.json` file containing only usage figures for the seats you manage.
The importer reads it as `seat-limits`: a seat's row is replaced only by a newer read, so a late file never makes a seat
look less used than it is. `GET /api/b/spend/limits` answers the same view for agents.

## Imports

The page's Import and the script do the same thing: a preview says new, same, changed or the errors for every row
and writes nothing; a commit writes every row or none, audited.

```sh
DATABASE_URL=postgres://… node spend/scripts/import.mjs commitment seats.csv            # PREVIEW n (nothing written)
DATABASE_URL=postgres://… node spend/scripts/import.mjs commitment seats.csv --commit   # IMPORTED n
DATABASE_URL=postgres://… node spend/scripts/import.mjs bifrost logs.json --commit      # GET /api/logs, or sqlite3 -json rows
DATABASE_URL=postgres://… node spend/scripts/import.mjs token-ledger rows.json --commit # ledger.py --rows OUT
DATABASE_URL=postgres://… node spend/scripts/import.mjs token-ledger-hours waste.json --commit # the spend feed's waste hours
DATABASE_URL=postgres://… node spend/scripts/import.mjs seat-limits limits.json --commit      # a machine's plan limits
```

`seat-limits` is one machine's file, `{machine, written_at, seats}`, each seat `{seat, plan, five_hour, seven_day,
fable, read_at, error}` with each window `{pct, resets_at}` (`pct` null when the plan reported none). A seat never read
is left out with a note. The script prints `seats: a added, u updated, s same, o older (kept out)`.

`token-ledger-hours` is one machine's file, `{machine, at, from, to, rows}`, each row `{hour, client, key, kind:
thread|run|house, who, calls, usd_micro, big_micro, cold_micro, fetch_micro, opsub_micro}`. Every hour the file covers
whole replaces that machine's rows for it; a first hour it holds only part of is kept when already held. The script
prints `hours: a added, r replaced, s same, k kept`, then `IMPORTED n` or `PREVIEW n (nothing written)`.

Files are CSV with a header, a JSON array, an object holding `rows`, `logs` or `data`, or JSON lines. Column names
are case-blind and a few aliases are read (`renews_on` for `anchor_on`, `date` for `charged_on`, `usd` for a usage
value). `test/fixtures/` has one of each. The sources `commitment` and `usage` are the block's own and are refused.

## Usage per day and client

`GET /api/b/spend/usage?from=YYYY-MM-DD&to=YYYY-MM-DD&client=SISO&by=model` answers what the usage days hold: tokens,
requests and their value per day and client (`billed` apart, each currency apart), with totals over the range. A
range is at most 366 days and defaults to this month so far; `client` is an exact match. It is the one read for a
client's tokens: the client Atlas reads it and keeps no ledger of its own. Shapes in [API.md](API.md).

A token-ledger row carries the client its file names (`client`, checked against `SPEND_CLIENTS`); the box's spend
feed names `SPEND_FEED_CLIENT` (default `SISO`) on every row. The client is not part of the row's `source_id`
(`day|login|provider|model`), so naming one for rows already held relabels them in place, audited: no new rows, the
same tokens and value. A token-ledger row that names no client (`ledger.py --rows` as it is) keeps the client the
ledger holds. A usage day is never lowered, but a file that holds less of a day still moves its client.

## Export

`GET /api/b/spend/export?m=YYYY-MM`: one plain CSV of the month's charges (RFC 4180, CRLF, `spend-YYYY-MM.csv`),
columns `date, vendor, item, kind, client, amount_gbp, amount, currency, fx_rate, fx_date, fx_source, source,
source_id, note`. A text cell that a spreadsheet would run as a formula gets a leading apostrophe.

## Tests

`npm test` from the package root with `DATABASE_URL_TEST` set: `test/unit.test.ts` (money, dates, CSV, FX, settings,
each importer on its fixture), `block.test.ts` (posting, rates, imports, export, capabilities), `page.test.ts`
(the page's states) and `cli.test.ts` (the script). Waste hours: "waste hours" in `unit.test.ts` (the file check,
the lines, rounding), "spend block waste hours" in `block.test.ts` (replace, keep, refuse, the month), and the band in
`page.test.ts`. Plan limits: "plan limits" in `unit.test.ts` (the file check, tones, stale, reset words), "spend block
plan limits" in `block.test.ts` (newer read wins, refuse, `GET /limits`) and the band in `page.test.ts`. The usage route and the client carry-through are in
`block.test.ts` ("usage per day and client", "token-ledger rows carry their client"); the query and the fold in
`unit.test.ts` ("usage query").
