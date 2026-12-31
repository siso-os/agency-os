// What the files of banks say, what each line most likely is, and whether the books agree: the cases stand in `exam/bank.json`.
import { describe, expect, it } from 'vitest'
import { exam, sitBring, sitHeap, sitMatch, sitProve, sitRead } from './exam/bank.ts'

describe('the bank exam', () => {
  it('has at least 80 cases and twelve shapes of file', () => {
    expect(exam.read.length + exam.bring.length + exam.match.length + exam.heap.length + exam.prove.length).toBeGreaterThanOrEqual(80)
    expect(new Set([...exam.read, ...exam.bring].map((one) => one.shape)).size).toBeGreaterThanOrEqual(12)
  })
  for (const one of exam.read) it(`read/${one.id}: ${one.name}`, () => { expect(sitRead(one).join('\n')).toBe('') })
  for (const one of exam.bring) it(`bring/${one.id}: ${one.name}`, () => { expect(sitBring(one).join('\n')).toBe('') })
  for (const one of exam.match) it(`match/${one.id}: ${one.name}`, () => { expect(sitMatch(one).join('\n')).toBe('') })
  for (const one of exam.heap) it(`heap/${one.id}: ${one.name}`, () => { expect(sitHeap(one).join('\n')).toBe('') })
  for (const one of exam.prove) it(`prove/${one.id}: ${one.name}`, () => { expect(sitProve(one).join('\n')).toBe('') })
})
