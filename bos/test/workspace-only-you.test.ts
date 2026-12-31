// What waits for this owner and nobody else, and what was done by hand this week, counted by presses and not by what a press wrote.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import type { Box } from '../workspace/src/base/box.ts'
import { worldOf } from '../workspace/src/base/browser.ts'
import type { Change, Deed, Gate, Held, Leave, Message, Person, Row, Table, Turn } from '../workspace/src/base/model.ts'
import type { Ask } from '../workspace/src/modules.tsx'
import { does, handWork, ruleFor } from '../workspace/src/rules/hand.ts'
import { isWhole } from '../workspace/src/rules/run.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { onlyYou } from '../workspace/src/yes/only.ts'

const folders: string[] = [], opened: Served[] = []
afterEach(async () => { for (const os of opened.splice(0)) await os.close().catch(() => {}); for (const one of folders.splice(0)) rmSync(one, { recursive: true, force: true }) })
const PERSON = (id: string, part: Partial<Person> = {}): Person => ({ id, name: id[0]!.toUpperCase() + id.slice(1), role: '', team: '', email: `${id}@team.test`, access: 'member', ...part })
const TASKS: Table = { id: 'calls', name: 'Visits', one: 'visit', icon: 'Table2', order: 9, by: 'ann', at: 0, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'kind', name: 'Kind', type: 'choice', options: [{ id: 'home', label: 'At home', tone: 'warn' }, { id: 'shop', label: 'Shop', tone: 'action' }] }] }
const ROW = (n: number, values: Row['values'] = { name: `V${n}` }): Row => ({ id: `r${n}`, table: 'calls', order: n, values, by: 'bob', at: 1, made: 1 })
const rows = Array.from({ length: 300 }, (_, n) => ROW(n))
function held(part: Held = {}): Held {
  const base = bare({ name: 'Team', currency: 'GBP' }, { id: 'ann', name: 'Ann' })
  return { ...base, person: [...base.person!, PERSON('mia', { boss: 'ann' }), PERSON('bob', { boss: 'mia' }), PERSON('cy'), PERSON('ada', { agent: true, boss: 'ann' })], table: [...(base.table ?? []), TASKS], row: [...(base.row ?? []), ...rows], ...part }
}
const boxOf = (all: Held, me = 'ann') => ({ ...worldOf(all), me }) as Box
const T = 1_790_000_000_000
const set = (n: number, at: number, by = 'bob', kind = 'home'): Change => ({ id: `s${n}-${at}`, of: 'row', item: `r${n}`, was: ROW(n), now: ROW(n, { name: `V${n}`, kind }), by, at })
const says = (at: number, words: string, by = 'bob', part: Partial<Message> = {}): Change => ({ id: `m${at}`, of: 'message', item: `m${at}`, was: null, now: { id: `m${at}`, room: 'everyone', by, at, words, marks: {}, ...part }, by, at })

describe('by hand this week', () => {
  it('counts three hundred rows written in one second as one press', () => {
    const work = handWork(boxOf(held()), rows.map((_, n) => set(n, T + n)))
    expect(work).toEqual({ presses: 1, all: [] })
    const again = handWork(boxOf(held()), [0, 1, 2].flatMap((day) => rows.map((_, n) => set(n, T + day * 86_400_000 + n))))
    expect(again.presses).toBe(3)
    expect(again.all).toMatchObject([{ is: 'set', table: 'calls', field: 'kind', value: 'home', presses: 3, rows: 900, who: ['bob'] }])
  })
  it('two people in one second are two presses, and an agent and a rule are none', () => {
    const steps = [set(1, T), set(2, T, 'cy'), set(3, T + 5_000, 'ada'), set(4, T + 9_000), { ...says(T + 9_000, 'x'), of: 'ran' } as unknown as Change]
    expect(handWork(boxOf(held()), steps).presses).toBe(2)
  })
  it('names the same words in a room, the commonest first, and makes a whole rule of it that is off', () => {
    const steps = [1, 2, 3, 4].map((day) => says(T + day * 86_400_000, day % 2 ? 'Doors are open' : 'doors are  open')).concat([1, 2, 3].map((n) => set(n, T + n * 60_000)), says(T, 'Hello'))
    const { all } = handWork(boxOf(held()), steps), box = boxOf(held())
    expect(all.map((one) => [one.is, one.presses])).toEqual([['say', 4], ['set', 3]])
    for (const one of all) { const rule = ruleFor(one, 'ann', T, '2026-01-05'); expect(rule.on).toBe(false); expect(isWhole(box, rule)).toBe(true); expect(does(one, rule)).toBe(true) }
    expect(does(all[0]!, ruleFor(all[1]!, 'ann', T, '2026-01-05'))).toBe(false)
  })
  it('the same words to customers count, a draft and what a rule sent do not', () => {
    const turn = (n: number, part: Partial<Turn> = {}) => ({ id: `t${n}`, of: 'turn', item: `t${n}`, was: null, now: { id: `t${n}`, line: 'l', way: 'out', by: 'bob', at: T + n * 5_000, words: 'We open at nine.', ...part }, by: 'bob', at: T + n * 5_000 }) as unknown as Change
    expect(handWork(boxOf(held()), [1, 2, 3].map((n) => turn(n))).all).toMatchObject([{ is: 'write', presses: 3 }])
    expect(handWork(boxOf(held()), [turn(1), turn(2), turn(3, { via: 'rule' } as Partial<Turn>)]).all).toEqual([])
  })
  it('the server says it to an owner and to nobody else', async () => {
    const data = mkdtempSync(join(tmpdir(), 'os-hand-')); folders.push(data)
    const os = await serve({ keep: sqliteKeep(data), first: () => held() }); opened.push(os)
    for (let n = 0; n < 3; n += 1) { const was = os.box.one('row', `r${n}`)!; await os.write('bob', [{ id: `w${n}`, of: 'row', item: was.id, was, now: { ...was, values: { ...was.values, kind: 'home' } }, by: 'bob', at: 1 }]); await new Promise((done) => setTimeout(done, 1_010)) }
    const AT = 'http://team.test'
    const ask = async (who: string) => {
      const link = (await os.link(who)).split('/').at(-1), door = await os.fetch(new Request(`${AT}/api/door`, { method: 'POST', headers: { origin: AT }, body: JSON.stringify({ link }) }), '10.0.0.1')
      return os.fetch(new Request(`${AT}/api/byhand`, { headers: { cookie: door.headers.get('set-cookie')!.split(';')[0]! } }), '10.0.0.1')
    }
    expect((await ask('bob')).status).toBe(403)
    const said = await (await ask('ann')).json() as { all: unknown[] }
    expect(said.all).toMatchObject([{ is: 'set', field: 'kind', presses: 3, who: ['bob'] }])
  }, 20_000)
})

describe('only you', () => {
  const GATE = (who: Gate['who']): Gate => ({ id: 'g', on: 'row', table: 'calls', does: 'change', who, by: 'ann', at: 1 })
  const DEED = (id: string, at: number): Deed => ({ id, by: 'bob', at, tool: 'edit', words: 'Changes a visit', steps: [set(1, at)], state: 'asks', gates: ['g'] }) as unknown as Deed
  const ask = (id: string, at: number, of = 'yes'): Ask & { of: string } => ({ id, title: id, at, href: '#/yes', icon: null, of, yes: { label: 'Yes', run: () => {} } }) as unknown as Ask & { of: string }
  const LEAVE = (id: string, who: string): Leave => ({ id, who, kind: 'holiday', from: '2026-02-01', to: '2026-02-02', state: 'asks', at: 3, by: who }) as unknown as Leave
  it('a question for the owner alone is there with why, the oldest first; one for others as well is not', () => {
    const all = held({ gate: [GATE(['ann'])], deed: [DEED('late', 9), DEED('early', 2)] }), asks = [ask('late', 9), ask('early', 2)]
    const mine = onlyYou(boxOf(all), asks, 'en')
    expect(mine.map((one) => one.id)).toEqual(['early', 'late'])
    expect(mine.every((one) => one.why)).toBe(true)
    expect(onlyYou(boxOf({ ...all, gate: [GATE(['ann', 'mia'])] }), asks, 'en')).toEqual([])
    expect(onlyYou(boxOf(all, 'mia'), asks, 'en')).toEqual([])
  })
  it('time off goes to the one above: only of whom nobody else is above', () => {
    const all = held({ leave: [LEAVE('of-bob', 'bob'), LEAVE('of-mia', 'mia')] })
    expect(onlyYou(boxOf(all), [ask('of-bob', 1, 'time'), ask('of-mia', 2, 'time')], 'en')).toMatchObject([{ id: 'of-mia', why: 'Mia answers to you' }])
  })
  it('what only an owner decides waits for them alone while there is one owner', () => {
    const all = held(), asks = [ask('b1', 1, 'budgets')]
    expect(onlyYou(boxOf(all), asks, 'vi')).toMatchObject([{ why: 'Chỉ chủ mới quyết được' }])
    expect(onlyYou(boxOf({ ...all, person: [...all.person!, PERSON('zoe', { access: 'owner' })] }), asks, 'en')).toEqual([])
  })
})
