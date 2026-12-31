# Atlas rules

Each rule names the check that fails when it is broken. A correction that comes up twice becomes a row here, with a
check, in the same change (the `correction-to-check` skill). A rule with no check yet says "by eye", and is the next one
to turn into a check.

| Rule | Check |
|---|---|
| A block names no partner: no tenant's name, domain or package in any file or path | `node bin/tenant-guard.mjs` |
| `src/` imports nothing outside the block, and no package but `hono` and `@siso-blocks/host` | `test/boundaries.test.ts` |
| Only `read.ts`, `settings.ts` and `server.ts` touch the disk or the process; the rest is pure | `test/boundaries.test.ts` |
| Every feature in `FEATURE-MAP.md` has a driver journey, and every journey has a feature heading | `test/verify.test.ts` |
| Every user flow works end to end: the pages agree with the API, every state has its note, access is enforced | `node atlas/verify/atlas-agent.mjs check` (also run by `test/verify.test.ts`) |
| Types are strict | `npm run typecheck` (`tsconfig.json` `strict: true`) |
| The static build writes the same pages as the box, with no sign-in parts | `atlas-agent.mjs check static` and `test/build.test.ts` |
| Nothing is written: no file call in `src/` writes, makes, moves or removes | `test/boundaries.test.ts` |
| Every sentence on a page is a row's text, a line of `GOALS.md`, a count, or page chrome | by eye |
