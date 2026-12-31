import type { Invariant, Receipt, SyntheticFixture } from './schema.ts'
import { validateContribution } from './validate.ts'

function passes(rule: Invariant, fixture: SyntheticFixture): boolean {
  if (!Object.hasOwn(fixture.data, rule.field)) return false
  const value = fixture.data[rule.field]
  switch (rule.op) {
    case 'equals': return value === rule.expected
    case 'atLeast': return typeof value === 'number' && value >= rule.expected
    case 'atMost': return typeof value === 'number' && value <= rule.expected
  }
}

/** No file names, code or network destinations are interpreted by the runner. */
export function runContribution(input: unknown): Receipt {
  const checked = validateContribution(input)
  if (!checked.ok) return { verdict: 'REJECT', reasons: [checked.reason], invariantsPassed: 0, invariantsFailed: 0 }
  const { syntheticFixtures, invariants } = checked.bundle.behaviorContract
  const fixtures = new Map(syntheticFixtures.map(fixture => [fixture.id, fixture]))
  const invariantsPassed = invariants.filter(rule => passes(rule, fixtures.get(rule.fixtureId)!)).length
  const invariantsFailed = invariants.length - invariantsPassed
  return {
    verdict: invariantsFailed ? 'REJECT' : 'ACCEPT',
    reasons: invariantsFailed ? ['REJECT_INVARIANT_FAILED'] : [],
    invariantsPassed, invariantsFailed,
  }
}
