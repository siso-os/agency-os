import { describe, expect, it } from 'vitest'
import { turns } from '../workspace/src/server/turns.ts'
import { widePage, type Part } from '../workspace/src/server/wide-page.ts'

const soon = () => new Promise<void>((done) => setImmediate(done))

describe('one thing at a time', () => {
  it('keeps the order, one at a time, and goes on after a fault', async () => {
    const { inTurn } = turns(), said: string[] = []
    let inside = 0
    const one = (name: string, wrong = false) => inTurn(async () => { expect(++inside).toBe(1); await soon(); inside -= 1; if (wrong) throw new Error(name); said.push(name); return name })
    const all = [one('a'), one('b', true), one('c')]
    expect(await all[0]).toBe('a'); await expect(all[1]).rejects.toThrow('b'); expect(await all[2]).toBe('c'); expect(said).toEqual(['a', 'c'])
  })

  it('lets a save go between the bites of a report', async () => {
    const { inTurn, givingWay } = turns(() => 0), said: string[] = []
    let bites = 0, save: Promise<void> | undefined
    await givingWay(async () => { bites += 1; said.push(`bite ${bites}`); if (bites === 2) save = inTurn(async () => { said.push('save') }); return bites === 4 })
    await save
    expect(said).toEqual(['bite 1', 'bite 2', 'save', 'bite 3', 'bite 4'])
  })

  it('gets on with a report also when somebody saves all the time', async () => {
    let now = 0
    const { inTurn, givingWay } = turns(() => now)
    let saves = 0, bites = 0, over = false
    const again = (): Promise<void> => inTurn(async () => { now += 30; saves += 1 }).then(() => (over ? undefined : again()))
    const busy = [again(), again(), again()]
    await givingWay(async () => { now += 5; bites += 1; return bites === 5 })
    over = true; await Promise.all(busy)
    // Four saves of 30 ms are more than the 100 a bite waits at most.
    expect(bites).toBe(5); expect(saves).toBeGreaterThan(8); expect(saves).toBeLessThan(40)
  })

  it('two reports take turns, and a fault in one is told to its own asker only', async () => {
    const { givingWay } = turns(() => 0), said: string[] = [], report = (name: string, wrong = 9) => { let n = 0; return givingWay(async () => { n += 1; said.push(name + n); if (n === wrong) throw new Error(name); return n === 3 }) }
    const [one, two] = await Promise.allSettled([report('a'), report('b', 2)])
    expect(one.status).toBe('fulfilled'); expect(two.status).toBe('rejected'); expect(said).toEqual(['a1', 'b1', 'a2', 'b2', 'a3'])
  })
})

describe('a wide page in bites', () => {
  const page = (rows: unknown[], cursor: string, limit: number, skip = (_: number) => false) => {
    // As `readBigPage` does for whoever sees only some: a place is a number in the list, also when one there is not shown.
    const read = (at: string, many: number): Part => { const from = Number(at.split(':')[2]), end = Math.min(rows.length, from + many); return { rows: rows.slice(from, end).filter((_, n) => !skip(from + n)), at: 7, total: rows.length, nextCursor: end < rows.length ? `k:order:${end}` : null } }
    const one = widePage(cursor, limit, () => 0); let done: boolean | undefined = false, bites = 0
    while (!done) { done = one.bite(read); bites += 1; expect(done).not.toBeUndefined(); expect(bites).toBeLessThan(5_000) }
    return { ...(JSON.parse(one.text()) as Part), bites }
  }
  const through = (rows: unknown[], limit: number, skip?: (n: number) => boolean) => { const got: unknown[] = [], sizes: number[] = []; let cursor: string | null = 'k:order:0'; while (cursor) { const one = page(rows, cursor, limit, skip); got.push(...one.rows); sizes.push(one.rows.length); cursor = one.nextCursor } return { got, sizes } }

  it('gives every record once and in order, also where some are not shown', () => {
    const rows = Array.from({ length: 4_321 }, (_, n) => ({ id: n }))
    const all = through(rows, 2_000); expect(all.got).toEqual(rows); expect(all.sizes).toEqual([2_000, 2_000, 321])
    expect(through(rows, 2_000, (n) => n % 7 === 0).got).toEqual(rows.filter((one) => one.id % 7 !== 0))
    expect(page(rows, 'k:order:0', 2_000).bites).toBeGreaterThan(5)
    expect(page([], 'k:order:0', 2_000)).toMatchObject({ rows: [], total: 0, nextCursor: null })
  })

  it('stays small with long records in it, and one that is too long still goes', () => {
    const rows = Array.from({ length: 40 }, (_, n) => ({ id: n, words: 'x'.repeat(n === 9 ? 3_000_000 : 300_000) })), { got, sizes } = through(rows, 2_000)
    expect(got).toEqual(rows); expect(Math.max(...sizes)).toBeLessThanOrEqual(6); expect(sizes).toContain(1)
  })

  it('says so when the opening is gone halfway', () => {
    const one = widePage('k:order:0', 2_000, () => 0); let n = 0
    const read = () => (n++ ? undefined : { rows: [1], at: 1, total: 9, nextCursor: 'k:order:1' })
    expect(one.bite(read)).toBe(false); expect(one.bite(read)).toBeUndefined()
  })
})
