// The page of a customer whose work is agreed by the month: what it says, what it never says, and asking there for something new.
import { beforeEach, expect, it } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, House, Monthly, MonthlyTerm, Person, Row, Shift, Table, Week } from '../workspace/src/base/model.ts'
import { answer, type Form } from '../workspace/src/outside/answer.ts'
import type { Ctx } from '../workspace/src/outside/draw.ts'
import { MOST_WAITING } from '../workspace/src/outside/retainer.ts'
import { newAsk } from '../workspace/src/retainer/acts.ts'

beforeEach(() => { setLocale('en') })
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
const KEY = 'k'.repeat(24), ctx = (of: Box, more: Partial<Ctx> = {}): Ctx => ({ box: of, now: NOW, key: KEY, zone: 'UTC', href: (to) => `/o/${to}`, pic: (ref) => ref, file: (id) => `/f/${id}`, known: () => false, slow: () => false, ...more })
const sent = (values: Record<string, string>): Form => ({ values: Object.fromEntries(Object.entries(values).map(([name, value]) => [name, [value]])), files: {} })
const worked = { shift: [shift('film', 'mo', '2026-12-08', 6), shift('call', 'mo', '2026-12-09', 2)], week: [week('mo', '2026-12-07')] }
const theirs = (more: Partial<Monthly> = {}, held: Held = {}) => box({ ...worked, deal: [deal({ open: true, crew: { mo: 7 }, ...more })], ...held }), page = (of: Box, more: Partial<Ctx> = {}) => answer(ctx(of, more), [KEY], {})
const ask = (of: Box, values: Record<string, string>, more: Partial<Ctx> = {}) => answer(ctx(of, more), [KEY, 'ask'], {}, sent(values))

it('is shut until somebody opens it', () => { expect(page(box({ ...worked, deal: [deal()] })).status).toBe(404); expect(page(theirs()).status ?? 200).toBe(200) })
it('says what is left and what is under way, and never the price, who works or what we left out and why', () => {
  const html = page(theirs({ aside: [{ item: 'shift/call', why: 'Our own mistake', by: 'lea', at: 0 }] as unknown as Monthly['aside'] })).html
  expect(html).toContain('14 h left'); expect(html).toContain('New website')
  for (const never of ['Our own mistake', '£1,000', '100000', '>mo<', 'needs a yes']) expect(html).not.toContain(never)
})
it('says before it is asked what it would use up', () => {
  const html = page(theirs()).html; expect(html).toContain('leaves 11 h'); expect(html).toContain('we tell you before we begin')
  const full = page(theirs({ terms: [term({ many: 480 })] })).html; expect(full).toContain('0 h left'); expect(full).toContain('1 h more than agreed, we ask you first')
  expect(page(theirs({ terms: [term({ many: 480, more: 6_500 })] })).html).toContain('8 h more than agreed, £520')
})
it('writes a wish down once it says something, and tells whoever leads', () => {
  const of = theirs(); expect(ask(of, { words: ' ', many: '180' }).status).toBe(422); expect(of.one('deal', 'd')!.asks).toEqual([])
  const said = ask(of, { words: 'A film <b>of us</b>', many: '180' }); expect(said.status ?? 200).toBe(200); expect(said.html).toContain('We have it'); expect(said.html).toContain('&lt;b&gt;'); expect(of.one('deal', 'd')!.asks).toMatchObject([{ words: 'A film <b>of us</b>', many: 180 }]); expect(of.all('notice').some((each) => each.to === 'lea')).toBe(true)
  ask(of, { words: 'Something odd', many: '99999' }); expect(of.one('deal', 'd')!.asks.at(-1)!.many).toBeFalsy()
})
it('takes none from one of us, none after the end, and no heap of them', () => {
  const of = theirs(); expect(ask(of, { words: 'Ours', many: '0' }, { staff: true }).status).toBe(403)
  expect(ask(theirs({ ends: { day: '2026-12-01', why: 'Moved away', by: 'own', at: 0 } as Monthly['ends'] & object }), { words: 'Later', many: '0' }).status).toBe(409)
  const many = theirs({ asks: Array.from({ length: MOST_WAITING }, () => newAsk('One more', 0, '', NOW)) }); expect(ask(many, { words: 'Yet another', many: '0' }).status).toBe(409); expect(many.one('deal', 'd')!.asks).toHaveLength(MOST_WAITING)
  expect(page(theirs({ ends: { day: '2026-12-01', why: 'Moved away', by: 'own', at: 0 } as Monthly['ends'] & object })).html).not.toContain('Moved away')
})
