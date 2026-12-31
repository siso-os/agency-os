// Work that goes through steps. The rules come from a partner's engine, with its tests written again on made-up names: whose a step is, when a case
// moves on, what happens once, and how a no sends it back.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { newId, type Case, type CaseDeed, type Change, type Flow, type FlowStep, type Held, type Person } from '../workspace/src/base/model.ts'
import { act, fill, finish, linesOf, openCase, take, turnsFor } from '../workspace/src/flow/acts.ts'
import { formOf, isLate, keyOf, mayOpen, newCase, stagesOf, standOf, waitsFor, wrongDeed } from '../workspace/src/flow/run.ts'
import { READY, readyFlow } from '../workspace/src/flow/ready.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'

const person = (id: string, more: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: '', email: `${id}@team.test`, access: 'member', boss: 'ann', ...more })
const step = (id: string, more: Partial<FlowStep> = {}): FlowStep => ({ id, words: id, who: [], fill: [], ...more })
const tick = (id: string) => ({ id, words: id, ask: 'tick' as const })
/** Counter writes it down, two of the store look at it side by side, the boss says yes, the counter gives the money back. */
const FLOW: Flow = { id: 'back', name: 'Something comes back', icon: 'Undo2:action', order: 1, opens: [], by: 'ann', at: 1, steps: [
  step('write', { who: ['@counter'], fill: [{ id: 'what', words: 'What is wrong?', ask: 'words' }, { id: 'left', words: 'Anything else?', ask: 'words', free: true }] }),
  step('look', { who: ['@store'], hours: 24, fill: [tick('seen')] }), step('count', { who: ['cy'], beside: true, fill: [tick('counted')] }),
  step('agree', { who: ['@boss', 'bob'], yes: true, hours: 48 }), step('pay', { who: ['@counter'], fill: [{ id: 'sum', words: 'How much?', ask: 'number', least: 0 }] }),
] }
/** Ann owns it. Bob and Dee are at the counter, Cy and Eve in the store, Mo is a boss of nobody; Scout is an agent. */
const PEOPLE = [person('ann', { access: 'owner', boss: undefined }), person('bob', { roles: ['counter'] }), person('dee', { roles: ['counter'] }), person('cy', { roles: ['store'] }), person('eve', { roles: ['store'] }), person('mo', { roles: ['boss'] }), person('gus', { access: 'guest' }), person('scout', { agent: true })]
const held = (more: Held = {}): Held => { const start = bare({ name: 'Team' }, { id: 'ann', name: 'Ann' }); return { ...start, person: PEOPLE, role: [], flow: [FLOW], ...more } }
const box = (more: Held = {}) => { const one = new Box({ read: async () => ({}), write: async () => {} }, held(more)); return Object.assign(one, { as: (who: string) => { one.me = who; return one } }) }
const turnOf = (on: Box, id: string, step: string) => standOf(on.one('case', id)!).open.find((one) => one.step.id === step)!
const names = (on: Box, id: string) => standOf(on.one('case', id)!).open.map((one) => one.step.id)
const say = (on: ReturnType<typeof box>, who: string, id: string, step: string, field: string, value: unknown) => fill(on.as(who), id, turnOf(on, id, step), field, value)
const end = (on: ReturnType<typeof box>, who: string, id: string, step: string) => finish(on.as(who), id, turnOf(on, id, step))
/** A case that waits for its yes, written by Bob. */
const toYes = () => { const on = box(), { id } = openCase(on.as('bob'), FLOW, 'Lamp, order 118'); say(on, 'bob', id, 'write', 'what', 'The shade is broken'); end(on, 'bob', id, 'write'); say(on, 'eve', id, 'look', 'seen', true); end(on, 'eve', id, 'look'); say(on, 'cy', id, 'count', 'counted', true); end(on, 'cy', id, 'count'); return { on, id } }

describe('whose a step is', () => {
  it('a step of a role is refused to every other role, and nothing moves; an owner may', () => {
    const on = box(), { id } = openCase(on.as('bob'), FLOW, 'Lamp')
    expect(take(on.as('cy'), id, 'write')).toBe('theirs'); expect(on.one('case', id)!.trail).toEqual([]); expect(take(on.as('ann'), id, 'write')).toBeUndefined()
  })
  it('whoever takes it first holds it: somebody else of the same role cannot take, fill in or finish it', () => {
    const on = box(), { id } = openCase(on.as('bob'), FLOW, 'Lamp')
    expect(take(on.as('dee'), id, 'write')).toBeUndefined(); expect(take(on.as('bob'), id, 'write')).toBe('taken'); expect(waitsFor(on, on.one('case', id)!, turnOf(on, id, 'write'))).toEqual(['dee'])
    expect(act(on, id, { did: 'done', step: 'write', answers: { what: { value: 'x', by: 'bob', at: 1 } } })).toBe('taken')
  })
  it('somebody of the same role may take it over with a reason, and whoever had it is told; without one, or from another role, not', () => {
    const on = box(), { id } = openCase(on.as('bob'), FLOW, 'Lamp'); take(on.as('dee'), id, 'write')
    expect(act(on.as('bob'), id, { did: 'over', step: 'write', from: 'dee' })).toBe('why'); expect(act(on.as('cy'), id, { did: 'over', step: 'write', from: 'dee', why: 'bored' })).toBe('theirs')
    expect(act(on.as('bob'), id, { did: 'over', step: 'write', from: 'dee', why: 'Dee went home' }, 'took your step')).toBeUndefined()
    expect(turnOf(on, id, 'write').holds).toBe('bob'); expect(on.all('notice').map((one) => [one.to, one.words])).toEqual([['dee', 'took your step: Lamp. Dee went home']])
  })
  it('whoever begins to fill it in has taken it, and may give it back', () => {
    const on = box(), { id } = openCase(on.as('bob'), FLOW, 'Lamp'); say(on, 'dee', id, 'write', 'what', 'Broken'); expect(turnOf(on, id, 'write').holds).toBe('dee')
    expect(act(on.as('bob'), id, { did: 'free', step: 'write' })).toBe('theirs'); expect(act(on.as('dee'), id, { did: 'free', step: 'write' })).toBeUndefined(); expect(turnOf(on, id, 'write').holds).toBeUndefined(); expect(formOf(on.one('case', id)!, turnOf(on, id, 'write')).what!.value).toBe('Broken')
  })
  it('what somebody holds who has left is free for the others; a step whose people are all gone waits for the owners', () => {
    const on = box(), { id } = openCase(on.as('bob'), FLOW, 'Lamp'); take(on.as('dee'), id, 'write'); on.as('ann').patch('person', 'dee', { left: 1 })
    expect(waitsFor(on, on.one('case', id)!, turnOf(on, id, 'write'))).toEqual(['bob']); on.patch('person', 'bob', { left: 1 }); expect(waitsFor(on, on.one('case', id)!, turnOf(on, id, 'write'))).toEqual(['ann'])
  })
  it('an agent may write a draft into any step, and never finishes one it is not named for, nor says yes', () => {
    const { on, id } = toYes(), other = openCase(on.as('bob'), FLOW, 'Rug'); say(on, 'scout', other.id, 'write', 'what', 'Looks worn'); expect(turnOf(on, other.id, 'write').holds).toBeUndefined()
    expect(end(on, 'scout', other.id, 'write')).toBe('agent'); expect(act(on, id, { did: 'yes', step: 'agree' })).toBe('agent'); expect(end(on, 'bob', other.id, 'write')).toBeUndefined()
  })
})

describe('how a case moves', () => {
  it('two that stand side by side are open together, and the case goes on only when both are finished; then it closes after the last', () => {
    expect(stagesOf(FLOW.steps).map((all) => all.length)).toEqual([1, 2, 1, 1])
    const on = box(), { id } = openCase(on.as('bob'), FLOW, 'Lamp'); say(on, 'bob', id, 'write', 'what', 'Broken'); end(on, 'bob', id, 'write'); expect(names(on, id)).toEqual(['look', 'count'])
    say(on, 'eve', id, 'look', 'seen', true); end(on, 'eve', id, 'look'); expect(names(on, id)).toEqual(['count']); say(on, 'cy', id, 'count', 'counted', true); end(on, 'cy', id, 'count'); expect(names(on, id)).toEqual(['agree'])
    expect(act(on.as('mo'), id, { did: 'yes', step: 'agree' })).toBeUndefined(); say(on, 'dee', id, 'pay', 'sum', 40); expect(finish(on.as('dee'), id, turnOf(on, id, 'pay'), 'is finished')).toBeUndefined()
    expect(standOf(on.one('case', id)!)).toMatchObject({ state: 'done', open: [], ended: { by: 'dee' } }); expect(on.all('notice').map((one) => [one.to, one.words])).toEqual([['bob', 'is finished: Lamp']])
  })
  it('two who finish side by side at the same moment do not leave it standing', () => {
    const one: Case = { ...newCase(FLOW, 'bob', 'Lamp', undefined, 1), trail: [{ id: 'a', did: 'done', step: 'write', by: 'bob', at: 2 }, { id: 'b', did: 'done', step: 'count', by: 'cy', at: 3 }, { id: 'c', did: 'done', step: 'look', by: 'eve', at: 3 }] }
    expect(standOf(one).open.map((turn) => turn.step.id)).toEqual(['agree'])
  })
  it('a step that is not open cannot be done, and one that is finished is not finished twice', () => {
    const on = box(), { id } = openCase(on.as('bob'), FLOW, 'Lamp'); expect(act(on.as('ann'), id, { did: 'done', step: 'pay' })).toBe('gone'); say(on, 'bob', id, 'write', 'what', 'Broken'); const turn = turnOf(on, id, 'write'); expect(finish(on, id, turn)).toBeUndefined()
    const { trail } = on.one('case', id)!; expect(finish(on, id, turn)).toBe('gone'); expect(on.one('case', id)!.trail).toEqual(trail)
  })
  it('what has to be filled in is asked for, and a field nobody asked for is refused', () => {
    const on = box(), { id } = openCase(on.as('bob'), FLOW, 'Lamp'), at = { by: 'bob', at: 1 }
    expect(act(on, id, { did: 'done', step: 'write', answers: {} })).toBe('empty'); expect(act(on, id, { did: 'done', step: 'write', answers: { what: { value: 'x', ...at }, price: { value: 5, ...at } } })).toBe('empty'); expect(act(on, id, { did: 'done', step: 'write', answers: { what: { value: 'x', ...at } } })).toBeUndefined()
  })
  it('a case keeps the steps it began with; the next one takes the new ones', () => {
    const on = box(), { id } = openCase(on.as('bob'), FLOW, 'Lamp'); on.as('ann').patch('flow', 'back', { steps: [step('all')] }); expect(names(on, id)).toEqual(['write']); expect(names(on, openCase(on, on.one('flow', 'back')!, 'Rug').id)).toEqual(['all'])
  })
  it('late follows from the hour it was opened, and is written down nowhere', () => {
    const on = box(), { id } = openCase(on.as('bob'), FLOW, 'Lamp'); say(on, 'bob', id, 'write', 'what', 'x'); end(on, 'bob', id, 'write'); const turn = turnOf(on, id, 'look'), day = 24 * 3_600_000
    expect(turn.due).toBe(turn.opened + day); expect(isLate(turn, turn.opened + day)).toBe(false); expect(isLate(turn, turn.opened + day + 1)).toBe(true); expect(linesOf(on, turn.opened + day + 1)[0]).toMatchObject({ late: true, stage: 1, stages: 4 }); expect(JSON.stringify(on.one('case', id))).not.toContain('due')
  })
  it('whoever began it, or an owner, stops it with a reason; nobody goes on with it after that', () => {
    const on = box(), { id } = openCase(on.as('bob'), FLOW, 'Lamp'); expect(act(on.as('dee'), id, { did: 'stop', why: 'no' })).toBe('theirs'); expect(act(on.as('bob'), id, { did: 'stop' })).toBe('why'); expect(act(on, id, { did: 'stop', why: 'They kept it' })).toBeUndefined()
    expect(standOf(on.one('case', id)!)).toMatchObject({ state: 'off', open: [], ended: { why: 'They kept it' } }); expect(take(on, id, 'write')).toBe('over')
  })
  it('who may begin one: everybody, or those it names', () => { const on = box(); expect(mayOpen(on, FLOW, 'cy')).toBe(true); expect(mayOpen(on, FLOW, 'gus')).toBe(false); const few = { ...FLOW, opens: ['@counter'] }; expect(['bob', 'cy', 'ann'].map((who) => mayOpen(on, few, who))).toEqual([true, false, true]) })
})

describe('a step that needs a yes', () => {
  it('whoever brought it there never says yes to it; another who may, does', () => {
    const { on, id } = toYes(), turn = turnOf(on, id, 'agree'); expect(turn.asked).toBe('cy'); expect(waitsFor(on, on.one('case', id)!, turn)).toEqual(['mo', 'bob']); expect(act(on.as('cy'), id, { did: 'yes', step: 'agree' })).toBe('own')
    const own = { ...FLOW, steps: [step('ask', { who: [] }), step('ok', { yes: true, who: ['mo', 'bob'] })] }, one = openCase(on.as('mo'), own, 'New shelf'); finish(on, one.id, turnOf(on, one.id, 'ask')); expect(act(on, one.id, { did: 'yes', step: 'ok' })).toBe('own'); expect(act(on.as('bob'), one.id, { did: 'yes', step: 'ok' })).toBeUndefined()
  })
  it('a no needs a reason, then sends it back one step with the last answers in it, to whoever filled them in', () => {
    const { on, id } = toYes(); expect(act(on.as('mo'), id, { did: 'no', step: 'agree' })).toBe('why'); expect(act(on, id, { did: 'no', step: 'agree', why: 'Count again' })).toBeUndefined()
    expect(names(on, id)).toEqual(['look', 'count']); const turn = turnOf(on, id, 'look'); expect(turn).toMatchObject({ n: 2, holds: 'eve', back: { by: 'mo', why: 'Count again' } }); expect(formOf(on.one('case', id)!, turn).seen!.value).toBe(true)
    expect(end(on, 'eve', id, 'look')).toBeUndefined(); expect(end(on, 'cy', id, 'count')).toBeUndefined(); expect(turnOf(on, id, 'agree').n).toBe(2)
  })
  it('a no to the very first step ends it', () => { const on = box(), one = openCase(on.as('bob'), { ...FLOW, steps: [step('ok', { yes: true, who: ['mo'] }), step('do')] }, 'A new van'); act(on.as('mo'), one.id, { did: 'no', step: 'ok', why: 'Not this year' }); expect(standOf(on.one('case', one.id)!)).toMatchObject({ state: 'off', ended: { why: 'Not this year' } }) })
  it('a business of one is not stuck: when only the owner is there, the owner may', () => { const on = box({ person: [PEOPLE[0]!] }), one = openCase(on.as('ann'), { ...FLOW, steps: [step('ok', { yes: true, who: ['*owners'] })] }, 'Paint'); expect(act(on, one.id, { did: 'yes', step: 'ok' })).toBeUndefined() })
  it('asks those it waits for, and whoever opened the case for a step that anybody may take, until somebody has it', () => {
    const { on, id } = toYes(), of = (who: string) => turnsFor(on.as(who)).filter((one) => one.one.id === id).map((one) => one.turn.step.id); expect([of('mo'), of('bob'), of('cy'), of('ann')]).toEqual([['agree'], ['agree'], [], []])
    const any = openCase(on.as('bob'), { ...FLOW, steps: [step('any')] }, 'Tidy'); const asked = () => ['ann', 'bob', 'cy', 'dee'].filter((who) => turnsFor(on.as(who)).some((one) => one.one.id === any.id)); expect(asked()).toEqual(['bob']); take(on.as('cy'), any.id, 'any'); expect(asked()).toEqual(['cy'])
  })
})

describe('ways to start from', () => {
  it('every one of them can be gone through to its end, in both languages', () => {
    for (const lang of ['en', 'vi'] as const) for (const one of READY) {
      const flow: Flow = { ...FLOW, id: one.id, ...readyFlow(one, lang) }, on = box({ flow: [flow] }), { id } = openCase(on.as('bob'), flow, 'Try')
      expect(flow.steps.length, one.id).toBeGreaterThan(2); expect(flow.steps.every((each) => each.words.trim())).toBe(true); expect(flow.steps[0]!.yes).toBeFalsy()
      for (let n = 0; standOf(on.one('case', id)!).state === 'on' && n < 40; n++) {
        const turn = standOf(on.one('case', id)!).open[0]!, who = waitsFor(on, on.one('case', id)!, turn)[0]!, value = (ask: string, each: { choices?: string[]; least?: number }) => (ask === 'number' ? each.least ?? 1 : ask === 'choice' ? each.choices![0] : ask === 'tick' ? true : 'x')
        const answers = Object.fromEntries(turn.step.fill.map((each) => [each.id, { value: value(each.ask, each), by: who, at: 1 }])), deed: CaseDeed = { id: newId(), did: turn.step.yes ? 'yes' : 'done', step: turn.step.id, by: who, at: 1, ...(turn.step.yes ? {} : { answers }) }
        expect(wrongDeed(on, on.one('case', id)!, deed), `${one.id} ${turn.step.words}`).toBeUndefined(); act(on.as(who), id, { did: deed.did, step: deed.step, ...(deed.answers ? { answers: deed.answers } : {}) })
      }
      expect(standOf(on.one('case', id)!).state, one.id).toBe('done')
    }
  })
})

describe('the server asks the same', () => {
  const folders: string[] = [], opened: Served[] = []
  afterEach(async () => { for (const os of opened.splice(0)) await os.close().catch(() => {}); for (const one of folders.splice(0)) rmSync(one, { recursive: true, force: true }) })
  const open = async () => { const data = mkdtempSync(join(tmpdir(), 'os-flow-')); folders.push(data); const os = await serve({ keep: sqliteKeep(data), first: () => held({ role: ['counter', 'store', 'boss'].map((id, order) => ({ id, name: id, icon: 'Users', order, opens: ['flow', 'checks'], parts: { checks: { sees: 'all' as const, add: true, change: true } }, tables: {}, by: 'ann', at: 1 })) }) }); opened.push(os); return os }
  const edit = (item: string, was: Change['was'], now: Change['now'], by: string, of: Change['of'] = 'case'): Change => ({ id: newId(), of, item, was, now, by, at: Date.now() })
  const add = (one: Case, ...trail: CaseDeed[]): Case => ({ ...one, trail: [...one.trail, ...trail] }), deed = (by: string, did: CaseDeed['did'], step: string, more: Partial<CaseDeed> = {}): CaseDeed => ({ id: newId(), did, step, by, at: Date.now(), ...more })
  it('of two who take a step at the same moment the first has it, and the second is told', async () => {
    const os = await open(), one = newCase(FLOW, 'bob', 'Lamp'); await os.write('bob', [edit(one.id, null, one, 'bob')]); await os.write('dee', [edit(one.id, one, add(one, deed('dee', 'take', 'write')), 'dee')])
    await expect(os.write('bob', [edit(one.id, one, add(one, deed('bob', 'take', 'write')), 'bob')])).rejects.toThrow('quicker'); expect(standOf(os.box.one('case', one.id)!).open[0]!.holds).toBe('dee')
  })
  it('nobody writes in another name, takes back what happened, changes the steps under a case, or fills in what others hold', async () => {
    const os = await open(), one = newCase(FLOW, 'bob', 'Lamp'); await os.write('bob', [edit(one.id, null, one, 'bob')]); const taken = add(one, deed('dee', 'take', 'write')); await os.write('dee', [edit(one.id, one, taken, 'dee')])
    const bad: [string, Case][] = [['bob', add(taken, deed('dee', 'done', 'write', { answers: { what: { value: 'x', by: 'dee', at: 1 } } }))], ['bob', { ...taken, trail: [] }], ['bob', { ...taken, steps: [step('all')] }], ['bob', { ...taken, drafts: { 'write.1': { what: { value: 'x', by: 'bob', at: 1 } } } }], ['dee', { ...taken, drafts: { 'write.1': { what: { value: 'x', by: 'bob', at: 1 } } } }], ['dee', { ...taken, drafts: { 'pay.1': { sum: { value: 1, by: 'dee', at: 1 } } } }], ['cy', { ...taken, name: 'Rug' }]]
    for (const [who, now] of bad) await expect(os.write(who, [edit(one.id, taken, now, who)]), JSON.stringify(now).slice(0, 90)).rejects.toThrow()
    await os.write('dee', [edit(one.id, taken, { ...taken, drafts: { [keyOf(standOf(taken).open[0]!)]: { what: { value: 'x', by: 'dee', at: 1 } } } }, 'dee')])
  })
  it('how work goes is changed by whoever wrote it down, or an owner; a case is not begun with other steps', async () => {
    const os = await open(); await expect(os.write('bob', [edit('back', FLOW, { ...FLOW, name: 'Mine' }, 'bob', 'flow')])).rejects.toThrow(); const one = newCase(FLOW, 'bob', 'Lamp'); await expect(os.write('bob', [edit(one.id, null, { ...one, steps: [step('all')] }, 'bob')])).rejects.toThrow()
    await os.write('ann', [edit('back', FLOW, { ...FLOW, name: 'It comes back' }, 'ann', 'flow')]); expect(os.box.one('flow', 'back')!.name).toBe('It comes back')
  })
})
