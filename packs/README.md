# Industry packs

The SISO Agency OS base is the same for every business: one sign-in, people, chat, docs, sheets, spend, the Atlas.
A **pack** is what one industry adds on top: the records that industry keeps, the steps they move through, the roles
of the people who work there, the pages they open and the agents that help them. A pack is data (`pack.json`), the
host loads it with one call, and it ships in the release like a block.

The contract is `host/src/pack.ts` (exported from `@siso-blocks/host`), tested in `host/test/pack.test.ts`. Every pack
in this folder is loaded by `packs/test/packs.test.ts`, and again by `packages/siso-blocks/bin/release.mjs` before a release is cut.

## What a pack declares

`packs/<id>/pack.json` (the folder is the pack's id):

| Key | What it is | Rules the host checks |
|---|---|---|
| `contract` | the pack contract it was written for: 1 or 2, see "The two contracts" | a whole number; above `PACK_CONTRACT` (2) is refused: "needs a newer host" |
| `id`, `version` | the pack's name in addresses and roles, and its own `x.y.z` | 2 to 32 of `a-z 0-9 -`; never a block's id on the host |
| `name`, `industry`, `about`, `icon`, `currency` | how people see it; `icon` is a kit sprite name; `currency` an ISO code for money fields | `name` and `industry` required |
| `capabilities` | the pack's own capabilities, `<id>.<verb>` with what each lets a person do | prefixed with the pack's id; never a base one; `<id>.read` is required |
| `roles` | roles the pack adds: `{ name, about, grants }` | upper case, prefixed `<ID>_` (`DISPENSARY_MANAGER`); never a base role; every grant covers something; no `*` or `*.<verb>` |
| `objects` | the kinds of record kept: `{ name, plural, title, subtitle?, fields, stages? }` | each field `{ label, type }`, type one of text, number, currency, percent, date, boolean; `title` names a field |
| `objects.*.stages` | the steps a record moves through, in order: `{ id, name, tone? }` | ids unique; tone one of the kit's (ok, warn, bad, idle, live, info) |
| `pages` | `{ id, name, title, about?, icon?, view, object?, columns?, glance?, capability? }` | view `board` (an object by stage), `list` (rows) or `team` (who may do what); the object exists; columns are its fields; the capability exists |
| `agents` | `{ id, name, about, role, capabilities, on }` | `on` is `"ask"`, `"stage:<object>.<stage>"` or, in contract 2, `"event:<object>.<created, updated or deleted>"`, never a clock; the role holds every capability it uses |
| `demo.json` | `{ "demo": true, records: { <object>: [...] } }` beside it | `demo: true` is required; each record fits its object: its id, a known stage, fields of the right type |

### The two contracts

Write a new pack for contract 2. It is the format Bedrock's industry packs share (`packages/packs` in siso-ecosystem: café, clinic, law
firm, shop, starter), so one pack runs in both. The host still reads contract 1.

| | Contract 1 | Contract 2 |
|---|---|---|
| A `currency` value | whole units: `450` is 450 THB | whole minor units: `720` is £7.20. The pack must name its `currency` |
| Names of objects, fields and stages | camelCase, or `-` | also `_`, such as `total_minor` |
| What starts an agent | `ask`, `stage:` | also `event:<object>.<created, updated or deleted>` |

A pack with a `kind` that says contract 1 is a Bedrock pack from before contract 2. The host refuses it, because it would show £7.20
as £720.

The first page answers at `/b/<id>`, the others at `/b/<id>/<page>`. A page needs `<id>.read` unless it names another
capability.

**Roles map onto `host/access.json`.** A pack adds capabilities and roles to the host's one role map
(`packAccess(packs)` into `accessPolicy()`); it never changes a base role. A base role reaches a pack only through its
own grants: the Owner (`CEO`, `*`) holds everything a pack declares, a role with `*.read` (Sales, Support, Agent ...)
reads it, and a pack verb like `dispensary.void` is held by no base role but the Owner. A pack role may also hold base
capabilities by name (`chat.read`, `docs.write`).

**Agents** are declared, not run: the team page lists each with what starts it and the role it acts as. A host that
runs them starts each only from its trigger. Nothing in a pack runs on a timer.

## How the host loads it

```ts
import { loadPacks, packAccess, accessPolicy, mountPack } from "@siso-blocks/host";

const packs = loadPacks(join(release, "packs"), { blocks: blockIds, partnerLayer: "partner-layer" }); // throws PackError
const access = accessPolicy(packAccess(packs));               // base's map + the packs' roles and capabilities
for (const pack of packs) mountPack(app, { pack, host, frame }); // pages in the host's shell + GET /api/b/<id>/pack, /records/<object>
```

- `checkPack(raw)` and `readPack(dir)` refuse a bad pack with a `PackError` that names every problem at once
  (`pack shop refused: contract 2 needs a newer host ...; page "items" shows object "widget", which the pack does not declare`).
  Nothing is half-loaded.
- `mountPack` serves each page on the person's session: no session is a 302 to sign-in with `next`, a role without the
  page's capability gets 403, an unknown page 404. `frame` is the host's own shell around the page's `<main>` (SISO's box
  passes its kit side shell, so a pack page carries the same nav as every other page). `records(object)` gives the
  host's own records; without it the pack's demo records are shown, marked "Demo records". A partner's real records
  never go into the pack.
- SISO's box (`ops/siso-blocks-box/server.mjs`) loads every pack the release ships, logs and leaves out one it refuses
  (`box.pack_refused`), lists each as a surface on the home page and in the nav, and its proof's spine opens every
  pack page as Agent Zero.

## How a partner changes it

A partner never edits the pack. It writes an overlay in its own layer: `partner-layer/<pack id>/pack/pack.json`.

```json
{
  "extends": "dispensary@^0.1.0",
  "name": "Our shop",
  "objects": { "lot": { "fields": { "shelf": { "label": "Shelf", "type": "text" } } } },
  "roles": { "DISPENSARY_BUDTENDER": { "grants": ["dispensary.void"] } },
  "pages": [{ "id": "sales", "hide": true }],
  "agents": [{ "id": "ask-the-shop", "off": true }]
}
```

It merges by key and id: rename the pack, objects, fields, stages, pages and roles; add fields, stages, capabilities
(`<id>.<verb>`), roles, pages and agents; add grants to a role; hide a page; stop an agent; give its own demo records.
It cannot change the pack's `id`, `version` or `contract`. `extends` must name the pack and a caret range the shipped
version satisfies (`^0.1.0` takes 0.1.x; `^1.2.0` takes 1.x from 1.2.0), so an upgrade that moves the pack past the
range stops with "the overlay must be brought up to this version" instead of merging blind. The merged pack is checked
again as a whole: an overlay that breaks it is refused, naming the overlay's path.

## How it is versioned

- A pack's `version` changes like a block's: a patch for words and demo records, a minor for anything added, a major
  for anything taken away or renamed in a way an overlay could depend on.
- The release ships `packs/` with the host, lists each pack in `RELEASE.json` (`packs: [{ id, version, contract, name,
  industry }]`) and names them in the release notes. A pack the host refuses stops the release.
- `PACK_CONTRACT` changes only when a pack written for the new contract would mean something different to an older
  host. The contract otherwise only grows: a new optional key is not a new contract.
- A partner takes packs by pinning `packs` in `siso-blocks.json` beside `host` (vendor.mjs copies `blocks/packs/`), and
  upgrades them with the rest of the release.

## The packs

| Pack | Industry | Taken from |
|---|---|---|
| [`dispensary`](dispensary/README.md) 0.1.0 | cannabis dispensaries | the original dispensary till |

## A pack inside the Agency OS

`packs/<id>/extension.ts` puts a pack into the Agency OS through [`@agency-os/sdk`](../bos/workspace/packages/sdk/README.md). It takes
the SDK as an argument and imports only its types, so nothing of the core travels with it. `node packs/build.mjs
packs/<id>/extension.ts <folder>` builds it with its digest; `OWN_BUNDLES=<folder>` loads it at the start. `dispensary` is the first.
