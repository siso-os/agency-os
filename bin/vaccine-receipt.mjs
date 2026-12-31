#!/usr/bin/env node
// Local only. node bin/vaccine-receipt.mjs issue SPEC VERSION TARGET > receipt.json
//             node bin/vaccine-receipt.mjs verify SPEC VERSION TARGET RECEIPT
//             node bin/vaccine-receipt.mjs local SPEC VERSION LOCAL_TARGET|- RECEIPT
// The first registered assertion checks signed reconciliation deltas on compiled rule artifacts.
// Fixture bytes are canonical JSON. The spec and candidate files are hashed exactly as read.
import { createHash, sign, verify } from 'node:crypto'
import { readFileSync, realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { canonicalJSON, exact, verifyCompiledRule } from '../bos/bin/compile-rule.mjs'
import { draftNote } from '../bos/workspace/src/rules/kinds.ts'

/** @typedef {{specBytes: Uint8Array, targetVersion: string, targetBytes: Uint8Array}} Request */
/** @typedef {ReturnType<typeof evaluate> & {signature?: string}} Receipt */
/** @typedef {import('node:crypto').KeyObject} Key */
/** @param {Uint8Array} bytes */
const digest = bytes => createHash('sha256').update(bytes).digest('hex')
/** @param {unknown} value */
const encode = value => Buffer.from(canonicalJSON(value))
const assertionId = 'cash-minus-invoice'
/** @param {string} code @returns {never} */
function reject(code) { throw Object.assign(new Error(code), { code }) }

/** @param {Uint8Array} bytes @param {string} code */
function readJSON(bytes, code) {
  try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) }
  catch { reject(code) }
}

// One canonical spelling per target version. Only stable, half-open ranges are supported.
/** @param {unknown} text */
function version(text) {
  if (typeof text !== 'string' || !/^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})$/.test(text)) reject('REJECT_VERSION')
  return text.split('.').map(n => n.padStart(9, '0')).join('')
}

/** @param {unknown} range */
function bounds(range) {
  const match = typeof range === 'string' && /^>=(\S+) <(\S+)$/.exec(range)
  if (!match) reject('REJECT_VERSION')
  const from = version(match[1]), until = version(match[2])
  if (from >= until) reject('REJECT_VERSION')
  return { from, until }
}

/** @param {unknown} value */
function fixture(value) {
  const skipped = value && typeof value === 'object' && 'skipped' in value ? value.skipped : undefined
  if (skipped !== undefined && skipped !== 0) reject('REJECT_SKIPPED_ASSERTION')
  if (!exact(value, ['cashMinor', 'invoiceMinor', 'mutation', ...(skipped === 0 ? ['skipped'] : [])])) reject('REJECT_NOT_SYNTHETIC')
  const { cashMinor, invoiceMinor, mutation } = value
  if (typeof cashMinor !== 'number' || !Number.isSafeInteger(cashMinor) || cashMinor < 0
    || typeof invoiceMinor !== 'number' || !Number.isSafeInteger(invoiceMinor) || invoiceMinor < 0
    || (mutation !== 'reverse-operands' && mutation !== 'none')) reject('REJECT_NOT_SYNTHETIC')
  return { cashMinor, invoiceMinor, mutation, ...(skipped === 0 ? { skipped } : {}) }
}

/** No free text, arbitrary executable fixtures, or caller-provided pass/fail results.
 * @param {Uint8Array} specBytes */
export function registerVaccine(specBytes) {
  const spec = readJSON(specBytes, 'REJECT_SPEC')
  if (!exact(spec, ['schema', 'vaccineId', 'versionRange', 'brokenFixture', 'fixedFixture', 'expectedAssertionId', 'synthetic'])
    || spec.synthetic !== true || spec.schema !== 'agency-os.vaccine-spec/1'
    || spec.vaccineId !== 'cash-invoice-delta') reject('REJECT_NOT_SYNTHETIC')
  if (spec.expectedAssertionId !== assertionId) reject('REJECT_ASSERTION_ID')
  return {
    vaccineId: spec.vaccineId, ...bounds(spec.versionRange),
    brokenFixture: fixture(spec.brokenFixture), fixedFixture: fixture(spec.fixedFixture),
  }
}

// Mutate a private copy of the candidate operation. A parse error, a missing assertion
// or an exception in the interpreter can never stand in for a killed defect.
/** @param {import('../bos/workspace/src/rules/kinds.ts').RulePlan} target @param {ReturnType<typeof fixture>} sample */
function exercise(target, sample) {
  const candidate = structuredClone(target)
  const op = candidate.ops[0]
  if (op.do !== 'subtract') reject('REJECT_TARGET')
  if (sample.mutation === 'reverse-operands') Object.assign(op, { left: op.right, right: op.left })
  const { cashMinor, invoiceMinor } = sample
  const result = draftNote(candidate, { cashMinor, invoiceMinor })
  if (!result) reject('REJECT_SKIPPED_ASSERTION')
  const expected = cashMinor - invoiceMinor
  return result.note === `Cash − invoice = ${expected} minor units`
    && result.branch === (expected < 0 ? 'short' : expected > 0 ? 'over' : 'matched')
}

/** @param {Request} request */
function evaluate({ specBytes, targetVersion, targetBytes }) {
  const spec = registerVaccine(specBytes)
  if (typeof targetVersion !== 'string' || !targetVersion.startsWith('v')) reject('REJECT_VERSION')
  const value = version(targetVersion.slice(1))
  if (value < spec.from || value >= spec.until) reject('REJECT_VERSION')

  const target = readJSON(targetBytes, 'REJECT_TARGET')
  try { verifyCompiledRule(target) } catch { reject('REJECT_TARGET') }
  if (target.ruleId !== spec.vaccineId) reject('REJECT_TARGET')
  const { brokenFixture, fixedFixture } = spec
  if (exercise(target, brokenFixture)) reject('REJECT_BROKEN_FIXTURE_PASSED')
  if (!exercise(target, fixedFixture) || fixedFixture.mutation !== 'none') reject('REJECT_FIXED_FAILED')
  if (brokenFixture.cashMinor !== fixedFixture.cashMinor || brokenFixture.invoiceMinor !== fixedFixture.invoiceMinor)
    reject('REJECT_FIXTURE_INPUT_MISMATCH')

  const body = {
    schema: 'agency-os.vaccine-receipt/1', vaccineId: spec.vaccineId, targetVersion,
    specSha256: digest(specBytes), brokenFixtureSha256: digest(encode(brokenFixture)),
    fixedFixtureSha256: digest(encode(fixedFixture)), targetArtifactSha256: digest(targetBytes),
    assertionId, broken: 'failed', fixed: 'passed', skipped: 0,
  }
  return { ...body, sealSha256: digest(encode(body)) }
}

/** Optional keys are local Ed25519 KeyObjects. The verifier supplies its own trusted public key.
 * @param {Request} request @param {Key} [privateKey] @returns {Receipt} */
export function issueVaccineReceipt(request, privateKey) {
  const receipt = evaluate(request)
  if (!privateKey) return receipt
  if (privateKey.type !== 'private' || privateKey.asymmetricKeyType !== 'ed25519') reject('REJECT_SIGNING_KEY')
  return { ...receipt, signature: sign(null, encode(receipt), privateKey).toString('base64') }
}

/** Always rerun on the local bytes. A checksum or a central signature alone confers no credit.
 * @param {Receipt} receipt @param {Request} request @param {Key} [publicKey] */
export function verifyVaccineReceipt(receipt, request, publicKey) {
  if (receipt?.targetArtifactSha256 !== digest(request.targetBytes)) reject('REJECT_ARTIFACT_BYTES_MISMATCH')
  if (receipt.targetVersion !== request.targetVersion) reject('REJECT_VERSION')
  const expected = evaluate(request)
  const { signature, ...sealed } = receipt
  if (canonicalJSON(sealed) !== canonicalJSON(expected)) reject('REJECT_RECEIPT_MISMATCH')
  if (publicKey || signature !== undefined) {
    if (publicKey?.type !== 'public' || publicKey.asymmetricKeyType !== 'ed25519' || typeof signature !== 'string') reject('REJECT_SIGNATURE')
    const bytes = Buffer.from(signature, 'base64')
    if (bytes.toString('base64') !== signature || !verify(null, encode(expected), publicKey, bytes)) reject('REJECT_SIGNATURE')
  }
  return { status: 'verified' }
}

/** @param {Receipt | undefined} receipt
 * @param {{specBytes: Uint8Array, targetVersion: string, localArtifactBytes?: Uint8Array}} installation
 * @param {Key} [publicKey] */
export function installationStatus(receipt, { specBytes, targetVersion, localArtifactBytes }, publicKey) {
  if (localArtifactBytes == null || !receipt) return { status: 'unverified_local' }
  verifyVaccineReceipt(receipt, { specBytes, targetVersion, targetBytes: localArtifactBytes }, publicKey)
  return { status: 'verified_local' }
}

/** @param {Receipt[]} ledger @param {Receipt} receipt @param {Request} request @param {Key} [publicKey] */
export function appendVaccineReceipt(ledger, receipt, request, publicKey) {
  verifyVaccineReceipt(receipt, request, publicKey)
  const seen = new Set()
  for (const entry of [...ledger, receipt]) {
    const tuple = canonicalJSON([entry.vaccineId, entry.targetVersion, entry.targetArtifactSha256])
    if (seen.has(tuple)) reject('REJECT_DUPLICATE_TUPLE')
    seen.add(tuple)
  }
  ledger.push(Object.freeze({ ...receipt }))
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  try {
    const [command, spec, targetVersion, target, proof] = process.argv.slice(2)
    if (!['issue', 'verify', 'local'].includes(command) || !target || (command !== 'issue' && !proof)) reject('REJECT_USAGE')
    const specBytes = readFileSync(spec)
    const receipt = proof && readJSON(readFileSync(proof), 'REJECT_RECEIPT_MISMATCH')
    if (command === 'local') {
      const localArtifactBytes = target === '-' ? undefined : readFileSync(target)
      console.log(canonicalJSON(installationStatus(receipt, { specBytes, targetVersion, localArtifactBytes })))
    } else {
      const request = { specBytes, targetVersion, targetBytes: readFileSync(target) }
      console.log(canonicalJSON(command === 'issue' ? issueVaccineReceipt(request) : verifyVaccineReceipt(receipt, request)))
    }
  } catch (error) {
    console.error(error instanceof Error && /^REJECT_[A-Z_]+$/.test(error.message) ? error.message : 'REJECT_INPUT')
    process.exitCode = 1
  }
}
