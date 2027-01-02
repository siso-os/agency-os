# What is underneath: Bedrock

The app runs on Bedrock. A pack that has something to do in a running business plugs itself in, and nobody edits the app
for it: it arrives with the next Bedrock, works in every business, and stands on **Settings, What this runs on** with what
it does and what it has done there.

## How it gets in

1. The pack has `packages/<pack>/app.ts` in Bedrock, whose default export is a `Plug` or a list of them. One that has
   nothing to do in an app says why in `no-app.txt`. A pack with neither does not land.
2. Bedrock builds all of them into one file, `foundation.js`, with its types and its sum, inside its own release.
3. Here, `node bin/platform.mjs follow bedrock` takes the newest release: it checks the sum, lays the file in
   `bos/workspace/packages/` and moves the pin in `platform.json`.
4. A release of the kit carries it to every client, and `npm test` in the client's own app proves it on the exact file that runs there.

## The six sockets

They are all a pack ever sees of the app, so neither can break the other.

| Socket | When the app calls it | What may happen |
|---|---|---|
| `action` | Before and after a change is written, in the same transaction | A guard refuses the change; the rest count |
| `outside` | On every text that comes from outside, before an agent reads it | It comes back made safe |
| `answer` | On what an agent is about to say or send | A guard refuses it |
| `trouble` | A visitor reports a fault, or the server fails | It is noted, never with who or what |
| `job` | A job in the background ends | Its outcome is noted |
| `version` | The app starts, has worked, or goes back | It is noted |

A plug says what it does in both languages (`does`), what it has done (`evidence`), may bring tables of its own (`tables`,
for SQLite and Postgres), and proves itself with `check`. `guard: true` means the app must not go on without it.

## Which of the two a thing belongs in

Every business needs it and it is no page: Bedrock. People see it or work in it: here. The app's side of the sockets is
`bos/workspace/src/server/foundation.ts`; it changes when a new socket is needed, not for a new pack.

## Checked with, and not plugged in

A pack with a `no-app.txt` reads a repo and has no socket. What of Bedrock v3.47.0 stands where:

| Pack | Here | What is missing |
|---|---|---|
| `security-os` | The `security-os` check of `node bin/platform.mjs gates`, over this whole package, against `platform-baseline.json`, which may only shrink. The `Agency OS rules` job in `.github/workflows/checks.yml` runs `node bin/platform.mjs gates --only security-os,secret-scan --offline` as a blocking gate on every pull request touching Agency OS, and `follow bedrock` runs it on the new version too. | It reads Hono, Express and Next routes; the app's own server matches its doors by hand, so its guards are held by the app's tests and not by this. Its `assertSafeEgressUrl` is not used: `server/reach.ts` asks the same of the address that the name leads to, at the moment it connects. |
| `comms-gate`, a person's yes and quiet hours | **Not wired.** `server/send.ts` has quiet hours for each person and a switch for each way out. | It wants a person's name and token on every message to a client. The app's owner says yes once, to a kind of message, so every order confirmation would be refused. It needs a standing yes that names who gave it, what it covers and until when. |
| `comms-gate`, receipts | **Not wired.** `out` keeps what the service calls a message and never sends one blind again. | It wants the time of delivery. The app keeps that a service took a message, not when it arrived. It also knows no `telegram`, which is one of the app's ways. |
| `comms-gate`, mail records | **Not wired.** `server/carry.ts` already sends both one-click headers. | It wants the SPF, DKIM and DMARC records of the sender's domain. The app does not read them; whoever puts a house online would have to hand them in. |
| `comms-gate`, support and meetings | **Not wired.** | It wants tickets with a priority and a count of how often each was opened again, and for a recording the yes of everybody on it with its time. The app keeps neither in that shape. |

Take a line out when a caller and a test with a planted fault are in, and not before.

CI and the app stand on one Bedrock: the `platform-pin-sync` test holds the pins against the Bedrock that CI checks with, on every pull request.
