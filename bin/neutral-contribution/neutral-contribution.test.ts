import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { runContribution } from './runner.ts'
import { licenses, schema, type NeutralContribution, type Reason } from './schema.ts'

const bundle: NeutralContribution = {
  schema, contributionId: 'bounded-count', targetDomain: 'agency-os',
  clearance: { license: 'MIT', authorType: 'human', cleanRoomEvidenceRef: 'evidence/count.md' },
  provenance: { sourceKind: 'clean-room', touchedPaths: ['shared/count.ts'], forbiddenPatternsChecked: true },
  behaviorContract: {
    summary: 'A count stays in range and keeps its unit.',
    syntheticFixtures: [{ id: 'acorn', origin: 'generated', synthetic: true, data: { count: 4, unit: 'boxes' } }],
    invariants: [
      { fixtureId: 'acorn', field: 'count', op: 'atLeast', expected: 0 },
      { fixtureId: 'acorn', field: 'count', op: 'atMost', expected: 5 },
      { fixtureId: 'acorn', field: 'unit', op: 'equals', expected: 'boxes' },
    ],
  },
  adoptionMap: { replacesLocalPatch: false, explicitTargets: ['demo-erp'], localPatchStatus: 'none', autoRetireAllowed: false },
}
const { provenance, clearance, adoptionMap, behaviorContract } = bundle
const fixture = behaviorContract.syntheticFixtures[0]!
const accept = { verdict: 'ACCEPT', reasons: [], invariantsPassed: 3, invariantsFailed: 0 }
const reject = (reason: Reason) => ({ verdict: 'REJECT', reasons: [reason], invariantsPassed: 0, invariantsFailed: 0 })
const withFixture = (changes: object) => ({
  ...bundle, behaviorContract: { ...behaviorContract, syntheticFixtures: [{ ...fixture, ...changes }] },
})
const withPath = (path: string) => ({ ...bundle, provenance: { ...provenance, touchedPaths: [path] } })

test('neutral MIT bundle gives the same complete receipt on every run', () => {
  const before = JSON.stringify(bundle)
  assert.deepEqual(runContribution(bundle), accept)
  assert.deepEqual(runContribution(JSON.parse(before)), accept)
  assert.equal(JSON.stringify(bundle), before)
})

test('only listed permissive licenses clear the gate', () => {
  for (const license of licenses) assert.deepEqual(runContribution({ ...bundle, clearance: { ...clearance, license } }), accept)
  for (const license of ['', 'unknown', 'MIT OR proprietary', 'GPL-3.0']) {
    assert.deepEqual(runContribution({ ...bundle, clearance: { ...clearance, license } }), reject('REJECT_MISSING_CLEARANCE'))
  }
})

test('raw vendor diffs, unified hunks, patch paths and dumps are never bundles', () => {
  for (const input of ['diff --git a/count b/count', '--- a/one\n+++ b/one', '@@ -1,2 +1,3 @@',
    withPath('raw/count.patch'), withPath('vendor/count.ts'), { ...bundle, vendorDump: ['unreviewed'] },
    { ...bundle, provenance: { ...provenance, sourceKind: 'vendor-dump' } },
    { ...bundle, provenance: { ...provenance, sourceKind: 'vendor' } },
    { ...bundle, behaviorContract: { ...behaviorContract, summary: 'count\n@@ -2 +4 @@' } }]) {
    assert.deepEqual(runContribution(input), reject('REJECT_RAW_VENDOR_DIFF'))
  }
})

test('reject client packs, private overlays, home directories and ambiguous relative paths', () => {
  for (const path of ['workspace/own/acorn/server.ts', 'packs/northstar/data', 'private/extra', 'private-overlays/acorn',
    'overlays/acorn', '_archive/demo', 'personal/example', 'packs\\acorn\\docs', ['', 'Users', 'demo', 'file'].join('/'),
    ['', 'home', 'demo', 'file'].join('/'), 'shared/../local', '/absolute', 'hidden%2fown%2ffile', 'shared//file']) {
    assert.deepEqual(runContribution(withPath(path)), reject('REJECT_PRIVATE_OR_CLIENT_PATH'), path)
  }
})

test('check metadata, evidence, target names and fixture values for tenant-specific strings', () => {
  for (const input of [
    { ...bundle, contributionId: 'tenant-northstar' },
    { ...bundle, clearance: { ...clearance, cleanRoomEvidenceRef: 'private/acorn' } },
    { ...bundle, adoptionMap: { ...adoptionMap, explicitTargets: ['packs/acorn'] } },
    { ...bundle, behaviorContract: { ...behaviorContract, summary: 'tenantId=acorn' } },
    withFixture({ data: { note: 'local/own/acorn' } }),
  ]) assert.deepEqual(runContribution(input), reject('REJECT_PRIVATE_OR_CLIENT_PATH'))
})

test('synthetic attestation and a known generator origin are both required', () => {
  for (const changes of [{ synthetic: false }, { synthetic: undefined }, { synthetic: 'true' },
    { origin: 'production' }, { origin: 'tenant' }, { origin: undefined }, { synthetic: true, copied: true },
    { data: { ...fixture.data, synthetic: false } }, { data: { ...fixture.data, source: 'production' } }]) {
    assert.deepEqual(runContribution(withFixture(changes)), reject('REJECT_TENANT_FIXTURE'))
  }
})

test('synthetic labels cannot excuse planted personal or financial identifiers', () => {
  for (const data of [{ contact: 'demo@example.test' }, { text: '+1 (202) 555-0138' }, { taxId: 'T-42' },
    { bankAccount: '0000-0000-0000' }, { note: 'VAT ID 0042' }, { ref: 123456789 }, { deeper: { note: 'a@example.test' } }]) {
    assert.deepEqual(runContribution(withFixture({ data })), reject('REJECT_TENANT_FIXTURE'))
  }
})

test('missing clearance, provenance, checks or evidence fail closed', () => {
  for (const change of [{ clearance: undefined }, { clearance: { ...clearance, cleanRoomEvidenceRef: ' ' } },
    { provenance: null }, { provenance: { ...provenance, sourceKind: 'unknown' } },
    { provenance: { ...provenance, touchedPaths: [] } }, { provenance: { ...provenance, forbiddenPatternsChecked: false } }]) {
    assert.deepEqual(runContribution({ ...bundle, ...change }), reject('REJECT_MISSING_CLEARANCE'))
  }
})

test('missing or unexecutable behavior, unknown schema and implicit targets cannot pass', () => {
  for (const change of [{ schema: 'other' }, { behaviorContract: null }, { behaviorContract: { ...behaviorContract, summary: '' } },
    { behaviorContract: { ...behaviorContract, invariants: [] } }, { behaviorContract: { ...behaviorContract, syntheticFixtures: [] } },
    { behaviorContract: { ...behaviorContract, invariants: [{ ...behaviorContract.invariants[0], op: 'eval' }] } },
    { behaviorContract: { ...behaviorContract, invariants: [{ ...behaviorContract.invariants[0], fixtureId: 'unknown' }] } },
    { adoptionMap: { ...adoptionMap, explicitTargets: [] } }, { adoptionMap: { ...adoptionMap, autoRetireAllowed: true } }]) {
    assert.deepEqual(runContribution({ ...bundle, ...change }), reject('REJECT_MISSING_CONTRACT'))
  }
})

test('a changed patch requires an explicit manual adoption plan and false auto-retirement', () => {
  const modified = { ...adoptionMap, localPatchStatus: 'modified', replacesLocalPatch: true, operatorPlan: 'Review and reconcile the count locally.' }
  assert.deepEqual(runContribution({ ...bundle, adoptionMap: modified }), accept)
  for (const change of [{ autoRetireAllowed: true }, { autoRetireAllowed: undefined }, { operatorPlan: '' }, { operatorPlan: undefined },
    { explicitTargets: [] }, { replacesLocalPatch: false }]) {
    assert.deepEqual(runContribution({ ...bundle, adoptionMap: { ...modified, ...change } }), reject('REJECT_AUTO_RETIRE_MODIFIED_PATCH'))
  }
})

test('run all invariants and fail on a bad bound, a missing field or a type mismatch', () => {
  for (const [data, failed] of [[{ count: 6, unit: 'boxes' }, 1], [{ count: 4 }, 1], [{ count: '4', unit: 'kg' }, 3]] as const) {
    assert.deepEqual(runContribution(withFixture({ data })), {
      verdict: 'REJECT', reasons: ['REJECT_INVARIANT_FAILED'], invariantsPassed: 3 - failed, invariantsFailed: failed,
    })
  }
})

test('stdin CLI returns only the JSON receipt and a deterministic exit code, even for malformed input', () => {
  const cli = fileURLToPath(new URL('./cli.ts', import.meta.url))
  for (const [input, expected] of [[JSON.stringify(bundle), accept], ['diff --git a/x b/x', reject('REJECT_RAW_VENDOR_DIFF')],
    ['{', reject('REJECT_MISSING_CONTRACT')], [JSON.stringify(withPath('own/acorn')), reject('REJECT_PRIVATE_OR_CLIENT_PATH')]] as const) {
    const result = spawnSync(process.execPath, [cli], { input, encoding: 'utf8' })
    assert.equal(result.status, expected.verdict === 'ACCEPT' ? 0 : 1)
    assert.equal(result.stdout, JSON.stringify(expected) + '\n')
  }
})
