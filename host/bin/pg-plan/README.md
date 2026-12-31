# PostgreSQL migration plans

Use Node 22 with native TypeScript and PostgreSQL 16 tools on PATH. Use the usual libpq environment for the migration owner and a private JSON configuration outside the tree. Run against a quiesced upgrade copy. The old reader must already exist.

```sh
node cli.ts plan config.json
node cli.ts apply --dry-run config.json
node cli.ts apply config.json
node cli.ts verify-ledger config.json
```

A sample block configuration follows. Supply the actual source plan digest from the release, a stable run identifier and an unused synthetic probe key. Probe rows must include explicit values for defaulted columns.

```json
{
  "database": "upgrade_copy",
  "run": "rehearsal-1",
  "release": "r2",
  "sourcePlanDigest": "<64 lowercase hex digits>",
  "runner": { "kind": "block", "schema": "notes", "directory": "./migrations" },
  "runtimeRole": "notes_runtime",
  "reader": { "table": "entries", "row": { "id": "-1", "body": "probe" } }
}
```

* Block versions use full four-digit SQL filenames. For a numbered ERP ledger use `kind: "erp"`, optionally `table` (default `schema_migrations`) and `version: "prefix"` for numeric text versions. Both require `version` and `applied_at`. Use a single application authority per schema and the host's block lock. ERP writers must share the lock key `erp:<schema>`.
* The trusted input boundary is the release manifest. Supply `attestations` only from an independently authenticated historical release. Each entry has `filename`, `version`, `raw`, `trimmed`, `release`, `sourcePlanDigest` and `postcondition` as in a prior plan. Never infer that evidence from the files being upgraded. The database owner is trusted to maintain the ledger and guard. The runtime role needs schema usage and read, insert and update privileges on probe tables. It must have no DDL or ledger writes.
* For the shared OIDC migration, add a `pkce` probe with the same shape as `reader` plus `challenge` and `method` column names. Its row must hold a valid S256 pair. For currency upgrades add `currency` with `table` and `column` naming the source field. Mixed codes, nulls and malformed codes stop the run.
* Pending SQL is intentionally limited to simple table creation, nullable column additions and ordinary indexes on unquoted identifiers. Unsupported syntax, procedural steps and backfills hold for separate review. Historical SQL is hashed verbatim and trimmed but is never replayed. Use isolated probe tables without user triggers or side effects in expressions.
* Planning rehearses the series and rolls it back. Applying repeats the probes in each file transaction before committing both ledgers. Retry the same configuration after interruption. Verification checks the applied prefix and available provenance without running pending steps. All holds exit nonzero.
