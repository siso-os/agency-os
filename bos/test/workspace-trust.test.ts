// Three steps of trust: what each means, that twenty good ones offer the next, and that a mistake takes one away.
import { describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Deed, Held, Person, Row } from '../workspace/src/base/model.ts'
import { CLEAN, meansOf, offered, overSum, recordOf, setStep, stepBacks, type Trust } from '../workspace/src/agents/trust.ts'
import { deedWaits, mayAnswer } from '../workspace/src/hands/answer.ts'
import { leashOf } from '../workspace/src/hands/may.ts'
import { bare } from '../workspace/src/bare.ts'

const PERSON = (id: string, part: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: '', email: '', access: 'member', ...part })
const ROW = (id: string): Row => ({ id, table: 'tasks', order: 1, values: {}, by: 'ann', at: 1, made: 1 })
const DEED = (n: number, part: Partial<Deed> = {}): Deed => ({ id: `d${n}`, by: 'scout', at: 100 + n, tool: 'put_rows', state: 'done', said: { by: 'ann', at: 100 + n }, told: '', changes: [{ id: `c${n}`, of: 'row', item: `r${n}`, was: null, now: ROW(`r${n}`), by: 'scout', at: 100 + n }], ...part })
const good = (many: number) => Array.from({ length: many }, (_, n) => DEED(n))
const open = (trust: Trust | undefined, deed: Deed[], part: Partial<Person> = { may: { rows: 'asks' } }): Promise<Box> => { const held = bare({ name: 'Team' }, { id: 'ann', name: 'Ann' }), all: Held = { ...held, person: [...held.person!, PERSON('bob'), PERSON('scout', { name: 'Scout', agent: true, boss: 'bob', trust, ...part })], deed }; return Box.open(memorySource(all), () => all) }
const scout = (box: Box) => box.one('person', 'scout')!

describe('steps of trust', () => {
  it('the next step is offered after twenty good ones in a row, and not one sooner', async () => {
    const box = await open({ on: 1 }, good(CLEAN - 1)); expect(offered(box, scout(box), 'rows')).toBeUndefined(); box.put('deed', DEED(99)); expect(offered(box, scout(box), 'rows')).toBe('alone'); expect(leashOf(scout(box), 'rows')).toBe('asks')
  })
  it('a no breaks the streak and steps back', async () => { const box = await open({ on: 1 }, [...good(30), DEED(40, { state: 'no', said: { by: 'ann', at: 500 } })]); expect(recordOf(box, scout(box), 'rows')).toMatchObject({ clean: 0, mistake: { id: 'd40' } }); expect(stepBacks(box)).toBe(1) })
  it('what a person takes back is a mistake: one step back, the owners hear it, and it is counted once', async () => {
    const box = await open({ on: 1 }, [...good(3), DEED(9, { state: 'back', said: { by: 'ann', at: 600 } })], {}); expect(leashOf(scout(box), 'rows')).toBe('alone'); expect(stepBacks(box, 700)).toBe(1)
    expect(leashOf(scout(box), 'rows')).toBe('asks'); expect(scout(box).trust!.back!.rows).toEqual({ at: 700, deed: 'd9', from: 'alone' }); expect(box.all('notice').filter((one) => one.to === 'ann' && one.words.includes('Scout asks first')).length).toBe(1); expect(stepBacks(box, 800)).toBe(0)
  })
  it('what it took back itself is none, and without an owner’s word nothing changes by itself', async () => {
    const own = await open({ on: 1 }, [DEED(9, { state: 'back', said: { by: 'scout', at: 600 } })], {}); expect(stepBacks(own)).toBe(0)
    const off = await open(undefined, [...good(25), DEED(30, { state: 'back', said: { by: 'ann', at: 600 } })], {}); expect(stepBacks(off)).toBe(0); expect(offered(off, scout(off), 'rows')).toBeUndefined()
  })
  it('one press sets it, begins the count anew, and one sentence says what it means', async () => {
    const box = await open({ on: 1 }, good(25)); setStep(box, scout(box), 'rows', 'owner'); expect(leashOf(scout(box), 'rows')).toBe('owner'); expect(recordOf(box, scout(box), 'rows').clean).toBe(0)
    expect(meansOf(box, scout(box), 'rows')).toBe('Scout asks first. Only an owner says yes.'); setStep(box, scout(box), 'rows', 'alone'); expect(meansOf(box, scout(box), 'rows')).toMatch(/^Scout does it at once\. You can take it back\.$/); expect(meansOf(box, scout(box), 'customers', 'alone')).toMatch(/cannot be taken back/)
  })
  it('people and settings are never offered', async () => { const box = await open({ on: 1 }, good(25), { may: { people: 'asks' } }); expect(offered(box, scout(box), 'people')).toBeUndefined() })
  it('above the sum only an owner says yes', async () => {
    const box = await open({ sums: { money: 20_000 } }, [DEED(1, { state: 'asks' }), DEED(2, { state: 'asks', to: 'owner' })]); expect(overSum(scout(box), ['money'], 20_001)).toBe(true); expect(overSum(scout(box), ['money'], 20_000)).toBe(false); expect(overSum(scout(box), ['rows'], 99_999)).toBe(false)
    expect(deedWaits(box, box.one('deed', 'd1')!)).toContain('bob'); expect(deedWaits(box, box.one('deed', 'd2')!)).toEqual(['ann']); expect(mayAnswer(box, 'bob', box.one('deed', 'd2')!)).toBe(false); expect(mayAnswer(box, 'ann', box.one('deed', 'd2')!)).toBe(true)
  })
})
