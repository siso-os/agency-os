// origin: siso build. Ensures every warning kind names who mends it, what it waits for, and both languages of the next step.
import { describe, expect, it } from 'vitest'
import { KINDS_OF_ALARM } from '../workspace/src/watch/level.ts'
import { COPY_KINDS, missingRemedies, remedyForAlarm, remedyForCopy } from '../workspace/src/watch/remedies.ts'

describe('warning remedies table', () => {
  it('has a valid remedy line for every alarm and backup warning kind', () => {
    expect(missingRemedies()).toEqual([])
    for (const kind of KINDS_OF_ALARM) {
      const r = remedyForAlarm(kind)
      expect(['self', 'machine', 'agent', 'person']).toContain(r.mender)
      expect(r.nextStep[0]).not.toBe(r.nextStep[1])
    }
    for (const kind of COPY_KINDS) {
      const r = remedyForCopy(kind)
      expect(['self', 'machine', 'agent', 'person']).toContain(r.mender)
      expect(r.nextStep[0]).not.toBe(r.nextStep[1])
    }
  })
})
