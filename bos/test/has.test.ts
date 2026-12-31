// Does the Agency OS do this already? What `parts.mjs has` finds from the sentence each file begins with.
import { describe, expect, it } from 'vitest'
import { files, has, opening } from '../bin/has.mjs'

const all = files() as { at: string; says: string; rules: { name: string; says: string }[] }[], first = (ask: string, most = 3) => (has(ask, all) as { at: string }[]).slice(0, most).map((one) => one.at)
describe('has', () => {
  it('reads what each file is for, and leaves out made-up data and lists of words', () => {
    expect(all.length).toBeGreaterThan(400); expect(all.filter((one) => /sample|(^|\/)say[^/]*\.ts$/.test(one.at)).map((one) => one.at)).toEqual([])
    expect(opening('// origin: a partner’s rules, taken over. What was agreed\n// for the year.\nimport x')).toBe('What was agreed for the year.')
  })
  it.each([['paid in parts over months', 'trade/'], ['paid in parts', 'proof/'], ['warranty of one piece', 'stock/pieces.ts'], ['payroll', 'pay/'], ['balance sheet', 'books/'], ['rota for next week', 'rota/'], ['paid too late', 'debts/'], ['shopify', 'tables/move.tsx'], ['supplier price list', 'supply/'], ['payslip', 'pay/']])('%s is in %s', (ask, at) => { expect(first(ask).some((one) => one.startsWith(at)), first(ask).join(', ')).toBe(true) })
  it('says when nothing has all of the words, and nothing for what nobody wrote about', () => {
    // Marketing copy now covers both keyword and rank.
    const partial = has('keyword rank zebra', all) as { met: number }[]
    expect(partial.length).toBeGreaterThan(0)
    expect(partial.every((one) => one.met < 1)).toBe(true)
    expect(has('zebra giraffe', all)).toEqual([])
    expect(has('of the', all)).toEqual([])
  })
})
