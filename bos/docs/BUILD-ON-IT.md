# For builders and agents

What lies in this repository, how to take a part of it, how to add one, and how to check it. To try Agency OS or start your own, the [front page](../../README.md) is enough.

## What is in it

Everything ships as readable TypeScript and React source. Fourteen blocks and packages, plus `packs/`, and all commands below run from the top of this repository:

| Folder | Role |
|---|---|
| `bos` | Full Agency OS workspace and UI kit: colour looks, ready-made businesses, catalogued parts, and CLI tools (`new-os.mjs`, `parts.mjs`, `module.mjs`). |
| `ui` | Shared React primitives (shells, tables, forms, charts, tokens, EN/VI copy). |
| `host` | Contract between server blocks and a host (`ServerBlock`, `BlockHost`, Postgres migrations, testkit). |
| `shelf` | Open-source UI and chart libraries vendored with their licences and adapted to `--sys-*` tokens. |
| `docs` | Documents block wrapping the official AFFiNE image by digest with host sign-in. |
| `sso` | Role-based OIDC and Caddy sign-in bridge for sidecar apps. |
| `chat` | Team chat block backed by the official Buzz relay image and Valkey 8 (BSD-3-Clause). |
| `sheets` | Spreadsheet block built on Glide Data Grid, Univer formulas, and SheetJS CE. |
| `spend` | Subscription, invoice, and API usage ledger with CSV export. |
| `atlas` | Goals, daily work records, and usage pages (server or static build). |
| `paperclip` | Agent budgets and approval workflows behind SSO. |
| `people` | Directory and role-map view over the host's user store. |
| `ui-kit` | Framework-free stylesheet and script kit for server-rendered pages. |
| `watch` | Standalone Cloudflare Worker uptime monitor with 90-day bars, durable alert outbox, and `/beat/<WORD>` heartbeat (off until configured). |

Two things other pages speak of are not in this repository yet: the Library (`data-os`), which finds a file by the words inside it, and the pack for Vietnam (`pack-vn-sea`). An app made here works without them.

## Take one part

Search the kit and the open-source shelf, inspect a part's props and sample code, or copy a shelf component with its licence into your own app:

```sh
node bos/bin/parts.mjs find "late invoices"
node bos/bin/parts.mjs show work-queue
node bos/bin/parts.mjs shelf sankey
node bos/bin/parts.mjs take <library:id> src/taken
```

## Add a module or part

1. Read [MAKE-A-PART.md](MAKE-A-PART.md) for the component contract (`BosCommon`, `--sys-*` colour tokens only, EN/VI copy, demo states).
2. Add your folder under `bos/src/<family>/` or `bos/workspace/src/<module>/` with a `unit.json` manifest declaring its public door.
3. Verify doors, types, and guards:

```sh
node bos/bin/module.mjs check
npm run typecheck
```

## Add to it without changing it

What one country, one trade or one business has besides is an extension, written against [`@agency-os/sdk`](../workspace/packages/sdk/README.md): routes, pages, agent tools, jobs and what fills a port of the core, declared in one file. A folder `packages/<name>/extension.ts` is found by itself. A bundle built apart is loaded from `OWN_BUNDLES` when the server starts, so its business runs the same core as everybody else. The core may not import a pack: `node bin/pack-boundary-ratchet.mjs --check`.

When the core needs something of a module, it asks a port (`workspace/src/server/ports.ts`) and the module fills it in its own `extension.ts`: see `hiring`, `news` and `briefingnews`. That keeps the core from importing the module, and `bin/pack-boundary-ratchet.mjs` lets the count only go down.

## Check this repository

```sh
npm run typecheck
npx vitest run watch/test/watch.test.ts bos/test/moments-light.test.ts
```
