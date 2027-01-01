// Ask, without a model: the questions a business asks every day are known in both languages, answered from the same sums as their own pages, and for the
// one thing on the page or the whole shop as it was asked. What nobody can answer is never dressed up as an answer.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { aboutOf, meansThis } from '../workspace/src/ask/about.ts'
import { maybeVi } from '../workspace/src/ask/answer.ts'
import { ANSWERS } from '../workspace/src/ask/answers/all.ts'
import { scopeOf, Talk } from '../workspace/src/ask/talk.ts'
import { modulesFor } from '../workspace/src/all.tsx'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { foldVi } from '../workspace/src/base/fold.ts'
import { sum } from '../workspace/src/base/money-say.ts'
import type { Source } from '../workspace/src/base/model.ts'
import { debtors } from '../workspace/src/debts/owed.ts'
import { dayKey } from '../workspace/src/fields/values.ts'
import { shop } from '../workspace/src/sample/shop/open.ts'
import { asksStand, bringAsks } from '../workspace/src/asks-late.ts'
import { carry, planOf, turnsBack, undo } from '../workspace/src/ask/deed.ts'
import { readTalks, writeTalks } from '../workspace/src/ask/keep.ts'
import type { Change } from '../workspace/src/base/model.ts'
import { trial } from '../workspace/src/hands/trial.ts'
import { askAll, type Need } from '../workspace/src/needs.ts'

const near = { found: [], rows: new Set<string>() }
const known = (words: string, lang: 'en' | 'vi' = 'en') => ANSWERS.find((one) => one.is(foldVi(words.replace(/[?!.,;:"“”]+/g, ' ').replace(/[’`]/g, "'")), maybeVi(words, lang)))?.id

describe('a question is known however it is put', () => {
  it.each([
    ['owes', 'Who owes us money right now?'], ['owes', 'who still owes us?'], ['owes', 'Which invoices are overdue?'], ['owes', 'any unpaid invoices'], ['owes', 'who hasn’t paid yet'], ['owes', 'Which customers are late paying?'], ['owes', 'show me outstanding payments'], ['owes', 'how much are we owed'],
    ['owes', 'Ai đang nợ tiền mình?'], ['owes', 'khách nào chưa thanh toán?'], ['owes', 'Công nợ hiện tại thế nào'], ['owes', 'hoá đơn nào quá hạn'],
  ])('%s: %s', (id, words) => { expect(known(words)).toBe(id) })
  // What we owe is not what we are owed, and a word that only looks like it is no question about money.
  it.each(['Who do we owe money to?', 'which suppliers are overdue', 'Mình đang nợ nhà cung cấp nào?', 'Who is late today?', 'Is Ember Homes a good customer?'])('not owes: %s', (words) => { expect(known(words)).not.toBe('owes') })
})

describe('the sample shop', () => {
  let box: Box, source: Source, modules: ReturnType<typeof modulesFor>
  const today = dayKey(Date.now())
  beforeAll(async () => { source = memorySource(); box = await Box.open(source, () => shop({})); modules = modulesFor('en') })
  const ask = async (words: string, more: Partial<Parameters<Talk['ask']>[1]> = {}) => { const talk = new Talk(box); await talk.ask(words, { modules, near, ...more }); return talk.turns.at(-1)! }

  it('says who owes, with the same sums as Who owes', async () => {
    const all = debtors(box, today), currency = all[0]!.currency, whole = all.reduce((n, one) => n + one.owes, 0), late = all.reduce((n, one) => n + one.over, 0), turn = await ask('Who owes us money right now?')
    expect(turn).toMatchObject({ state: 'done', by: 'rows' })
    expect(turn.say).toContain(sum(whole, currency)); expect(turn.say).toContain(sum(late, currency))
    const [figure, rows] = turn.parts!
    expect(figure).toMatchObject({ is: 'figure', value: sum(whole, currency) })
    expect((figure as { split: { size: number }[] }).split.reduce((n, one) => n + one.size, 0)).toBe(whole)
    // Every row opens somebody who really owes that sum.
    for (const row of (rows as { rows: { id: string; value: string; href: string }[] }).rows) { const one = all.find((each) => each.id === row.id)!; expect(row.value).toBe(sum(one.owes, one.currency)); expect(row.href).toBe('#/debts/' + encodeURIComponent(one.id)) }
  })
  it('on an order, answers for the whole shop unless the words or the person say this customer', async () => {
    const pieces = debtors(box, today).flatMap((one) => one.pieces.map((piece) => ({ piece, one }))), late = pieces.filter(({ piece }) => piece.late && piece.of !== 'order'), order = box.all('order').find((one) => one.row === late[0]!.one.to)!, about = aboutOf(box, ['orders', order.id])!
    expect(about.customer!.key).toBe(late[0]!.one.to)
    expect(scopeOf('Which invoices are overdue?', about, 'en')).toBe('all'); expect(scopeOf('What does this customer owe us?', about, 'en')).toBe('this'); expect(scopeOf(`How much does ${about.name} owe?`, about, 'en')).toBe('this')
    const whole = await ask('Which invoices are overdue?', { about })
    expect(whole.scope).toBe('all'); expect(whole.say).toContain(`${late.length} invoice`); expect(whole.say).toContain(sum(late.reduce((n, { piece }) => n + piece.owes, 0), late[0]!.one.currency))
    const mine = late.filter(({ one }) => one.to === about.customer!.key), only = await ask('Which invoices are overdue?', { about, scope: 'this' })
    expect(only.scope).toBe('this'); expect(only.say).toContain(about.name)
    const rows = (only.parts![0] as { rows: { value: string }[] }).rows
    expect(rows.length).toBeGreaterThanOrEqual(mine.length); expect(rows.length).toBeLessThan(late.length)
  })
  it('the same question for the other one keeps its words and changes only the answer', async () => {
    const one = debtors(box, today).find((each) => each.row)!, about = aboutOf(box, ['customers', one.to])!, talk = new Talk(box)
    await talk.ask('Which invoices are overdue?', { modules, near, about }); const first = talk.turns[0]!
    await talk.widen(first, 'this', { modules, near })
    expect(talk.turns).toHaveLength(1); expect(talk.turns[0]).toMatchObject({ asked: first.asked, scope: 'this', state: 'done' }); expect(talk.turns[0]!.say).toContain(about.name)
  })
  it('says a page that is not theirs is not theirs, with no figure of it', async () => {
    const turn = await ask('Who owes us money?', { modules: modules.filter((one) => one.id !== 'debts') })
    expect(turn).toMatchObject({ state: 'shut', say: '' }); expect(turn.parts).toBeUndefined()
  })
  it('never lets a broken or an empty answer pass for one', async () => {
    const quiet = vi.spyOn(console, 'warn').mockImplementation(() => {})
    source.askRecords = async () => ({ answer: '  ', sources: [] }); expect((await ask('What should we call the new sofa?')).state).toBe('broke')
    source.askRecords = async () => { throw new Error('gone') }; expect((await ask('What should we call the new sofa?')).state).toBe('broke')
    delete source.askRecords; quiet.mockRestore()
    const turn = await ask('zxqv wvut?'); expect(turn).toMatchObject({ state: 'lost', say: '' })
  })
  it('stopped is stopped: what comes after it is not written down', async () => {
    let go = () => {}; const held = new Promise<void>((done) => { go = done }), talk = new Talk(box)
    source.ask = async function* () { yield 'The sofa '; await held; yield 'could be called Fern.' }
    const asked = talk.ask('What should we call the new sofa?', { modules, near }); await vi.waitFor(() => expect(talk.turns[0]!.state).toBe('saying'))
    talk.stop(); go(); await asked; delete source.ask
    expect(talk.turns[0]).toMatchObject({ state: 'stopped', say: 'The sofa ' })
  })
})
/** The ten questions of the brief, each a few ways round, and the ones that only look like them. */
describe('the ten questions are known in both languages', () => {
  it.each([
    ['sales', 'How did we do today vs last week?'], ['sales', 'how are sales this month'], ['sales', 'How much did we sell yesterday?'], ['late', 'What is late or blocked today?'], ['late', 'which orders are late'], ['late', 'anything stuck?'], ['low', "What's running low in stock?"], ['low', 'what do we need to order'],
    ['order', 'Where is order #1234?'], ['order', "Where is Dev Birch's order?"], ['order', 'has order W1530 shipped'], ['waiting', "Which customers haven't heard back?"], ['waiting', 'who is waiting for a reply'], ['margin', 'Did our profit move this month?'], ['margin', 'how is our margin'],
    ['shift', 'Who is on shift today?'], ['shift', 'who covers for Petra'], ['shift', 'who is working tomorrow'], ['needs', 'What changed while I was away?'], ['needs', 'what needs my yes'], ['needs', 'What should I do first?'], ['needs', 'Which of the 55 can wait?'], ['needs', 'What are my tasks today?'], ['togo', 'Which orders go out today?'], ['togo', 'show open orders'], ['sales', 'any new orders?'], ['weowe', 'What do we owe?'], ['weowe', 'which suppliers do we have to pay'], ['best', 'What sells best?'], ['best', 'who is our best customer'], ['money', 'How much money do we have?'], ['many-people', 'How many people work here?'], ['owes', 'show me unpaid orders'], ['margin', 'what did we spend last month'],
  ])('%s: %s', (id, words) => { expect(known(words)).toBe(id) })
  it.each([
    ['sales', 'Hôm nay bán thế nào so với tuần trước?'], ['late', 'Hôm nay có gì trễ không?'], ['low', 'Hàng nào sắp hết?'], ['order', 'Đơn W1530 tới đâu rồi?'], ['waiting', 'Khách nào chưa được trả lời?'], ['margin', 'Tháng này lợi nhuận thế nào?'], ['shift', 'Hôm nay ai đi làm?'], ['needs', 'Có gì mới không?'], ['needs', 'Tôi nên làm gì trước?'], ['needs', 'Hôm nay làm gì trước?'], ['needs', 'Việc nào gấp?'], ['waiting', 'Có tin nhắn nào chưa trả lời?'], ['margin', 'Tháng này lời bao nhiêu?'], ['shift', 'Hôm nay ai nghỉ?'], ['shift', 'Mai ai làm?'], ['needs', 'Hôm nay tôi có việc gì?'], ['togo', 'Đơn nào chưa giao?'], ['owes', 'Khách nào trễ tiền?'], ['late', 'Đơn nào trễ?'], ['margin', 'Tháng này lời hay lỗ?'], ['sales', 'Có đơn mới không?'], ['weowe', 'Mình đang nợ ai?'], ['owes', 'Ai đang nợ mình?'], ['best', 'Món nào bán chạy nhất?'], ['money', 'Còn bao nhiêu tiền trong quỹ?'], ['many-customers', 'Mình có bao nhiêu khách hàng?'],
  ])('vi %s: %s', (id, words) => { expect(known(words, 'vi')).toBe(id) })
  it.each(['How do I order more from a supplier?', 'How do we handle returns?', 'What should we call the new sofa?', 'Write a post about the blue vase', 'What should I do if something arrives broken?', 'Tôi nên làm gì khi hàng bị vỡ?', 'Hôm nay thời tiết thế nào?'])('nobody guesses: %s', (words) => { expect(known(words)).toBeUndefined() })
})
describe('a yes said here', () => {
  const start = async () => { const box = await Box.open(memorySource(), () => shop({})), modules = modulesFor('en'); await bringAsks(); askAll(box, modules); await vi.waitFor(() => expect(asksStand().is).toBe('here')); return { box, modules, ask: () => askAll(box, modules).yours } }
  /** Everything a yes could touch, as it stands in the book. */
  const book = (box: Box) => JSON.stringify((['bill', 'row', 'leave', 'week', 'payment', 'buy', 'offset', 'accord', 'case', 'pitch', 'copy', 'person'] as const).map((kind) => (box.all(kind) as { id: string }[]).map((one) => JSON.stringify(one)).sort()))
  const slim = (changes: readonly Change[]) => changes.filter((one) => !['notice', 'deed'].includes(one.of)).map((one) => `${one.of} ${one.was ? one.item : 'new'}`).sort()

  it('shows what it will do without doing it, does that and no more, and gives it back', async () => {
    const { box, modules, ask } = await start(), all = ask().filter((one) => one.yes && !one.yes.opens); let went = 0, refused = 0
    expect(all.length).toBeGreaterThan(20)
    for (const one of all) {
      const was = book(box), plan = (await planOf(box, modules, one.id))!; expect(book(box), one.title).toBe(was)
      expect(plan.rows.length + plan.lines.length, one.title).toBeGreaterThan(0); expect(JSON.stringify(plan.lines), one.title).not.toContain('…')
      const { on, step } = trial(box, box.me); await askAll(on, modules).yours.find((each) => each.id === one.id)!.yes!.run(); const shown = slim(step())
      const { end, laid } = await carry(box, modules, plan)
      if (end.is !== 'done') { refused += 1; expect(end, one.title).toEqual({ is: 'refused', why: plan.bars }); expect(laid).toEqual([]); expect(book(box), one.title).toBe(was); expect(ask().some((each) => each.id === one.id)).toBe(true); continue }
      went += 1; expect(plan.bars, one.title).toBeUndefined(); expect(slim(laid), one.title).toEqual(shown); expect(ask().some((each) => each.id === one.id), one.title).toBe(false)
      if (!turnsBack(laid)) continue
      const back = await undo(box, laid); if (back.is === 'back') expect(book(box), one.title).toBe(was); else expect(back.is, one.title).toBe('asks')
    }
    expect(went).toBeGreaterThan(20); expect(refused).toBeGreaterThan(0)
  })
  it('money and what is deleted have to be held, a task does not', async () => {
    const { box, modules, ask } = await start(), heavy = async (find: (one: Need) => boolean) => (await planOf(box, modules, ask().find((one) => one.yes && !one.yes.opens && find(one))!.id))!.heavy
    expect(await heavy((one) => /^Pay /.test(one.title))).toBe(true); expect(await heavy((one) => /^Take .* out of/.test(one.title))).toBe(true); expect(await heavy((one) => one.of === 'customers' && !!one.id.startsWith('accord'))).toBe(true); expect(await heavy((one) => !!one.task)).toBe(false)
  })
  it('what has changed since it was read is not done', async () => {
    const { box, modules, ask } = await start(), one = ask().find((each) => /^Pay .*4 /.test(each.title)) ?? ask().find((each) => /^Pay /.test(each.title) && !each.yes!.opens)!, plan = (await planOf(box, modules, one.id))!, bill = box.one('bill', one.id)!
    // Not on the bill, which nobody may rewrite once it is sent, but where somebody would really write it: on the supplier it pays.
    const supplier = box.one('row', bill.row!)!; box.patch('row', supplier.id, { values: { ...supplier.values, about: 'Do not pay this one: two were broken' } }); await box.settled(); expect(box.one('row', supplier.id)!.values.about).toContain('Do not pay'); const was = book(box)
    expect((await carry(box, modules, plan)).end).toEqual({ is: 'moved' }); expect(book(box)).toBe(was)
  })
  it('answered by somebody else meanwhile, it says so and does nothing', async () => {
    const { box, modules, ask } = await start(), one = ask().find((each) => !!each.task)!, plan = (await planOf(box, modules, one.id))!; one.yes!.run(); const was = book(box)
    expect((await carry(box, modules, plan)).end).toEqual({ is: 'before' }); expect(book(box)).toBe(was)
  })
  it('the conversation never says done before the book does, and one press is one yes', async () => {
    const { box, modules, ask } = await start(), talk = new Talk(box); await talk.ask('What needs my yes?', { modules, near })
    // Which payment stands first goes by the hour, and one of them may be one the house would refuse.
    let one: Need | undefined; for (const each of ask()) if (/^Pay /.test(each.title) && !each.yes!.opens && !(await planOf(box, modules, each.id))!.bars) { one = each; break }
    if (!one) throw new Error('no payment that may be agreed to')
    const id = one.id, turn = talk.turns[0]!, plan = (await planOf(box, modules, id))!, ends: (string | undefined)[] = [], off = talk.subscribe(() => { const did = talk.turns[0]!.did?.[id]; if (did) { ends.push(did.end?.is); if (did.end?.is === 'done') expect(ask().some((each) => each.id === id)).toBe(false) } })
    await Promise.all([talk.act(turn.id, plan, modules), talk.act(turn.id, plan, modules)]); expect(ends[0]).toBeUndefined(); expect(ends.at(-1)).toBe('done'); expect(ends.filter((is) => is === 'done')).toHaveLength(1)
    off(); await talk.unact(turn.id, id); expect(talk.turns[0]!.did![id]!.back).toEqual({ is: 'back' }); expect(ask().some((each) => each.id === id)).toBe(true)
  })
  it('keeps both a barred payment and an agree-able payment, plus day-1 standing bills, right after midnight on day 1', async () => {
    for (const now of [Date.UTC(2027, 0, 1, 0, 15), Date.UTC(2027, 7, 6, 12, 15)]) {
      vi.useFakeTimers({ now, toFake: ['Date'] })
      try {
        const box = await Box.open(memorySource(), () => shop({ now })), modules = modulesFor('en')
        await bringAsks(); askAll(box, modules); await vi.waitFor(() => expect(asksStand().is).toBe('here'))
        const pay = askAll(box, modules).yours.filter((each) => /^Pay /.test(each.title) && !each.yes?.opens)
        const plans = await Promise.all(pay.map((each) => planOf(box, modules, each.id)))
        expect(plans.some((plan) => !!plan?.bars)).toBe(true)
        expect(plans.some((plan) => !!plan && !plan.bars)).toBe(true)
        const month = new Date(now).toISOString().slice(0, 7)
        expect(box.all('bill').filter((one) => one.way === 'out' && one.state === 'paid' && one.paid === `${month}-01`).length).toBeGreaterThanOrEqual(3)
      } finally { vi.useRealTimers() }
    }
  })
})
describe('tomorrow', () => {
  const kept = new Map<string, string>()
  beforeAll(() => { vi.stubGlobal('localStorage', { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => { kept.set(key, value) }, removeItem: (key: string) => { kept.delete(key) } }); vi.stubGlobal('location', { search: '', hash: '' }) })
  afterAll(() => { vi.unstubAllGlobals() })
  it('goes on by itself in one sitting, is offered the next day, and is nobody else’s', async () => {
    const source = memorySource(), box = await Box.open(source, () => shop({})), modules = modulesFor('en'), talk = new Talk(box); await talk.ask('Who owes us money right now?', { modules, near }); const said = talk.turns[0]!.say
    expect(new Talk(box).turns.map((one) => one.say)).toEqual([said])
    vi.useFakeTimers({ now: Date.now() + 20 * 3_600_000, toFake: ['Date'] })
    try {
      const next = new Talk(box); expect(next.turns).toEqual([]); expect(next.before!.map((one) => one.asked)).toEqual(['Who owes us money right now?']); next.resume(); expect(next.turns[0]!.say).toBe(said)
      vi.setSystemTime(Date.now() + 15 * 86_400_000); expect(new Talk(box).before).toBeUndefined()
    } finally { vi.useRealTimers() }
    const me = box.me; box.me = box.all('person').find((one) => one.id !== me)!.id; expect(new Talk(box).before).toBeUndefined(); expect(new Talk(box).turns).toEqual([]); box.me = me
  })
  it('one that was cut off says it was stopped, and an unfinished yes says nothing', async () => {
    const box = await Box.open(memorySource(), () => shop({})), turn = { id: 't', asked: 'Hello?', at: Date.now(), say: 'The so', steps: [], found: [], scope: 'all' as const }
    writeTalks(box, [[{ ...turn, state: 'saying', did: { x: { plan: { id: 'x', title: 'Pay', href: '#', label: 'Yes', rows: [], lines: [], heavy: true, leaves: false, seal: '' }, at: 1 } } }]]); const [had] = readTalks(box)
    expect(had![0]).toMatchObject({ state: 'stopped', say: 'The so' }); expect(had![0]!.did).toBeUndefined()
  })
})
it('knows "this" from "this month"', () => {
  const about = { id: 'x', name: 'Dev Birch' }
  expect(meansThis('How much did we sell this month?', about)).toBe(false); expect(meansThis('Has Dev paid?', about)).toBe(true); expect(meansThis('khách này còn nợ không', about)).toBe(true)
})
