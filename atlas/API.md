# Atlas API

Three routes, each answering `{ data }` as JSON with `cache-control: no-store`. Each needs the host's session and
`atlas.read`, the same as the pages. Nothing is written: every route reads the house's folder.

| Status | When | Body |
|---|---|---|
| 200 | the answer | `{ "data": ... }` |
| 401 | no session | `{ "error": { "code": "UNAUTHENTICATED", "message" }, "detail" }` |
| 403 | no `atlas.read` | `{ "error": { "code": "FORBIDDEN", "message" }, "detail" }` |
| 422 | `/day` with a day that is not `YYYY-MM-DD` from 2000 to 2100 | `{ "error": { "code": "INVALID_REQUEST", "message" }, "detail" }` |
| 503 | the folder could not be drawn at all | `{ "error": { "code": "ATLAS_UNAVAILABLE", "message" }, "detail" }` |

A folder that is not set, missing or unreadable is not an error: `folder` says which, the lists are empty, and the
spend block is not asked for tokens.
`tokens.state` is `ok` (with `source`: `spend`, the spend block on the same box, or `file`, the folder's
`usage.json`), `none` (no token record) or `not_read` (with the spend block's `status` and `why`). Token counts and
money are strings of whole numbers; money is in minor units, one figure per currency, billed apart from plan `worth`.

Every example below is the real answer for the fixture house (`test/fixtures/house/`, on 15 Nov 2026), with long
lists cut to their first item.

## GET /api/b/atlas/goals

The goal tree as `GOALS.md` says it, with each state counted (`subsYou`: sub-lines marked ⛔ under goals that are not).
`file` is the state of `GOALS.md`; `tree` is null when it could not be read.

```json
{
  "data": {
    "name": "Maple Street Tiles",
    "time_zone": "Europe/London",
    "folder": "ok",
    "file": {
      "state": "ok"
    },
    "counts": {
      "done": 2,
      "doing": 2,
      "todo": 2,
      "you": 1,
      "none": 1,
      "total": 8,
      "subsYou": 1
    },
    "tree": {
      "title": "Maple Street Tiles: goals",
      "intro": [
        "What the shop is building towards this winter."
      ],
      "projects": [
        {
          "num": "1",
          "id": "shop",
          "name": "Shop",
          "tagline": "orders online",
          "owner": "Website owner",
          "seat": null,
          "why": "customers ask to order samples without calling.",
          "line": 5,
          "goals": [
            {
              "id": "1.1",
              "title": "Sample orders on the site",
              "state": "doing",
              "owner": "Website owner",
              "inherited": false,
              "note": null,
              "line": 8,
              "subs": [
                {
                  "id": "1.1.1",
                  "text": "Sample picker on every tile page",
                  "state": "done",
                  "line": 9
                },
                {
                  "id": "1.1.2",
                  "text": "Pay for samples by card",
                  "state": "doing",
                  "line": 10
                },
                {
                  "id": "1.1.3",
                  "text": "Free samples over £50",
                  "state": "todo",
                  "line": 11
                }
              ]
            }
          ],
          "counts": {
            "done": 1,
            "doing": 1,
            "todo": 1,
            "you": 1,
            "none": 0,
            "total": 4
          }
        }
      ]
    }
  }
}
```

## GET /api/b/atlas/days

The house's days: each day with a record or tokens, newest first, its records by kind and its tokens. `range` is
the days a run page exists for (the first day with a record or tokens to today, at most 366). `rows` counts the rows
drawn, `left_out` the rows left out, `duplicates` the rows drawn once; `files` names every records file and its state.

```json
{
  "data": {
    "name": "Maple Street Tiles",
    "time_zone": "Europe/London",
    "folder": "ok",
    "today": "2026-11-15",
    "range": {
      "first": "2026-11-12",
      "last": "2026-11-15"
    },
    "newest": "2026-11-14",
    "tokens": {
      "state": "ok",
      "source": "file"
    },
    "days": [
      {
        "day": "2026-11-14",
        "counts": {
          "merged": 3,
          "landed": 7,
          "said": 3,
          "report": 4,
          "rows": 17
        },
        "tokens": {
          "day": "2026-11-14",
          "tokens_in": "192000",
          "tokens_out": "55000",
          "tokens_cache_read": "2000000",
          "tokens_cache_write": "150000",
          "requests": "118",
          "tokens": "2397000",
          "billed": [
            {
              "currency": "EUR",
              "minor": "40"
            }
          ],
          "worth": [
            {
              "currency": "USD",
              "minor": "1580"
            }
          ]
        }
      }
    ],
    "rows": 42,
    "left_out": 3,
    "duplicates": 1,
    "files": [
      {
        "file": "records.json",
        "state": {
          "state": "ok"
        },
        "rows": 28
      },
      {
        "file": "records/2026-11-14.json",
        "state": {
          "state": "ok"
        },
        "rows": 18
      }
    ]
  }
}
```

## GET /api/b/atlas/day?day=YYYY-MM-DD

One day: its neighbours within `range`, its records by kind, how many owners worked, its tokens (`tokens.day`, null
when there are none), its rows newest first, and every row left out in the house with its file, place and reason (a
row with no readable day cannot be placed on a day, so all are listed).

```json
{
  "data": {
    "name": "Maple Street Tiles",
    "time_zone": "Europe/London",
    "folder": "ok",
    "day": "2026-11-14",
    "prev": "2026-11-13",
    "next": "2026-11-15",
    "counts": {
      "merged": 3,
      "landed": 7,
      "said": 3,
      "report": 4,
      "rows": 17
    },
    "owners": 2,
    "tokens": {
      "state": "ok",
      "source": "file",
      "day": {
        "tokens_in": "192000",
        "tokens_out": "55000",
        "tokens_cache_read": "2000000",
        "tokens_cache_write": "150000",
        "requests": "118",
        "tokens": "2397000",
        "billed": [
          {
            "currency": "EUR",
            "minor": "40"
          }
        ],
        "worth": [
          {
            "currency": "USD",
            "minor": "1580"
          }
        ],
        "days": 1
      }
    },
    "rows": [
      {
        "at": "2026-11-14T13:40:00.000Z",
        "day": "2026-11-14",
        "owner": "web",
        "ownerName": "Website owner",
        "kind": "merged",
        "text": "Show the sample price on the basket page (#47).",
        "detail": null,
        "links": [
          {
            "label": "#47",
            "url": "https://github.com/maple-street-tiles/shop/pull/47"
          }
        ],
        "goal": "1.1"
      }
    ],
    "left_out": [
      {
        "file": "records.json",
        "index": 25,
        "reason": "no_day",
        "why": "no readable day",
        "day": "13 Nov",
        "kind": "landed"
      }
    ],
    "duplicates": 1
  }
}
```

A day that is not a day (`?day=14-11-2026`), 422:

```json
{
  "error": {
    "code": "INVALID_REQUEST",
    "message": "day must be a day, YYYY-MM-DD, from 2000 to 2100"
  },
  "detail": "day must be a day, YYYY-MM-DD, from 2000 to 2100"
}
```
