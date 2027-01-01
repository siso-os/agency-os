// origin: siso build. A month of AI: every figure stands on something that can be opened, nothing is guessed, and money it found counts only
// once somebody said that it is.
import { describe, expect, it } from 'vitest'
import { monthIn, monthOf, sayFound, setPlan, step } from '../workspace/src/agents/worth.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Bill, Change, Deed, Job, Offset } from '../workspace/src/base/model.ts'
import { sample } from '../workspace/src/index.ts'
import { shop } from '../workspace/src/sample/shop/open.ts'
import { asSeen, type Here } from '../workspace/src/server/sight.ts'
import { weigh } from '../workspace/src/hands/may.ts'

const AT = Date.parse('2026-11-12T10:00:00Z'), M = '2026-11'
const bill = (id: string, number: string, price: number, more: Partial<Bill> = {}): Bill => ({ id, way: 'out', number, who: 'The Mill', lines: [{ id: 'l', words: 'Flour', count: 1, price }], tax: '0', state: 'sent', sent: '2026-11-01', due: '2026-12-01', currency: 'USD', by: 'tom', at: 1, ...more }) as unknown as Bill
const change = (of: Change['of'], item: string, was: unknown, now: unknown): Change => ({ id: `${of}${item}`, of, item, was, now, by: 'penny', at: AT }) as unknown as Change
const deed = (id: string, changes: Change[], more: Partial<Deed> = {}): Deed => ({ id, by: 'penny', at: AT, tool: 'put_rows', state: 'done', changes, told: '', ...more }) as Deed
const job = (id: string, cost: number, more: Partial<Job> = {}): Job => ({ id, agent: 'penny', title: id, by: 'ines', at: AT, state: 'done', steps: [], lines: [], cost, ...more })
const open = (more: object = {}) => { const held = sample(); return new Box(memorySource(), { ...held, house: held.house!.map((one) => ({ ...one, currency: 'USD', zone: 'UTC', ai: undefined })), deed: [], job: [], bill: [], offset: [], ...more }) }
const rows = (n: number) => Array.from({ length: n }, (_, i) => change('row', `r${i}`, null, { id: `r${i}`, table: 'tasks', values: {} }))

describe('a month of AI', () => {
  it('says what is not known, and gives no ratio before all of it is', () => {
    const box = open({ deed: [deed('d1', rows(12)), deed('d2', rows(1), { by: 'ines', app: { id: 'a', name: 'Claude' } }), deed('mine', rows(5), { by: 'ines' }), deed('asks', rows(9), { state: 'asks' }), deed('back', rows(9), { state: 'back' }), deed('before', rows(3), { at: AT - 40 * 86_400_000 })], job: [job('j1', 250)] })
    let is = monthOf(box, M); expect(is.sources.map((one) => [one.id, one.cost, one.many])).toEqual([['penny', 250, 12], ['app:Claude', undefined, 1]]); expect(is.did.map((one) => [one.kind, one.many])).toEqual([['jobs', 1], ['lines', 13]]); expect(is.cost).toBe(250); expect(is.worth).toBeUndefined(); expect(is.times).toBeUndefined()
    expect(is.missing).toEqual([{ what: 'cost', of: 'app:Claude', name: 'Claude' }, { what: 'rate' }, { what: 'minutes', kind: 'jobs' }, { what: 'minutes', kind: 'lines' }])
    setPlan(box, 'app:Claude', M, 2000); expect(monthOf(box, step(M, 1)).sources.find((one) => one.id === 'app:Claude')!.cost).toBe(2000); expect(monthOf(box, step(M, -1)).sources.find((one) => one.id === 'app:Claude')).toBeUndefined()
    box.patch('house', 'house', { ai: { ...box.one('house', 'house')!.ai, rate: 3000, minutes: { jobs: 34, lines: 2 } } }); is = monthOf(box, M); expect(is.missing).toEqual([]); expect(is.hours).toBe(1); expect(is.worth).toBe(3000); expect(is.cost).toBe(2250); expect(is.times).toBeCloseTo(3000 / 2250)
    setPlan(box, 'app:Claude', M, undefined); expect(monthOf(box, M).times).toBeUndefined()
  })
  it('counts money it found only once somebody said so, each once, and an answer sticks', () => {
    const b1 = bill('b1', 'M-1', 9_000), b2 = bill('b2', 'm 1', 9_000), b3 = bill('b3', 'M-3', 5_000)
    const box = open({ bill: [b1, b2, b3, bill('b4', 'M-3', 5_000, { who: 'Another' })], deed: [deed('d1', [change('bill', 'b1', { ...b1, lines: bill('x', '', 12_000).lines }, b1)]), deed('d2', [change('bill', 'b2', b2, { ...b2, note: 'x' })]), deed('d3', [change('bill', 'b3', b3, { ...b3, note: 'x' })])] })
    const found = () => monthOf(box, M).found; expect(found().map((one) => [one.what, one.cents, one.state]).sort()).toEqual([['bill', 3_000, 'open'], ['twice', 9_000, 'open']]); expect(monthOf(box, M).money).toBe(0)
    sayFound(box, found().find((one) => one.what === 'twice')!, true); expect(monthOf(box, M).money).toBe(9_000); sayFound(box, found().find((one) => one.what === 'bill')!, false); expect(found()).toHaveLength(1); sayFound(box, found()[0]!, true); expect(monthOf(box, M).money).toBe(9_000); expect(monthOf(box, step(M, 1)).money).toBe(0)
  })
  it('a set-off it proposed counts when somebody else agreed, and one of ours is not its work', () => {
    const one = (id: string, state: Offset['state'], by: string): Offset => ({ id, number: id, row: 'r', seller: 's', who: 'The Mill', cents: 700, currency: 'USD', was: { theirs: 1, ours: 1 }, why: '', state, steps: [], by, at: AT })
    const is = monthOf(open({ offset: [one('o1', 'done', 'penny'), one('o2', 'asks', 'penny'), one('o3', 'done', 'tom'), one('o4', 'back', 'penny')] }), M); expect(is.found.map((each) => [each.on.id, each.state])).toEqual([['o1', 'counts'], ['o2', 'waits']]); expect(is.money).toBe(700)
  })
  it('rounds what the hours are worth once, from whole numbers, so an exact half is never lost', () => {
    // 70 minutes at 3 an hour is 3.5. Added up as fractions of an hour it was 3.4999999999999996, and came out as 3.
    const box = open({ house: sample().house!.map((one) => ({ ...one, currency: 'USD', zone: 'UTC', ai: { rate: 3, minutes: { jobs: 0.5, lines: 5 } } })), job: Array.from({ length: 30 }, (_, n) => job(`j${n}`, 0)), deed: [deed('d1', rows(11))] })
    expect(((30 * 0.5) / 60 + (11 * 5) / 60) * 3).toBeLessThan(3.5); const is = monthOf(box, M); expect(is.worth).toBe(4); expect(is.hours).toBe(70 / 60)
    box.patch('house', 'house', { ai: { ...box.one('house', 'house')!.ai, rate: Number.MAX_SAFE_INTEGER } }); expect(() => monthOf(box, M)).toThrow(RangeError)
  })
  it('a yes from an agent, or from whoever proposed it, is no yes', () => {
    const one = (id: string, by: string): Offset => ({ id, number: id, row: 'r', seller: 's', who: 'The Mill', cents: 700, currency: 'USD', was: { theirs: 1, ours: 1 }, why: '', state: 'done', steps: [{ to: 'asks', by: 'penny', at: AT }, { to: 'done', by, at: AT }], by: 'penny', at: AT })
    const box = open({ offset: [one('o1', 'penny'), one('o2', 'scout'), one('o3', 'ines')] }), is = () => monthOf(box, M); expect(is().found.map((each) => [each.on.id, each.state])).toEqual([['o1', 'open'], ['o2', 'open'], ['o3', 'counts']]); expect(is().money).toBe(700)
    const line = is().found[0]!, say = (by: string, at: number, more: object = {}) => ({ id: line.id, what: line.what, on: line.on, cents: line.cents, of: line.of, at: line.at, said: { by, at }, ...more }), book = (found: object[]) => box.patch('house', 'house', { ai: { found: found as never } })
    book([say('scout', AT)]); expect(is().money).toBe(700); book([say('ines', AT)]); expect(is().money).toBe(1_400)
    // Said twice in a book that was joined from two: the later answer stands, in either order.
    for (const both of [[say('ines', AT), say('ines', AT + 1, { no: true })], [say('ines', AT + 1, { no: true }), say('ines', AT)]]) { book(both); expect(is().money).toBe(700) }
  })
  it('spending outside jobs: a line that came twice counts once, and two lines of one kind both count', () => {
    const use = (id: string, cents: number, many: number) => ({ id, month: M, kind: 'helper' as const, cents, micros: 0, many }), box = open(); box.patch('house', 'house', { ai: { uses: [use('a', 40, 2), use('a', 40, 2), use('b', 5, 1)] } })
    const is = monthOf(box, M); expect(is.cost).toBe(45); expect(is.sources.map((one) => [one.id, one.cost, one.answers])).toEqual([['use:helper', 45, 3]])
  })
  it('nobody but an owner reads it, and no agent writes it', () => {
    const box = open(); box.patch('house', 'house', { ai: { rate: 3000 } }); const house = box.one('house', 'house')!, here = box as unknown as Here, member = box.all('person').find((one) => !one.agent && one.access === 'member')!
    expect(asSeen(here, 'ines', 'house', house).ai).toEqual({ rate: 3000 }); expect(asSeen(here, member.id, 'house', house).ai).toBeUndefined(); expect(asSeen(here, 'scout', 'house', house).ai).toBeUndefined()
    expect(weigh({ ...box.one('person', 'scout')!, may: { setup: 'alone', people: 'alone' } }, [{ id: 'c', of: 'house', item: 'house', was: house, now: { ...house, ai: { rate: 1 } }, by: 'scout', at: 0 }]).leash).toBe('never')
  })
  it('of the sample shop agrees: the figure is the sum of its lines', async () => {
    const box = new Box(memorySource(), await shop()), is = monthOf(box, monthIn(box, Date.now())); expect(is.cost).toBe(is.sources.reduce((n, one) => n + (one.cost ?? 0), 0)); expect(is.missing).toEqual([]); expect(is.found.some((one) => one.state === 'counts')).toBe(true); expect(is.times).toBeGreaterThan(0)
  })
  it('of the sample shop still agrees between 00:00Z and 00:50Z on day 1 of a month', async () => {
    for (const now of [Date.UTC(2027, 0, 1, 0, 5), Date.UTC(2027, 0, 1, 0, 15)]) {
      const box = new Box(memorySource(), await shop({ now })), is = monthOf(box, monthIn(box, now))
      expect(is.cost).toBe(is.sources.reduce((n, one) => n + (one.cost ?? 0), 0))
      expect(is.missing).toEqual([])
      expect(is.found.some((one) => one.state === 'counts')).toBe(true)
      expect(is.times).toBeGreaterThan(0)
    }
  })
})
