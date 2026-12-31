# Local store comparison

Use Node 22 with native TypeScript and SQLite. Run `node cli.ts config.json --json` or `node cli.ts config.json --text`. Differences and incomplete reads exit nonzero. Keep the configuration and all snapshots on the source machine. Use immutable copies or stop writers across databases, sequences and files throughout capture. The tool retains rows in memory for invariant and transformation checks.

```json
{
  "kind": "postgres",
  "before": { "database": "copy_a", "objects": "./blobs-a" },
  "after": { "database": "copy_b", "objects": "./blobs-b" },
  "policy": {
    "documents": { "table": "app.documents", "key": "object_key", "sha256": "digest" },
    "rooms": ["app.membership"],
    "ledger": {
      "table": "app.legs", "transfer": "transfer", "leg": "leg", "account": "account",
      "currency": "currency", "period": "period", "debit": "debit", "credit": "credit"
    }
  }
}
```

Use ordinary libpq environment settings with a role able to read every relation and sequence without row filtering. PostgreSQL uses one repeatable-read transaction per database. For SQLite choose `kind: "sqlite"`, file paths for the databases and unqualified table names. For an object-only comparison use `kind: "objects"` and just the two object directories. Database object keys are exact relative paths with slash separators and lowercase SHA-256 byte digests. Symlinks are refused.

Policies map the local schema to checks. Configure them for every applicable store. Ledger fields are exact decimal strings with explicit zeroes. The check groups by transfer and currency, then by account, currency and period. Room tables and existing tombstones (by default `deleted_at` and `status`) cannot be overridden by row transformations. Add local tombstone column names with `policy.tombstones`.

The optional `allow` array contains exact exceptions on keyed tables. Each entry supplies `table`, `keyPredicate` (all primary key fields), `changedFields` (the complete changed set) and `expectedTransform` (expected cells for those fields). Cells have `type` and `value`, a string or null. Types use PostgreSQL format_type or SQLite declared type plus a colon and storage class. Every row needs an explicit expectation for an appended column. Code callers can supply functions via the Transform interface. Key changes, row additions and removals are always reported.

Use `postgres()`, `sqlite()` and `objects()` to build snapshots in-process. Serializing a snapshot emits digest summaries. Its `compare()` method runs both structural and row comparisons and the configured invariants on both sides. Individual key hashes are for local troubleshooting and may still be linkable across reports.
