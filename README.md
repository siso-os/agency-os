# Agency OS

Agency OS is a modular workspace and block kit for running a business on software you own: tables, docs, calendar, chat, sheets, orders, money, files, people, and an external uptime monitor. Everything ships as readable TypeScript and React source, bilingual in English and Vietnamese, with no lock-in.

![The home page of Agency OS for a made-up café: what needs doing first, today's sales, this month, overdue debts, and what waits for a yes](.github/assets/hero.webp)

**[Open the demo](https://agency-os-main.siso-show.pages.dev/workspace)**: a made-up business to click through. It runs in your browser, with nothing to install and no account.

## Start in three commands

Requires Node.js 22.13+.

```sh
npm ci --ignore-scripts
node bos/bin/new-os.mjs ../my-shop --name "Luna Coffee" --as roastery --examples
cd ../my-shop && npm install && npm run dev
```

To check types and run tests inside this repository:

```sh
npm run typecheck
npx vitest run watch/test/watch.test.ts bos/test/moments-light.test.ts
```

## What is in it

Fourteen blocks and packages, plus `packs/`:

| Folder | Role |
|---|---|
| `bos` | Full Agency OS workspace and UI kit: 13 colour looks, 16 ready-made business templates, 332 catalogued parts, and CLI tools (`new-os.mjs`, `parts.mjs`, `module.mjs`). |
| `ui` | Shared React primitives (shells, tables, forms, charts, tokens, EN/VI copy). |
| `host` | Contract between server blocks and a host (`ServerBlock`, `BlockHost`, Postgres migrations, testkit). |
| `shelf` | 40 open-source UI and chart libraries vendored with their licences and adapted to `--sys-*` tokens. |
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

1. Read `bos/docs/MAKE-A-PART.md` for the component contract (`BosCommon`, `--sys-*` colour tokens only, EN/VI copy, demo states).
2. Add your folder under `bos/src/<family>/` or `bos/workspace/src/<module>/` with a `unit.json` manifest declaring its public door.
3. Verify doors, types, and guards:

```sh
node bos/bin/module.mjs check
npm run typecheck
```

## Contributing and security

- See [CONTRIBUTING.md](CONTRIBUTING.md) for local checks and pull request guidelines.
- See [SECURITY.md](SECURITY.md) to report a security issue privately.

## Licence

[MIT](LICENSE). Use it, change it, sell what you make with it. Open-source parts by others keep their own licences: see [CREDITS.md](CREDITS.md).
