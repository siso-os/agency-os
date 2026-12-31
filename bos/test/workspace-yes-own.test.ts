/// <reference path="../bin/scripts.d.ts" />
// Nobody says yes to their own where the sentence says so (`noSelf`), an owner neither, and what goes back to a customer always takes a second person.
// Over HTTP to a running server, as different people. Synthetic goods and people.
import { afterEach, describe, expect, it } from 'vitest'
import { fromFile } from '../bin/trade.mjs'
import type { Box } from '../workspace/src/base/box.ts'
import { newId, type Change, type Deed, type Gate, type Order, type Payment, type Person, type Row } from '../workspace/src/base/model.ts'
import { act } from '../workspace/src/hands/deeds.ts'
import { applySettings } from '../workspace/src/hands/settings-apply.ts'
import type { BusinessSettings } from '../workspace/src/hands/settings.ts'
import { trial } from '../workspace/src/hands/trial.ts'
import { bring, comeBack, pay, turnBack } from '../workspace/src/order-rules/acts.ts'
import { aloneBack, missingApprover, needsYes, putTo, REVERSAL } from '../workspace/src/yes/gate.ts'
import { gateSays } from '../workspace/src/yes/say.ts'
import { came, edit, open, shutAll, type Browser, type Os } from './workspace-ways-kit.ts'

afterEach(shutAll)
const person = (os: Os, id: string, part: Partial<Person>) => os.box.put('person', { id, name: id, role: '', team: '', email: `${id}@team.test`, access: 'member', ...part })
const asks = (os: Os) => os.box.all('deed').filter((one) => one.state === 'asks')
/** What a page does with the box, and what the server says to it. */
async function does(os: Os, who: string, by: Browser, run: (box: Box) => unknown) { const { on, step } = trial(os.box, who); run(on); return by.put(...step()) }
/** The same yes the queue gives: what was asked, and the deed that says it is done. */
const yes = (os: Os, by: Browser, who: string, deed: Deed, more: Change[] = []) => by.put(...deed.changes.map((one) => edit(one.of, os.box.one(one.of, one.item) ?? null, one.now)), edit('deed', deed, { ...deed, state: 'done', said: { by: who, at: Date.now() } }), ...more)
const counts = (os: Os, by: Browser, who: string, deed: Deed) => by.put(edit('deed', deed, { ...deed, yes: [...(deed.yes ?? []), { by: who, at: Date.now() }] }))

/** A trade file as we write them, with one step that somebody else has to agree to. */
const TRADE = (self?: boolean) => ({ os: 'factory.client-os/1', industry: 'creator-agency', name: 'Orchard', locale: { language: 'en', currency: 'USD' }, roles: [{ id: 'owner', name: 'Owner' }, { id: 'manager', name: 'Manager' }],
  objects: [{ id: 'work', name: 'Work', title: 'job', fields: [{ id: 'job', name: 'Job', type: 'text' }], stages: { states: [{ id: 'new', name: 'New' }, { id: 'done', name: 'Done' }], transitions: [{ from: 'new', to: 'done', approval: { roles: ['owner', 'manager'], reason: 'Somebody else looks at it first.', ...(self === undefined ? {} : { self }) } }] } }],
  seed: { work: [{ ref: 'a', job: 'Kite', stage: 'new' }, { ref: 'b', job: 'Boat', stage: 'new' }] } })
const settings = (self?: boolean) => fromFile(TRADE(self) as never, { settings: true }) as unknown as BusinessSettings
/** Ann owns it. Mia is the manager, Bob a member without that role, and scout Ann's agent. */
async function trade(self?: boolean, alone = false) {
  const os = await open(); os.box.me = 'ann'
  applySettings(os.box, settings(self)); os.box.drop('person', 'olga')
  os.box.patch('person', 'scout', { boss: 'ann' }); if (!alone) person(os, 'mia', { roles: ['manager'] })
  await os.box.settled()
  const stage = (id = 'a', to = 'done') => (box: Box) => { const row = box.one('row', `work.${id}`)!; box.patch('row', row.id, { values: { ...row.values, stage: to } }) }
  return { os, ann: await came(os, 'ann'), stage, at: (id = 'a') => os.box.one('row', `work.${id}`)!.values.stage }
}

describe('a trade that lets nobody approve their own', () => {
  it('is written down as a sentence with noSelf, only where the trade says self: false, and says so on the page', async () => {
    const { os } = await trade(false), gates = os.box.all('gate')
    expect(gates.map((one) => [one.id, one.noSelf, one.approveBy])).toEqual([['work.done.new', true, ['owner', 'manager']], ['work.done.change', true, ['owner', 'manager']]])
    expect(gateSays(os.box, gates[0]!, 'en')).toContain('never whoever asks for it'); expect(gateSays(os.box, gates[0]!, 'vi')).toContain('không phải người đề nghị')
    const other = await trade(); expect(other.os.box.all('gate').map((one) => 'noSelf' in one)).toEqual([false, false]); expect(gateSays(other.os.box, other.os.box.all('gate')[0]!, 'en')).not.toContain('never')
    expect(() => settings(true)).toThrow(/cannot permit self approval/)
  })
  it('holds what an owner does themselves, refuses their own yes, and makes it when a second person says yes', async () => {
    const { os, ann, stage, at } = await trade(false)
    expect((await does(os, 'ann', ann, stage())).status).toBe(202)
    const [deed] = asks(os); expect(deed).toMatchObject({ by: 'ann', gates: ['work.done.change'], needs: 1 }); expect(at()).toBe('new'); expect(putTo(os.box, deed!)).toEqual(['mia'])
    expect((await yes(os, ann, 'ann', deed!)).status).toBe(403); expect((await counts(os, ann, 'ann', deed!)).status).toBe(403)
    expect((await yes(os, await came(os, 'bob'), 'bob', deed!)).status).toBe(403); expect(at()).toBe('new')
    expect((await yes(os, await came(os, 'mia'), 'mia', deed!)).status).toBe(200); expect(at()).toBe('done')
  })
  it('lets the owner act as before where the trade does not say so', async () => {
    const { os, ann, stage, at } = await trade()
    expect((await does(os, 'ann', ann, stage())).status).toBe(200); expect(at()).toBe('done'); expect(asks(os)).toEqual([])
  })
  it('holds the whole step when one of several sentences says so', async () => {
    const { os, ann, stage, at } = await trade(false)
    os.box.put('gate', { id: 'plain', on: 'row', table: 'work', does: 'change', who: 'owner', by: 'ann', at: 1 }); await os.box.settled()
    // Mia may say yes to the one and not to the other, so nobody can say yes to both.
    expect((await does(os, 'ann', ann, stage())).status).toBe(403)
    person(os, 'olga', { access: 'owner' }); await os.box.settled()
    expect((await does(os, 'ann', ann, (box) => { stage()(box); stage('b', 'new')(box); box.patch('row', 'work.b', { values: { ...box.one('row', 'work.b')!.values, job: 'Ship' } }) })).status).toBe(202)
    const [deed] = asks(os); expect(deed!.gates).toEqual(expect.arrayContaining(['plain', 'work.done.change'])); expect(os.box.one('row', 'work.b')!.values.job).toBe('Boat'); expect(putTo(os.box, deed!)).toEqual(['olga'])
    expect((await yes(os, await came(os, 'olga'), 'olga', deed!)).status).toBe(200); expect([at(), os.box.one('row', 'work.b')!.values.job]).toEqual(['done', 'Ship'])
  })
  it('lets nothing else through beside an answer: not a request taken back and done at once, nor something added to a yes', async () => {
    const { os, ann, stage, at } = await trade(false), { on, step } = trial(os.box, 'ann'); stage()(on); const own = step()
    expect((await does(os, 'ann', ann, stage())).status).toBe(202); const [deed] = asks(os)
    // Ann takes her own request back and does it in the same step.
    expect((await ann.put(edit('deed', deed!, { ...deed!, state: 'back', said: { by: 'ann', at: Date.now() } }), ...own)).status).not.toBe(200); expect(at()).toBe('new')
    // Mia says yes to Ann's, and puts one of her own beside it.
    const mia = await came(os, 'mia'), boat = os.box.one('row', 'work.b')!, waits = asks(os).at(-1)!
    expect((await yes(os, mia, 'mia', waits, [edit('row', boat, { ...boat, values: { ...boat.values, stage: 'done' } })])).status).not.toBe(200); expect(at('b')).toBe('new')
  })
  it('makes what was asked and nothing else: whoever says yes cannot change it on the way', async () => {
    const { os, ann, at } = await trade(false)
    expect((await does(os, 'ann', ann, (box) => { const row = box.one('row', 'work.a')!; box.patch('row', row.id, { values: { ...row.values, stage: 'done', job: 'Kite two' } }) })).status).toBe(202)
    const [deed] = asks(os), mia = await came(os, 'mia'), row = os.box.one('row', 'work.a')!
    const said = await mia.put(edit('row', row, { ...row, values: { ...row.values, stage: 'done', job: 'Something of Mia' } }), edit('deed', deed!, { ...deed!, state: 'done', said: { by: 'mia', at: Date.now() } }))
    expect(said.status).not.toBe(200); expect([at(), os.box.one('row', 'work.a')!.values.job]).toEqual(['new', 'Kite'])
  })
  it('counts an agent the owner directs as the owner, whoever its boss is', async () => {
    const { os, ann, at } = await trade(false)
    const ask = () => act(os.box, 'scout', 'put_rows', { table: 'Work', rows: [{ row: 'Kite', values: { Stage: 'Done' } }] })
    expect(ask().text).toMatch(/waits for somebody/); await os.box.settled(); let [deed] = asks(os)
    // Its deed was written by the agent's own hand here, so the server puts the sentence on it when somebody answers.
    expect((await yes(os, ann, 'ann', deed!)).status).toBe(202); [deed] = asks(os); expect(deed).toMatchObject({ by: 'scout', gates: ['work.done.change'], needs: 1 }); expect(at()).toBe('new')
    expect(putTo(os.box, deed!)).toEqual(['mia']); expect((await yes(os, ann, 'ann', deed!)).status).toBe(403)
    // Another boss since: Ann gave it the work, so it is still hers.
    os.box.patch('person', 'scout', { boss: 'mia' }); os.box.put('job', { id: 'j', agent: 'scout', title: 'x', by: 'ann', at: 1, state: 'running', steps: [], lines: [], cost: 0 }); os.box.patch('deed', deed!.id, { job: 'j' }); await os.box.settled()
    expect(putTo(os.box, os.box.one('deed', deed!.id)!)).toEqual([])
    // Asked under the work Ann gave, and agreed to by Ann before any sentence was on it: her yes is her own there too, and Bob's other work changes nothing.
    os.box.drop('deed', deed!.id); person(os, 'zoe', { roles: ['manager'] }); os.box.put('job', { id: 'k', agent: 'scout', title: 'y', by: 'zoe', at: 1, state: 'running', steps: [], lines: [], cost: 0 })
    os.box.put('deed', { ...deed!, id: 'e', gates: undefined, needs: undefined, state: 'asks', job: 'j' } as Deed); await os.box.settled()
    expect((await yes(os, ann, 'ann', os.box.one('deed', 'e')!)).status).toBe(202); expect(putTo(os.box, os.box.one('deed', 'e')!)).toEqual(['zoe'])
    expect(await yes(os, await came(os, 'zoe'), 'zoe', os.box.one('deed', 'e')!)).toMatchObject({ status: 200 }); expect(at()).toBe('done')
  })
  it('tells an owner who is alone to add a person, and leaves nothing that waits', async () => {
    const { os, ann, stage, at } = await trade(false, true)
    expect(await does(os, 'ann', ann, stage())).toMatchObject({ status: 403, why: expect.stringContaining('Add that person under People') })
    expect(asks(os)).toEqual([]); expect(at()).toBe('new')
    os.box.patch('house', 'house', { lang: 'vi' }); await os.box.settled(); expect((await does(os, 'ann', ann, stage())).why).toContain('Mọi người')
    // Whoever carries out what somebody else asked for needs no third person.
    const was = os.box.one('row', 'work.a')!, step = [edit('row', was, { ...was, values: { ...was.values, stage: 'done' } })]; expect(missingApprover(os.box, 'ann', step)).toBeTruthy()
    os.box.put('deed', { id: 'd', by: 'bob', at: 1, tool: 'step', told: '', state: 'asks', changes: step.map((one) => ({ ...one, by: 'bob' })), gates: ['work.done.change'] }); expect(missingApprover(os.box, 'ann', step)).toBeUndefined()
  })
  it('cannot be switched off, softened or taken away by whoever it binds', async () => {
    const { os, ann, stage, at } = await trade(false), gate = () => os.box.one('gate', 'work.done.change')!
    for (const next of [{ ...gate(), off: true }, { ...gate(), noSelf: undefined }, { ...gate(), table: 'other' }, null]) expect((await ann.put(edit('gate', gate(), next as Gate | null))).status, JSON.stringify(next)).toBe(202)
    // Nor in the same step as the act, nor by a file of settings without it.
    expect((await does(os, 'ann', ann, (box) => { box.patch('gate', gate().id, { off: true }); stage()(box) })).status).toBe(202)
    const { on, step } = trial(os.box, 'ann'); applySettings(on, settings()); expect(step().filter((one) => one.of === 'gate')).toEqual([])
    expect(gate()).toMatchObject({ noSelf: true }); expect(gate().off).toBeUndefined(); expect(at()).toBe('new')
  })
  it('puts it on the sentences of a business that was set up before, once the trade is applied again, and leaves the owner’s own switch', async () => {
    const { os, ann, stage } = await trade(); os.box.patch('gate', 'work.done.new', { off: true }); await os.box.settled()
    applySettings(os.box, settings()); expect(os.box.all('gate').some((one) => one.noSelf)).toBe(false)
    applySettings(os.box, settings(false)); await os.box.settled(); expect(os.box.all('gate').map((one) => [one.noSelf, one.off])).toEqual([[true, true], [true, undefined]])
    expect((await does(os, 'ann', ann, stage())).status).toBe(202)
  })
  it('holds a role somebody is given where the sentence about rights says so, and still lets the first other person in', async () => {
    const { os, ann } = await trade(false); os.box.put('gate', { id: 'who', on: 'rights', who: 'owner', approveBy: ['owner'], noSelf: true, by: 'ann', at: 1 }); await os.box.settled()
    const give = (id: string, part: Partial<Person>) => { const was = os.box.one('person', id)!; return ann.put(edit('person', was, { ...was, ...part })) }
    expect((await give('bob', { access: 'owner' })).status).toBe(200)
    expect((await give('cy', { roles: ['manager'] })).status).toBe(202); expect(os.box.one('person', 'cy')!.roles).toBeUndefined()
  })
})

describe('what goes back to a customer', () => {
  /** Cy wrote the sale and took its money. No sentence is written down. */
  async function sold(alone = false) {
    const os = await open(), currency = os.box.one('house', 'house')!.currency, at = 2, by = alone ? 'ann' : 'cy'
    const order = (id: string, state: Order['state']): Order => ({ id, number: 'O-' + id, who: 'Walk-in', currency, state, steps: [{ id: 's' + id, to: state, by, at }], by, at, lines: [{ id: id + '-1', words: 'Lamp', count: 2, price: 1000, tax: '0' }] })
    if (alone) for (const { id } of os.box.all('person')) if (id !== 'ann') os.box.drop('person', id)
    for (const [id, state] of [['sale', 'over'], ['open', 'confirmed']] as const) { os.box.put('order', order(id, state)); os.box.put('payment', { id: 'in-' + id, order: id, dir: 'in', way: 'cash', for: 'rest', amount: 2000, currency, by, at } satisfies Payment) }
    await os.box.settled(); return { os, ann: await came(os, 'ann') }
  }
  const REFUND = (box: Box) => pay(box, { order: 'sale', way: 'transfer', amount: 500, back: true, why: 'Scratched' })
  const ACTS: [string, (box: Box) => unknown, (os: Os) => boolean][] = [
    ['refund', REFUND, (os) => os.box.all('payment').some((one) => one.dir === 'back')],
    ['return', (box) => comeBack(box, 'sale', [{ line: 'sale-1', count: 1 }], { why: 'Broken' }), (os) => !!os.box.one('order', 'sale')!.back?.length],
    ['payment turned round', (box) => turnBack(box, 'in-sale', 'Wrong amount'), (os) => os.box.all('payment').some((one) => one.turns === 'in-sale')],
    ['paid order called off', (box) => bring(box, 'open', 'cancelled', 'Changed their mind'), (os) => os.box.one('order', 'open')!.state === 'cancelled'],
  ]
  for (const [name, run, made] of ACTS) it(`holds an owner’s own ${name} until a second person says yes, with no sentence written down`, async () => {
    const { os, ann } = await sold()
    expect((await does(os, 'ann', ann, run)).status).toBe(202)
    const [deed] = asks(os); expect(deed).toMatchObject({ by: 'ann', gates: [REVERSAL], needs: 1 }); expect(made(os)).toBe(false); expect(putTo(os.box, deed!)).toEqual(['olga', 'bob'])
    // Not her own yes, and not that of whoever wrote the sale and took the money.
    for (const who of ['ann', 'cy']) expect((await yes(os, await came(os, who), who, deed!)).status, who).toBe(403)
    expect(made(os)).toBe(false)
    expect(await yes(os, await came(os, 'olga'), 'olga', deed!)).toMatchObject({ status: 200 }); expect(made(os)).toBe(true); expect(asks(os)).toEqual([])
  })
  it('tells somebody who works alone to add a person, and makes and keeps nothing', async () => {
    const { os, ann } = await sold(true)
    for (const [name, run, made] of ACTS) { expect(await does(os, 'ann', ann, run), name).toMatchObject({ status: 403, why: expect.stringContaining('Add that person under People') }); expect(made(os)).toBe(false) }
    expect(asks(os)).toEqual([])
  })
  it('tells a shop where everybody has the shop’s number who counts as one person, and what to change', async () => {
    const { os, ann } = await sold(); for (const one of os.box.all('person')) if (!one.agent) os.box.patch('person', one.id, { phone: '0944 000 201' }); await os.box.settled()
    const said = await does(os, 'ann', ann, REFUND); expect(said).toMatchObject({ status: 403, why: expect.stringContaining('each person’s own phone and email under People') }); expect(said.why).toContain('bob'); expect(said.why).not.toContain('Add that person')
    os.box.patch('person', 'bob', { phone: '0944 000 202' }); await os.box.settled(); expect((await does(os, 'ann', ann, REFUND)).status).toBe(202)
  })
  it('is no way round for an owner through their own agent', async () => {
    const { os, ann } = await sold(); os.box.patch('person', 'scout', { boss: 'ann' }); await os.box.settled()
    const { on, step } = trial(os.box, 'scout'); REFUND(on); const deed: Deed = { id: 'd', by: 'scout', at: Date.now(), tool: 'take', told: 'x', state: 'asks', changes: step() }
    os.box.put('deed', deed); await os.box.settled()
    expect((await yes(os, ann, 'ann', deed)).status).toBe(202); expect(os.box.all('payment')).toHaveLength(2)
    const held = asks(os)[0]!; expect(held.gates).toEqual([REVERSAL]); expect((await yes(os, ann, 'ann', held)).status).toBe(403)
    expect((await yes(os, await came(os, 'olga'), 'olga', held)).status).toBe(200); expect(os.box.all('payment')).toHaveLength(3)
  })
  it('takes two logins of one person for one, and leaves a real second owner alone', async () => {
    const { os } = await sold(), back = [edit('payment', null, { id: newId(), order: 'sale', dir: 'back', way: 'cash', for: 'part', amount: 500, currency: 'GBP', by: 'ann', at: 3 } as Payment)], held = () => needsYes(os.box, 'ann', back, ['olga'])
    expect(held()).toBeNull()
    os.box.patch('person', 'ann', { email: 'ann@team.test' }); os.box.patch('person', 'olga', { email: 'ANN+shop@team.test ' }); expect(held()).toMatchObject({ gates: [REVERSAL], needs: 1 }); expect(putTo(os.box, { id: 'd', state: 'asks', by: 'ann', at: 1, tool: 'step', told: '', changes: back, gates: [REVERSAL], needs: 1 } as Deed)).not.toContain('olga')
    os.box.patch('person', 'olga', { email: 'olga@team.test', phone: '0944 000 201' }); os.box.patch('person', 'ann', { phone: '+84 944 000 201' }); expect(held()).toMatchObject({ needs: 1 })
    // A real second owner is asked, beside whoever else may answer: never only the staff.
    person(os, 'zoe', { access: 'owner' }); person(os, 'mia', {}); const asked = putTo(os.box, { id: 'd', state: 'asks', by: 'ann', at: 1, tool: 'step', told: '', changes: back, gates: [REVERSAL], needs: 1 } as Deed)
    expect(asked).toEqual(expect.arrayContaining(['zoe', 'mia'])); expect(asked).not.toContain('olga'); os.box.patch('person', 'zoe', { left: 1 })
    // No email and no phone says nothing about who somebody is.
    os.box.patch('person', 'ann', { phone: '' }); os.box.patch('person', 'olga', { phone: '', email: '' }); expect(held()).toBeNull()
    // Two different people have to say yes: one of them twice is one.
    os.box.put('gate', { id: 'two', on: 'refund', who: 'owner', two: true, by: 'ann', at: 1 }); person(os, 'olga2', { access: 'owner', email: 'olga@team.test' }); os.box.patch('person', 'olga', { email: 'olga@team.test' })
    expect(needsYes(os.box, 'bob', back, ['olga', 'olga2'])).toMatchObject({ needs: 1 })
  })

  it('counts whoever wants it under a sentence that asks two, and leaves what goes back over the counter to the till', async () => {
    const { os } = await sold(), one = (part: Partial<Payment>) => [edit('payment', null, { id: newId(), order: 'sale', dir: 'back', way: 'cash', for: 'part', amount: 500, currency: 'GBP', by: 'ann', at: 3, ...part } as Payment)]
    os.box.patch('house', 'house', { currency: 'GBP' })
    expect(needsYes(os.box, 'ann', one({}), ['ann'])).toEqual({ gates: [REVERSAL], needs: 1 }); expect(needsYes(os.box, 'ann', one({}), ['olga'])).toBeNull(); expect(needsYes(os.box, 'ann', one({}), ['cy'])).toMatchObject({ needs: 1 })
    expect(needsYes(os.box, 'ann', one({ drawer: 'till' }))).toBeNull()
    os.box.put('gate', { id: 'two', on: 'refund', who: 'owner', two: true, by: 'ann', at: 1 }); expect(needsYes(os.box, 'ann', one({}))).toEqual({ gates: ['two', REVERSAL], needs: 1 }); expect(needsYes(os.box, 'bob', one({}))).toMatchObject({ needs: 2 })
    // The same beside a sentence that lets nobody approve their own: that one takes somebody else, and the two are still two.
    os.box.put('gate', { id: 'own', on: 'refund', who: 'owner', noSelf: true, by: 'ann', at: 1 }); expect(needsYes(os.box, 'ann', one({ drawer: 'till' }))).toEqual({ gates: expect.arrayContaining(['two', 'own']), needs: 1 })
    // Over the counter: every bank transfer, and more cash than the shop lets one person give back, on one receipt together.
    os.box.drop('gate', 'two'); os.box.drop('gate', 'own'); os.box.patch('house', 'house', { currency: 'GBP', till: { backOver: 2000 } })
    const back = (part: Partial<Payment>, more: Partial<Payment>[] = []) => needsYes(os.box, 'ann', [part, ...more].flatMap((each) => one({ drawer: 'till', ...each })))
    const second = { gates: [REVERSAL], needs: 1 }
    expect(back({ amount: 2000 })).toBeNull(); expect(back({ amount: 2001 })).toEqual(second); expect(back({ way: 'transfer', amount: 1 })).toEqual(second)
    expect(back({ amount: 1500 }, [{ amount: 1500 }])).toEqual(second); expect(back({ amount: 9000 }, [{ amount: 8000, dir: 'in' }])).toBeNull()
    os.box.put('payment', { id: 'before', order: 'sale', dir: 'back', way: 'cash', for: 'part', amount: 1500, currency: 'GBP', by: 'ann', at: 2, drawer: 'till' }); expect(back({ amount: 600 })).toEqual(second)
    // Whoever sold it often gives it back too: over the counter anybody but whoever asks may say yes.
    expect(needsYes(os.box, 'ann', one({ drawer: 'till', way: 'transfer' }), ['cy'])).toBeNull()
    // Nobody else works here: it goes ahead, and is written down.
    for (const each of os.box.all('person')) if (each.id !== 'ann' && !each.agent) os.box.patch('person', each.id, { left: 5 })
    expect(back({ amount: 9000 })).toBeNull(); expect(aloneBack(os.box, 'ann', one({ drawer: 'till', way: 'transfer' }))).toHaveLength(1)
    // A sum that is no sum is for the order rules to refuse, in their own words.
    expect(() => missingApprover(os.box, 'ann', one({ amount: 1.5 }))).not.toThrow()
  })
})

describe('selling past the stock, in a file of settings', () => {
  const file = (sellZero?: boolean) => { const { packs: _, ...rest } = settings(); return { ...rest, business: { ...rest.business, kind: 'retail-shop', currency: 'GBP' }, packs: { vietnam: false, shop: true }, rules: { caps: {}, band: 1000, agreedPrices: 'downToCost', ...(sellZero === undefined ? {} : { sellZero }) } } }
  const allowed = (os: Os) => os.box.one('house', 'house')!.till?.selling?.sellZero
  it('stays as the owner has it when the file does not mention it', async () => {
    const os = await open(), house = os.box.one('house', 'house')!; os.box.me = 'ann'
    os.box.put('house', { ...house, till: { ...house.till, names: ['Front'], selling: { caps: {}, band: 1000, sellZero: false } } })
    applySettings(os.box, file()); expect(allowed(os)).toBe(false); expect(os.box.one('house', 'house')!.till!.names).toEqual(['Front'])
    applySettings(os.box, { ...file(), rules: { ...file().rules, band: 1200 } }); expect(allowed(os)).toBe(false); expect(os.box.one('house', 'house')!.till!.selling!.band).toBe(1200)
  })
  it('is what the file says when it does, and the usual where nobody ever said', async () => {
    const os = await open(); os.box.me = 'ann'; applySettings(os.box, file()); expect(allowed(os)).toBe(true)
    applySettings(os.box, file(false)); expect(allowed(os)).toBe(false); applySettings(os.box, file()); expect(allowed(os)).toBe(false)
  })
})
