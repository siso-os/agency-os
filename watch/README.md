# External Uptime Worker (`@siso-blocks/watch`)

Self-hosted Cloudflare Worker that checks a business's public and internal endpoints every minute from outside its own servers. Idle by default until endpoints are listed in `HOUSE.things`.

## How it works

- **Three-state checks**: each probe resolves to **up**, **down**, or **unknown** (HTTP 401/403/407/429/451, anti-bot challenges, or a canary check showing the worker itself lost connectivity). Unknown never triggers false outage pages.
- **Two-round confirmation**: one failed minute is ignored as transient noise; two consecutive failures open an outage and emit one alert, repeating on a backoff cadence (1 h, 4 h, 12 h, then daily) until recovery.
- **Write-ahead alert queue**: pending Telegram and ntfy notifications are persisted to Durable Object storage before any outbound HTTP call, retried up to 8 times with exponential backoff and `Retry-After` respect.
- **Public & internal endpoints**:
  - `GET /` — zero-script HTML status page with 90-day daily uptime bars and 14-day incident log (EN/VI).
  - `GET /status.json` — machine-readable public snapshot (excludes items marked `"inside": true` and target URLs).
  - `GET /beat/<WORD>` — authenticated bidirectional heartbeat used by the workspace to report liveness and read full monitor status.

## Quick setup

1. Duplicate `wrangler.jsonc` for your deployment and populate `vars.HOUSE` (`name`, `lang`, `zone`, `things`).
2. Add secrets: `npx wrangler secret put WORD` (at least 20 characters), plus `TELEGRAM_TOKEN` & `TELEGRAM_CHAT` and/or `NTFY_TOPIC`.
3. Deploy with `npx wrangler deploy`.
4. Point the Agency OS watcher setting at `https://<worker-host>/beat/<WORD>`.

## Daily storage budget (measured in `test/watch.test.ts`)

Durable Object writes happen only on state transitions and a 5-minute heartbeat checkpoint. Verified against an in-memory store for up to 30 targets:

| Scenario | Cron ticks / day | Storage writes / day |
| --- | ---: | ---: |
| Idle (`things: []`) | 1,440 | 0 |
| Quiet day (all healthy) | 1,440 | < 300 |
| Heavy flapping (30 targets cycling every 10 min) | 1,440 | < 2,000 |

Up to 30 targets fit safely inside Cloudflare Workers' 50-subrequest per-invocation limit alongside canary probes and outbound alert retries.
