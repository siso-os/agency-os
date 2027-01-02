# @agency-os/sdk

What an extension of Agency OS is written against. An extension is one file that says what it brings; the core finds it, checks it and calls it. It never
imports the core, and the core never names it, so every business runs the same core and differs only in what stands beside it.

```ts
import { defineExtension } from '@agency-os/sdk'          // in packages/<name>/: '../sdk/index.ts'

export default defineExtension({
  contract: 1, id: 'harbour', version: '1.0.0', name: { en: 'Harbour', vi: 'Bến cảng' },
  when: { currency: 'EUR' },                               // left out: in every house
  env: ['TIDE_KEY'],                                       // the machine settings it may read
  routes: [{ method: 'GET', path: '/berths/:id', handle: (_request, { params, records }) => Response.json(records.one('row', params.id!) ?? null) }],
  pages: [{ id: 'map', label: { en: 'Map' }, icon: 'Layers', render: ({ house }) => `<h1>${house.name}</h1>` }],
  tools: [{ name: 'tide', about: 'Says how high the water is on a day.', input: { properties: { day: { type: 'integer' } }, required: ['day'] }, run: ({ day }) => ({ day: day! }) }],
  jobs: [{ id: 'count', everyMinutes: 60, run: () => 0 }],
  services: {},                                            // what fills a port of the core: 'country-pack'
})
```

| It declares | Where it is |
|---|---|
| `routes` | `/api/ext/<id><path>`, for staff or (`who: 'owner'`) owners. Never for guests |
| `pages` | In the menu of whoever may open them. Drawn on the server, shown in a frame where no script runs. A page that has to act is a block of `own/` |
| `tools` | `<id>_<name>` among the agents' tools. They read and change nothing, and are handed no records |
| `jobs` | With the jobs of the house. `batch` (`defineBatch`) is for long ones: it stops when its turn is over and goes on from where it stood, after a crash too |
| `services` | A port of the core. One extension to a port |

What does not fit is refused whole, with a reason: another contract (`CONTRACT`), a name that is taken (`DUPLICATE`, `CONFLICT`), anything badly written (`INVALID`).
What goes wrong while it runs is answered with 502 and written to the log; the workspace goes on. An owner switches one off like a page (`-<id>` among the places).

## Where it stands

- **Beside the core, built with it:** `packages/<name>/extension.ts`. Having the folder is all it takes. The [Vietnam pack](../vietnam/extension.ts) is the first.
- **Built apart, loaded at the start:** `OWN_BUNDLES=<folder>`, with one folder to an extension:

  ```
  harbour/extension.json   { "contract": 1, "id": "harbour", "version": "1.0.0", "entry": "extension.mjs", "sha256": "…" }
  harbour/extension.mjs    one file with everything in it, but for node: modules
  ```

  Its default export is the definition, or a function that is handed the SDK, and then it needs no import: `export default (sdk) => sdk.defineExtension({ … })`.
  One that does not fit is named in the log and left out, and the business opens without it. A new one is there after a restart.

A bundle is trusted code: it runs in the server's own process. The digest shows that a file is whole and is the one that was meant; it does not show who wrote
it. Put nothing in `OWN_BUNDLES` that you would not build in.

Tests: `npx vitest run --project blocks bos/workspace/src/server/extension` from `packages/siso-blocks`.
