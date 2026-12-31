# Upgrade contracts v1

Run with Node 22.18+ from `packages/siso-blocks`. All commands are read-only with respect to the installed tree. They print JSON to stdout and exit nonzero on a failed check. Treat the returned plan as private inventory. The CLIs never print file contents, key bytes or raw helper diagnostics.

## Source planning

Supply three **rendered** trees with the same root layout and a rules file. Use a stable, quiescent copy for each input. Rules contain relative paths, for example `{"owned":["own","local/templates"],"homed":["src/previous.ts"]}`. Owned directories include their descendants. The planner always protects `own/`.

```sh
node host/bin/source-plan/cli.ts --dry-run --run trial-01 \
  --base "$BASE" --installed "$INSTALLED" --target "$TARGET" \
  --rules "$RULES" --key "$SIGNING_KEY" > "$RESULT"
```

Keep the result, keys and temporary directory outside the input trees. The result contains `plan`, its canonical SHA-256 `digest` and an Ed25519 `receipt`. Omitting the key is allowed in dry-run mode. A held plan always has a null receipt, no allowed changes and a nonzero exit. No command applies a plan.

By default the planner runs the repository's `vendor.mjs upgrade --look --json` on scratch copies, with local archives, one temporary block and synthetic tags. This requires Git and tar. It disables npm, remote release lookup and target-tool handoff. Use `--vendor-report FILE` for an existing trusted JSON report from the same inputs, including release-specific notes. The caller must establish the report's provenance. The planner still scans every tree, including ignored and untracked files. It holds symlinks and ambiguous names. It omits Git metadata.

The root hash covers a map from path to raw SHA-256 and permission bits. It excludes empty directories, timestamps, ownership and extended attributes. Every allowed replacement or removal has the same preimage in the pinned base. Keep that base available. To reverse, check the planned root and each inverse precondition, recover bytes from the base by path and digest, restore modes, remove new files and verify the restored root. Preserved files are never rewritten. The proof contains hashes, not backup data.

## Validation and signatures

```sh
node bin/upgrade-contracts/cli.ts validate "$DOCUMENT" --dry-run
node bin/upgrade-contracts/cli.ts validate "$BUNDLE"
node bin/upgrade-contracts/cli.ts sign "$DOCUMENT" "$SIGNING_KEY" "$RUN" "$ARTIFACT" > "$RECEIPT"
node bin/upgrade-contracts/cli.ts verify-signature "$DOCUMENT" "$PUBLIC_KEY" "$RUN" "$ARTIFACT" "$RECEIPT"
node bin/upgrade-contracts/cli.ts verify-chain "$JOURNAL" "$EXPECTED_HEAD"
```

Pass the individual contract as `DOCUMENT`. For planner results, use the `plan` and `receipt` members separately. Supply the expected run, target tree digest and trusted Ed25519 public key independently. Keys use PEM. All digests are lowercase hexadecimal SHA-256. Expiry is UTC Unix milliseconds. The signed bytes include a receipt domain, schema, run, document digest, target and expiry.

Before any hook, verify each signature and validate the whole bundle. The bundle is a JSON array ordered as SourcePlan, StorePlan, RecoverySet, Admission and Switch. The fixture in [fixtures/bundle.ts](fixtures/bundle.ts) builds a linked example. Each stage names the preceding document's digest through `sourcePlanDigest`, `restoredProof.storePlanDigest`, `observerProof.recoverySetDigest` and `lastDurableTransition.admissionDigest`. The switch also pins the recovery set, post-upgrade schema and desired release. These are projections of the machine records. Use the machine system identifier as `pgSystem`, WAL LSN as `walThrough`, and writer epoch as the switch `epoch`.

## Decision journal

`appendDecision(file, epoch, document)` stores one decision digest per increasing epoch and run-specific log. It fsyncs a pending head, appends and syncs one canonical JSON line, then publishes and syncs the head. An interrupted publication leaves a pending marker or mismatched head. Both readers and writers fail closed. Retain all files for inspection and compare with an independently retained checkpoint before recovery. Pin the returned `entryDigest` separately to detect rollback of the log and head together.

Run the focused typecheck with `tsc -p bin/upgrade-contracts/tsconfig.json` and the tests with `TZ=UTC node --test bin/upgrade-contracts/*.test.ts host/bin/source-plan/*.test.ts`.
