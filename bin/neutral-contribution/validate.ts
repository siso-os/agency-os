import { licenses, schema, type NeutralContribution, type Reason } from './schema.ts'
import { loadDictionary, tenantWord } from '../../host/bin/tenant-words.mjs'

const dictionary = loadDictionary()
const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype
const only = (value: object, keys: string[]) => Object.keys(value).every(key => keys.includes(key))
const text = (value: unknown): value is string => typeof value === 'string' && !!value.trim()
const oneOf = (value: unknown, choices: readonly string[]) => typeof value === 'string' && choices.includes(value)
const id = (value: unknown): value is string => text(value) && /^[a-zA-Z][\w.-]*$/.test(value)
const scalar = (v: unknown) => v === null || typeof v === 'boolean' || typeof v === 'string' || Number.isFinite(v)
const strings = (value: unknown): value is string[] =>
  Array.isArray(value) && value.length > 0 && value.every(text) && new Set(value).size === value.length
const relative = (path: string) => path.split('/').every(part => /^[\w.-]+$/.test(part) && part !== '.' && part !== '..')

const diff = /diff\s+--git\b|^\s*@@\s*-\d+(?:,\d+)?\s+\+\d+|^---\s+.+\r?\n\+\+\+\s|\.(?:patch|diff)\b|\b(?:raw[-_ ]?)?vendor[-_ ]?(?:diff|dump|patch|snapshot)\b|\bvendor\//im
const privatePath = /(?:^|[^\w.-])(?:own|packs|private|private[-_]overlays?|overlays?|_archive|personal|clients?|tenants?)\/|\/(?:users|home)\/|(?:^|\W)[a-z]:\/|(?:^|\W)(?:tenant|client)(?:Id|Name|Domain|[.:=_-]\w+)/i
const identifier = /[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:\d[\s()+.-]*){8}|\b[a-z]{2}\d{2}[a-z\d]{10,30}\b|(?:tax|vat)[ _-]?(?:id|number|no)|bank[ _-]?account|account[ _-]?(?:id|number|no)|\b(?:iban|ssn|tin)\b/i
const realMarker = /^(?:production|real|live|copied[-_ ]?from[-_ ]?tenant|non[-_ ]?synthetic|tenant[-_ ]?(?:copy|export|data))$/i

/** Scan keys and values, including unrecognized fields. Never include the input in a receipt. */
function contentFault(input: unknown): Reason | undefined {
  const pending: unknown[] = [input]
  const seen = new Set<object>()
  let fault: Reason | undefined
  while (pending.length) {
    const value = pending.pop()
    if (value && typeof value === 'object') {
      if (seen.has(value)) return 'REJECT_MISSING_CONTRACT'
      seen.add(value)
      for (const [key, item] of Object.entries(value)) pending.push(key, item)
    } else if (typeof value === 'string' || typeof value === 'number') {
      const s = String(value).normalize('NFKC').replaceAll('\\', '/')
      if (diff.test(s) || /^(?:unreviewed[-_ ]?)?vendor$/i.test(s)) return 'REJECT_RAW_VENDOR_DIFF'
      if (privatePath.test(s) || tenantWord(s, dictionary)) fault = 'REJECT_PRIVATE_OR_CLIENT_PATH'
      else if (!fault && identifier.test(s)) fault = 'REJECT_TENANT_FIXTURE'
    }
  }
  return fault
}

function contractFault(contract: unknown): Reason | undefined {
  if (!record(contract) || !only(contract, ['summary', 'syntheticFixtures', 'invariants']) ||
    !text(contract.summary) || !Array.isArray(contract.invariants) || !contract.invariants.length ||
    !Array.isArray(contract.syntheticFixtures) || !contract.syntheticFixtures.length) return 'REJECT_MISSING_CONTRACT'

  const fixtures = new Set<string>()
  for (const fixture of contract.syntheticFixtures) {
    if (!record(fixture) || !only(fixture, ['id', 'origin', 'synthetic', 'data']) || !id(fixture.id) ||
      fixtures.has(fixture.id) || fixture.synthetic !== true || !oneOf(fixture.origin, ['synthetic', 'generated']) ||
      !record(fixture.data) || !Object.keys(fixture.data).length ||
      !Object.entries(fixture.data).every(([key, value]) => id(key) && scalar(value) && !realMarker.test(key) &&
        !(key === 'synthetic' && value !== true) && !(typeof value === 'string' && realMarker.test(value))))
      return 'REJECT_TENANT_FIXTURE'
    fixtures.add(fixture.id)
  }
  for (const rule of contract.invariants) {
    if (!record(rule) || !only(rule, ['fixtureId', 'field', 'op', 'expected']) ||
      !id(rule.fixtureId) || !fixtures.has(rule.fixtureId) || !id(rule.field) ||
      !(rule.op === 'equals' ? scalar(rule.expected) :
        (rule.op === 'atLeast' || rule.op === 'atMost') && Number.isFinite(rule.expected))) return 'REJECT_MISSING_CONTRACT'
  }
}

function faultOf(input: unknown): Reason | undefined {
  const unsafe = contentFault(input)
  if (unsafe) return unsafe
  if (!record(input) || input.schema !== schema || !id(input.contributionId) || !id(input.targetDomain) ||
    !only(input, ['schema', 'contributionId', 'targetDomain', 'clearance', 'provenance', 'behaviorContract', 'adoptionMap']))
    return 'REJECT_MISSING_CONTRACT'

  const { clearance, provenance, behaviorContract, adoptionMap } = input
  if (!record(clearance) || !only(clearance, ['license', 'authorType', 'cleanRoomEvidenceRef']) ||
    !oneOf(clearance.license, licenses) || !oneOf(clearance.authorType, ['human', 'team', 'agent']) ||
    !text(clearance.cleanRoomEvidenceRef) || !record(provenance) ||
    !only(provenance, ['sourceKind', 'touchedPaths', 'forbiddenPatternsChecked']) ||
    !oneOf(provenance.sourceKind, ['clean-room', 'original', 'synthetic']) ||
    provenance.forbiddenPatternsChecked !== true || !strings(provenance.touchedPaths)) return 'REJECT_MISSING_CLEARANCE'
  if (!provenance.touchedPaths.every(relative)) return 'REJECT_PRIVATE_OR_CLIENT_PATH'

  const contract = contractFault(behaviorContract)
  if (contract) return contract
  if (!record(adoptionMap)) return 'REJECT_MISSING_CONTRACT'
  const { localPatchStatus, autoRetireAllowed, explicitTargets, replacesLocalPatch, operatorPlan } = adoptionMap
  if (localPatchStatus === 'modified' && (autoRetireAllowed !== false || replacesLocalPatch !== true ||
    !strings(explicitTargets) || !text(operatorPlan))) return 'REJECT_AUTO_RETIRE_MODIFIED_PATCH'
  if (!only(adoptionMap, ['localPatchStatus', 'autoRetireAllowed', 'explicitTargets', 'replacesLocalPatch', 'operatorPlan']) ||
    autoRetireAllowed !== false || !strings(explicitTargets) || !oneOf(localPatchStatus, ['modified', 'unchanged', 'none']) ||
    replacesLocalPatch !== (localPatchStatus !== 'none') || (operatorPlan !== undefined && !text(operatorPlan)))
    return 'REJECT_MISSING_CONTRACT'
  if (!explicitTargets.every(relative)) return 'REJECT_PRIVATE_OR_CLIENT_PATH'
}

export function validateContribution(input: unknown) {
  const reason = faultOf(input)
  return reason ? { ok: false as const, reason } : { ok: true as const, bundle: input as NeutralContribution }
}
