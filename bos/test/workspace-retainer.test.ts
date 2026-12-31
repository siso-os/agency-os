// Work agreed by the month: what a month has in it, what is left over, where it ends at this pace, what may be written, who has room, and what waits.
import { expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, House, Monthly, MonthlyTerm, Person, Row, Shift, Table, Week } from '../workspace/src/base/model.ts'
import { answerAsk, endOn, leaveOut, leadsDeal, newAsk, newTerms, open, readyMonth, sendMonth, takeIn, wrongDeal, wrongTerms, type Terms } from '../workspace/src/retainer/acts.ts'
import { agreedIn, countsIn, dueMonth, extraOf, markOf, monthAfter, paceOf, tallies, tallyOf, termOn } from '../workspace/src/retainer/deal.ts'
import { crewOf, fits, isFull, roomOf } from '../workspace/src/retainer/room.ts'
import { wordsIn } from '../workspace/src/retainer/say.ts'
import { askedOf, waitsOf } from '../workspace/src/retainer/waits.ts'
import { linesOf, underWay, workFor, type Work } from '../workspace/src/retainer/work.ts'

const NOW = Date.parse('2026-12-16T12:00:00Z'), at = (day: string, hour = 9) => Date.parse(`${day}T00:00:00Z`) + hour * 3_600_000
const person = (id: string, more: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: '', email: '', access: 'member', ...more })
const term = (more: Partial<MonthlyTerm> = {}): MonthlyTerm => ({ id: 't', from: '2026-10-01', unit: 'hours', many: 1200, cents: 100_000, rest: 'gone', notice: 30, by: 'own', at: 0, ...more })
const deal = (more: Partial<Monthly> = {}): Monthly => ({ id: 'd', who: 'Fern', row: 'fern', whose: 'lea', terms: [term()], aside: [], months: [], asks: [], key: 'k'.repeat(24), by: 'own', at: 0, ...more })
const table = (id: string, fields: Table['fields']): Table => ({ id, name: id, one: id, icon: '', order: 1, fields, views: [], by: 'own', at: 0 })
const row = (id: string, of: string, values: Row['values'], more: Partial<Row> = {}): Row => ({ id, table: of, order: 1, by: 'own', at: 0, made: 0, values, ...more }) as Row
const shift = (id: string, who: string, day: string, hours: number, more: Partial<Shift> = {}): Shift => ({ id, who, start: at(day), end: at(day, 9 + hours), on: 'site', ...more })
const week = (who: string, monday: string): Week => ({ id: `${who} ${monday}`, who, monday, state: 'yes', minutes: 0, at: 0, by: 'own' })
const box = (more: Held = {}) => new Box(memorySource(), {
  house: [{ id: 'house', name: 'H', look: 'plain', mode: 'light', currency: 'GBP', zone: 'UTC', lang: 'en', ground: '', places: [], me: 'own' } as House],
  person: [person('own', { access: 'owner' }), person('lea', { boss: 'own' }), person('mo', { boss: 'own' }), person('bot', { agent: true, boss: 'lea' })],
  table: [table('buyers', [{ id: 'name', name: 'Name', type: 'text' }, { id: 'mail', name: 'Mail', type: 'email' }]), table('tasks', [{ id: 'name', name: 'Task', type: 'text' }, { id: 'state', name: 'State', type: 'choice', options: [{ id: 'todo', label: 'To do', tone: 'neutral' }, { id: 'done', label: 'Done', tone: 'ok' }] }, { id: 'whose', name: 'Customer', type: 'link', to: 'buyers' }])],
  row: [row('fern', 'buyers', { name: 'Fern' }), row('site', 'tasks', { name: 'New website', state: 'todo', whose: ['fern'] }), row('logo', 'tasks', { name: 'Logo', state: 'done', whose: ['fern'] }, { done: at('2026-12-03') }), row('else', 'tasks', { name: 'Ours', state: 'done' }, { done: at('2026-12-03') })],
  deal: [deal()], ...more,
})
const piece = (id: string, day: string, many: number, is: Work['is'] = 'ok'): Work => ({ id: `shift/${id}`, of: 'shift', item: id, day, words: id, many, is, at: at(day) })

it('takes the terms that hold on a day, and counts a month in days when they change inside it', () => {
  const one = deal({ terms: [term(), term({ id: 'u', from: '2026-12-16', many: 2400, cents: 200_000 })] })
  expect(termOn(one, '2026-12-15').id).toBe('t'); expect(termOn(one, '2026-12-16').id).toBe('u'); expect(termOn(one, '2020-01-01').id).toBe('t')
  expect(agreedIn(one, '2026-11')).toMatchObject({ many: 1200, cents: 100_000, days: 30, of: 30 })
  expect(agreedIn(one, '2026-12')).toMatchObject({ many: Math.round(1200 * 15 / 31) + Math.round(2400 * 16 / 31), cents: Math.round(100_000 * 15 / 31) + Math.round(200_000 * 16 / 31), days: 31 })
  expect(agreedIn(deal({ terms: [term({ from: '2026-12-22' })] }), '2026-12')).toMatchObject({ many: Math.round(1200 * 10 / 31), days: 10 })
  expect(agreedIn(deal({ ends: { day: '2026-12-10', by: '', at: 0 } }), '2026-12').days).toBe(10); expect(agreedIn(deal({ ends: { day: '2026-12-10', by: '', at: 0 } }), '2027-01')).toMatchObject({ many: 0, cents: 0 })
  expect([monthAfter('2026-12'), monthAfter('2027-01', -1), monthAfter('2026-01', 25)]).toEqual(['2027-01', '2026-12', '2028-02'])
})
it('lets what is left go, carries it one month, or saves it up, and only by hours somebody agreed to', () => {
  const work = [piece('a', '2026-10-05', 200), piece('b', '2026-10-06', 400, 'waits'), piece('c', '2026-11-03', 1100)], came = (rest: MonthlyTerm['rest']) => tallies(deal({ terms: [term({ rest })] }), work, '2027-01').map((one) => one.came)
  expect(came('gone')).toEqual([0, 0, 0, 0])
  // 1000 stay of October. November uses those first and 100 of its own; what was left of October is gone after it.
  expect(came('once')).toEqual([0, 1000, 1100, 1200])
  expect(came('saved')).toEqual([0, 1000, 1100, 2300])
  expect(tallyOf(deal({ terms: [term({ rest: 'once' })] }), work, '2026-10')).toMatchObject({ ok: 200, waits: 400, used: 600, left: 600, over: 0 })
  expect(tallyOf(deal(), work, '2026-09')).toBeUndefined()
})
it('says where a month ends at this pace, before it is over', () => {
  // 12 working days until the 16th of December, 11 after it.
  const here = box(), say = (many: number, more: Partial<Work> = {}, one = deal()) => paceOf(here, one, tallyOf(one, [{ ...piece('a', '2026-12-02', many), ...more }], '2026-12')!, '2026-12-16')
  expect(say(600)).toMatchObject({ is: 'fits', ends: 1150, left: 50 })
  expect(say(720)).toMatchObject({ is: 'will', by: 180, ends: 1380, day: '2026-12-28' })
  expect(say(1260)).toEqual({ is: 'over', by: 60 })
  expect(say(720, { aside: 'ours' })).toMatchObject({ is: 'fits', ends: 0 })
  expect(paceOf(here, deal(), tallyOf(deal(), [], '2026-12')!, '2026-12-02')).toEqual({ is: 'early' })
  // A deal without any hours of its own divides by nothing; one that is only looked after counts nothing.
  expect(paceOf(here, deal(), { ...tallyOf(deal(), [], '2026-12')!, base: 0, had: 0 }, '2026-12-16')).toMatchObject({ is: 'fits', left: 0 })
  const care = deal({ terms: [term({ unit: 'care', many: 0 })] }); expect(say(0, {}, care)).toEqual({ is: 'none' }); expect(tallyOf(care, [piece('a', '2026-12-02', 5)], '2026-12')!.over).toBe(0)
  expect(markOf({ month: '2026-12' }, '2026-12-31')).toBe(1); expect(markOf({ month: '2026-12' }, '2026-11-30')).toBe(0)
  expect(extraOf({ unit: 'hours', more: 7_999 }, 100)).toBe(13_332); expect(extraOf({ unit: 'pieces', more: 500 }, 3)).toBe(1500); expect(extraOf({ unit: 'hours' }, 90)).toBe(0)
})
it('reads the work off hours, tasks and visits, and lets hours wait until their week is agreed', () => {
  const here = box({ shift: [shift('s1', 'mo', '2026-12-02', 3), shift('s2', 'mo', '2026-12-09', 2, { rest: 30 }), shift('s3', 'mo', '2026-12-09', 1, { on: 'else' }), shift('s4', 'mo', '2026-09-09', 1)], week: [week('mo', '2026-11-30')], day: [{ id: 'v', title: 'At their shop', start: at('2026-12-04'), end: at('2026-12-04', 11), people: ['mo'], tone: 'info', by: 'mo', row: 'fern' }, { id: 'w', title: 'Later', start: at('2026-12-20'), end: at('2026-12-20', 11), people: ['mo'], tone: 'info', by: 'mo', row: 'fern' }] })
  const work = workFor(here, deal(), 'hours', NOW)
  expect(work.map((one) => [one.id, one.many, one.is])).toEqual([['shift/s1', 180, 'ok'], ['row/logo', 0, 'ok'], ['day/v', 0, 'ok'], ['shift/s2', 90, 'waits']])
  expect(workFor(here, deal(), 'visits', NOW).filter((one) => one.many).map((one) => one.id)).toEqual(['day/v']); expect(workFor(here, deal(), 'pieces', NOW).filter((one) => one.many).map((one) => one.id)).toEqual(['row/logo'])
  expect(linesOf(work).find((one) => one.words === 'New website')).toMatchObject({ many: 270, waits: 90, who: ['mo'] })
  expect(underWay(here, deal()).map((one) => one.words)).toEqual(['New website'])
})
it('sends a month once, with the draft of its bill, and it stays as it was sent', () => {
  const here = box({ deal: [deal({ terms: [term({ more: 6_000, rest: 'once' })] })], shift: [shift('s1', 'mo', '2026-11-02', 12), shift('s2', 'mo', '2026-11-03', 10), shift('s3', 'mo', '2026-11-10', 2)], week: [week('mo', '2026-11-02')] }), words = { base: 'Agreed work', extra: '2 hours more' }
  const one = () => here.one('deal', 'd')!
  expect(readyMonth(here, one(), '2027-01', NOW)).toBe('early'); expect(readyMonth(here, one(), '2026-09', NOW)).toBe('early')
  // October went by without any hours, and stays for November.
  const ready = readyMonth(here, one(), '2026-11', NOW); expect(ready).toMatchObject({ waits: 120, early: false, figures: { base: 1200, came: 1200, used: 1320, over: 0, extra: 0, left: 1080, items: ['shift/s1', 'shift/s2'] } })
  if (typeof ready === 'string') throw new Error(ready)
  expect(sendMonth(here, 'd', '2026-11', { words, shown: { ...ready.figures, used: 1 } }, NOW)).toBe('moved'); expect(here.all('bill')).toHaveLength(0)
  expect(sendMonth(here, 'd', '2026-11', { words, note: ' Thank you ', shown: ready.figures }, NOW)).toMatchObject({ used: 1320, note: 'Thank you' })
  expect(here.all('bill')).toMatchObject([{ state: 'draft', way: 'in', who: 'Fern', row: 'fern', lines: [{ words: 'Agreed work', count: 1, price: 100_000 }] }]); expect(one().open).toBe(true)
  expect(sendMonth(here, 'd', '2026-11', { words }, NOW)).toBe('sent'); expect(sendMonth(here, 'd', '2026-10', { words }, NOW)).toBe('sent')
  // Two hours of November that were agreed to afterwards stand on December, and November is what it was.
  here.put('week', week('mo', '2026-11-09')); here.patch('shift', 's1', { end: at('2026-11-02', 10) })
  const work = workFor(here, one(), 'hours', NOW); expect(countsIn(one(), work.find((each) => each.item === 's3')!)).toBe('2026-12')
  expect(tallyOf(one(), work, '2026-11')).toMatchObject({ used: 1320, left: 1080 }); expect(tallyOf(one(), work, '2026-12')).toMatchObject({ ok: 120, came: 1080 })
  expect(leaveOut(here, 'd', 'shift/s1', 'Ours')).toBe('sent'); here.undo()
})
it('bills what was over where that was agreed, and only says it where it was not', () => {
  const words = { base: 'a', extra: 'b' }, make = (more?: number) => { const here = box({ deal: [deal({ terms: [term({ from: '2026-11-01', ...(more ? { more } : {}) })] })], shift: [shift('s1', 'mo', '2026-11-02', 12), shift('s2', 'mo', '2026-11-03', 10)], week: [week('mo', '2026-11-02')] }); sendMonth(here, 'd', '2026-11', { words }, NOW); return here.all('bill')[0]!.lines.map((one) => one.price) }
  expect(make(6_000)).toEqual([100_000, 12_000]); expect(make()).toEqual([100_000])
})
it('gives new terms from a day on, and never over what is over', () => {
  const here = box(), next = (more: Partial<Terms> = {}) => newTerms(here, 'd', { from: '2027-01-01', unit: 'hours', many: 600, cents: 5, rest: 'gone', notice: 0, ...more })
  expect(next({ from: '2026-10-01' })).toBe('past'); expect(next({ from: '2027-01-15', unit: 'pieces' })).toBe('unit'); expect(next({ many: 0 })).toBe('many'); expect(next({ cents: 1.5 })).toBe('money'); expect(next({ from: '2026-13-01' })).toBe('day'); expect(next()).toBeUndefined(); expect(next()).toBe('past')
  expect(here.one('deal', 'd')!.terms).toHaveLength(2); expect(wrongTerms({ ...term(), unit: 'care', many: 5 })).toBe('many')
  expect(endOn(here, 'd', '2026-09-01', 'x')).toBe('past'); expect(endOn(here, 'd', '2027-02-01', ' ')).toBe('why'); expect(endOn(here, 'd', '2027-02-01', 'They moved')).toBeUndefined()
})
it('begins one, and gives the tasks a place to say whose they are', () => {
  const here = box({ deal: [] }), tasks = here.one('table', 'tasks')!; here.put('table', { ...tasks, fields: tasks.fields.slice(0, 2) })
  const said = { who: 'Fern', whose: 'lea', from: '2026-12-01', unit: 'hours' as const, many: 60, cents: 1, rest: 'gone' as const, notice: 0 }
  expect(open(here, said)).toBe('who'); expect(open(here, { ...said, row: 'fern', until: '2026-11-01' })).toBe('day'); const made = open(here, { ...said, row: 'fern' }); expect(made).toMatchObject({ who: 'Fern', whose: 'lea' })
  expect(here.one('table', 'tasks')!.fields.at(-1)).toMatchObject({ type: 'link', to: 'buyers' })
})
it('makes a task of something new once somebody says yes', () => {
  const here = box({ deal: [deal({ asks: [newAsk('A sign for the door\nin green', 120, '', NOW)] })] }), id = here.one('deal', 'd')!.asks[0]!.id
  expect(answerAsk(here, 'd', id, false)).toBe('why'); expect(answerAsk(here, 'd', id, true)).toBeUndefined(); expect(answerAsk(here, 'd', id, true)).toBe('said')
  const made = here.one('row', here.one('deal', 'd')!.asks[0]!.row)!; expect(made.values).toMatchObject({ name: 'A sign for the door', whose: ['fern'] })
})
it('keeps a client ask pending instead of silently accepting when no task can be created', () => {
  const noTasks = box({ table: [table('buyers', [{ id: 'name', name: 'Name', type: 'text' }])], deal: [deal({ asks: [newAsk('Extra landing page', 60, '', NOW)] })] })
  const askId = noTasks.one('deal', 'd')!.asks[0]!.id
  expect(answerAsk(noTasks, 'd', askId, true)).toBe('tasks')
  expect(noTasks.one('deal', 'd')!.asks[0]!.said).toBeUndefined()
  expect(noTasks.one('deal', 'd')!.asks[0]!.row).toBeUndefined()
  // Declining still works without a task table.
  expect(answerAsk(noTasks, 'd', askId, false, 'Next quarter')).toBeUndefined()
  expect(noTasks.one('deal', 'd')!.asks[0]!.said?.yes).toBe(false)

  // Empty task table or binned customer also refuse without mutating, and retry succeeds once ready.
  const emptyTasks = box({ deal: [deal({ asks: [newAsk('New banner', 30, '', NOW)] })] })
  const emptyAsk = emptyTasks.one('deal', 'd')!.asks[0]!.id
  const origTasks = emptyTasks.one('table', 'tasks')!
  emptyTasks.put('table', { ...origTasks, fields: [] })
  expect(answerAsk(emptyTasks, 'd', emptyAsk, true)).toBe('tasks')
  expect(emptyTasks.one('deal', 'd')!.asks[0]!.said).toBeUndefined()
  emptyTasks.put('table', origTasks)
  emptyTasks.patch('row', 'fern', { bin: NOW })
  expect(answerAsk(emptyTasks, 'd', emptyAsk, true)).toBe('tasks')
  expect(emptyTasks.one('deal', 'd')!.asks[0]!.said).toBeUndefined()
  emptyTasks.patch('row', 'fern', { bin: undefined })
  expect(answerAsk(emptyTasks, 'd', emptyAsk, true)).toBeUndefined()
  expect(emptyTasks.one('row', emptyTasks.one('deal', 'd')!.asks[0]!.row)?.values).toMatchObject({ name: 'New banner', whose: ['fern'] })
})
it('leaves work out with a reason, and takes it back in', () => {
  const here = box({ shift: [shift('s1', 'mo', '2026-12-02', 3)] }), used = () => { const one = here.one('deal', 'd')!; return tallyOf(one, workFor(here, one, 'hours', NOW), '2026-12')!.used }
  expect(leaveOut(here, 'd', 'shift/s1', '')).toBe('why'); expect(used()).toBe(180); leaveOut(here, 'd', 'shift/s1', 'Our own mistake'); expect(used()).toBe(0); takeIn(here, 'd', 'shift/s1'); expect(used()).toBe(180); expect(here.one('deal', 'd')!.aside).toHaveLength(1)
})
it('is written only by whoever leads it, in their own name, and what is over stands', () => {
  const here = box({ shift: [shift('s1', 'mo', '2026-11-03', 3)], week: [week('mo', '2026-11-02')] }), was = here.one('deal', 'd')!, me = (id: string) => here.one('person', id)!, say = (now: Partial<Monthly> | null, who = 'lea') => wrongDeal(here, was, now && { ...was, ...now }, me(who), NOW)
  expect(leadsDeal(here, me('own'), was)).toBe(true); expect(leadsDeal(here, me('bot'), was)).toBe(true); expect(leadsDeal(here, me('mo'), was)).toBe(false)
  expect(say({ crew: { mo: 4 } })).toBeUndefined(); expect(say({ crew: { mo: 4 } }, 'mo')).toBe('lead'); expect(say({ crew: { mo: 4.5 } })).toBe('unfilled'); expect(say(null)).toBe('fixed')
  expect(say({ terms: [term({ cents: 1 })] })).toBe('fixed'); expect(say({ terms: [...was.terms, term({ id: 'n', from: '2027-01-01', by: 'own' })] })).toBe('name'); expect(say({ terms: [...was.terms, term({ id: 'n', from: '2027-01-01', by: 'lea' })] })).toBeUndefined()
  const ready = readyMonth(here, was, '2026-11', NOW); if (typeof ready === 'string') throw new Error(ready); const sent = { ...ready.figures, id: 'm', by: 'lea', at: NOW }
  expect(say({ months: [sent] })).toBeUndefined(); expect(say({ months: [{ ...sent, used: 60 }] })).toBe('recount'); expect(say({ months: [{ ...sent, cents: 1 }] })).toBe('recount'); expect(say({ months: [sent, { ...sent, id: 'n', month: '2026-12' }] })).toBe('fixed')
  expect(wrongDeal(here, null, deal({ id: 'e', by: 'mo', terms: [term({ by: 'mo' })] }), me('mo'), NOW)).toBeUndefined(); expect(wrongDeal(here, null, deal({ id: 'e' }), me('mo'), NOW)).toBe('lead')
})
it('knows who has room, in halves of days', () => {
  const here = box({ deal: [deal({ crew: { mo: 8 } })], leave: [{ id: 'l', who: 'mo', from: '2026-12-21', until: '2026-12-22', kind: 'holiday', state: 'yes', at: 0 }, { id: 'h', who: 'lea', from: '2026-12-14', until: '2026-12-14', half: 'pm', kind: 'other', state: 'yes', at: 0 }], day: [{ id: 'e', title: 'x', start: at('2026-12-16', 9), end: at('2026-12-16', 12), people: ['lea'], tone: 'info', by: 'lea' }, { id: 'f', title: 'short', start: at('2026-12-17', 9), end: at('2026-12-17', 10), people: ['lea'], tone: 'info', by: 'lea' }] })
  const lines = roomOf(here, NOW), of = (who: string) => lines.find((one) => one.who.id === who)!
  expect(of('mo').weeks.slice(0, 3).map((one) => one.free)).toEqual([2, -2, 2]); expect(of('lea').weeks[0]).toMatchObject({ monday: '2026-12-14', of: 10, off: 1, booked: 1, free: 8 }); expect(isFull(of('mo'))).toBe(true); expect(lines[0]!.who.id).toBe('mo'); expect(lines.some((one) => one.who.agent)).toBe(false)
  expect(fits(lines, 2).find((one) => one.who.id === 'mo')).toMatchObject({ monday: '2026-12-28', free: 2 }); expect(fits(lines, 9).map((one) => [one.who.id, one.monday])).toEqual([['own', '2026-12-14'], ['lea', '2026-12-21']]); expect(fits(lines, 9, '2026-12-16').map((one) => [one.who.id, one.monday])).toEqual([['lea', '2026-12-21'], ['own', '2026-12-21']]); expect(fits(lines, 11)).toEqual([])
  expect(crewOf(deal({ terms: [term({ many: 40 * 60 })] }), '2026-12-16')).toEqual({ lea: 2 })
})
it('says what waits, and for whom', () => {
  const quiet = box({ shift: [shift('s1', 'mo', '2026-12-02', 3)] }), kinds = (here: Box) => waitsOf(here, here.one('deal', 'd')!, NOW).map((one) => one.is)
  expect(kinds(quiet)).toEqual(['hours', 'month', 'quiet']); expect(dueMonth(quiet.one('deal', 'd')!, '2026-12-16')).toBe('2026-10')
  expect(kinds(box({ deal: [deal({ terms: [term({ from: '2026-12-01' })], ends: { day: '2027-02-14', by: 'own', at: 0 }, asks: [newAsk('x', 60, '', 5)] })] }))).toEqual(['ask', 'ends'])
  expect(kinds(box({ deal: [deal({ terms: [term({ from: '2026-12-01' })], ends: { day: '2027-02-15', by: 'own', at: 0 } })] }))).toEqual([])
  expect(askedOf(quiet, { whose: 'lea' })).toEqual(['lea']); expect(askedOf(quiet, { whose: 'gone' })).toEqual(['own'])
})

it('says bill and cancel the Vietnamese way, and leaves the English alone', () => {
  const vi = wordsIn('vi'), en = wordsIn('en')
  expect([vi.bill, vi.cancel, vi.billDraft, vi.noBill, vi.seeBill]).toEqual(['Hoá đơn', 'Huỷ', 'Đã tạo bản nháp hoá đơn {s}. Người phụ trách thu tiền sẽ gửi cho khách.', 'Không kèm hoá đơn.', 'Xem hoá đơn'])
  expect(en.cancel).toBe('Cancel')
  expect(Object.values(vi).join(' ')).not.toMatch(/hóa đơn|hủy/i)
})
