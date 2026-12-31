import { expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import type { Row, Table } from '../workspace/src/base/model.ts'
import { contactIndex, keyValue } from '../workspace/src/customers/identity.ts'
import type { ContactKey } from '../workspace/src/customers/kinds.ts'
import { judge } from '../workspace/src/server/sight.ts'
import { whoHas } from '../workspace/src/customers/who.ts'

const base = { by: 'owner', at: 1234 }
const table: Table = { ...base, id: 'book', order: 1, name: 'Customers', one: 'Customer', icon: 'Users', views: [], fields: ['text', 'phone', 'email'].map(type => ({ id: type, name: type, type } as Table['fields'][number])) }
const row = (id: string, values: Row['values'] = {}, made = 1): Row => ({ ...base, id, order: made, made, table: table.id, values: { text: 'Same', ...values } })
function setup(rows = [row('a'), row('b')]) {
  const data = bare({ name: 'Shop', currency: 'VND' }, { id: 'owner', name: 'Owner' })
  const box = new Box({ read: async () => ({}), write: async () => {} }, { ...data, table: [table], row: rows })
  box.me = base.by
  return box
}
const key = (row: string, value: string, kind: ContactKey['kind'] = 'fb_psid'): ContactKey => ({ ...base, id: row + kind, row, kind, value, source: 'manual' })
it('keeps a page-scoped account unique even when a second seller tries to claim it', () => {
  const box = setup(), allowed = (now: ContactKey) => judge(box, box.me, { of: 'contactKey', was: null, now })
  expect(allowed(key('a', '11:99'))).toBe(true)
  box.put('contactKey', key('a', '11:99'))
  expect(allowed(key('b', '11:99'))).not.toBe(true)
  expect(allowed(key('b', '22:99'))).toBe(true)
  expect(allowed(key('b', '99'))).not.toBe(true)
  expect(allowed(key('missing', '22:99'))).not.toBe(true)
  expect(allowed({ ...key('b', '22:99'), by: 'other' })).not.toBe(true)
  expect(contactIndex(box).lookup('11:99')).toEqual(['a'])
  expect(contactIndex(box).lookup('99')).toEqual([])
})
it('validates account formats and keeps phone identities canonical', () => {
  const box = setup()
  expect(keyValue(box, 'fb_psid', 'https://example.org/123')).toBe('')
  expect(keyValue(box, 'market_buyer', 'shopee:Ab-01')).toBe('SHOPEE:Ab-01')
  expect(keyValue(box, 'market_buyer', 'OTHER:1')).toBe('')
  expect(keyValue(box, 'tiktok_id', '@123')).toBe('')
  expect(keyValue(box, 'tiktok_id', '123')).toBe('123')
  expect(keyValue(box, 'phone', '0900000111 / 0900000222')).toBe('')
  expect(keyValue(box, 'phone', '０９０００００１１１')).toBe('+84900000111')
})
it('groups all exact holders oldest first, including alternate lines, never names, short fragments or inactive rows', () => {
  const box = setup([row('b', { phone: '09000001110900000222', email: 'A@example.org' }, 2), row('a', { phone: '+84 900.000.222', email: ' a@EXAMPLE.ORG ' }), row('c', { phone: '90000222', email: 'ba@example.org' }, 3), { ...row('d', { phone: '0900000222' }), bin: 1 }])
  box.put('contactKey', key('c', '+84900000222', 'phone'))
  const index = contactIndex(box)
  expect(index.doubles()).toEqual([{ kind: 'phone', value: '+84900000222', ids: ['a', 'b', 'c'] }, { kind: 'email', value: 'a@example.org', ids: ['a', 'b'] }])
  expect(index.lookup('0084900000222')).toEqual(['a', 'b', 'c'])
  expect(index.lookup('Same')).toEqual([])
  expect(whoHas(box, '0900000222')).toBeUndefined()
  expect(whoHas(box, '0900000111')?.id).toBe('b')
})

import { join, split, wrongCustomerJoin } from '../workspace/src/customers/join.ts'
import { needsYes } from '../workspace/src/yes/gate.ts'
import { newOrder } from '../workspace/src/order-rules/new.ts'
it('restores main contacts, tags, account keys, first touch, shared links and referrals on a safe split', () => {
  const box = setup([row('a', { tags: ['top'] }), { ...row('b', { tags: ['top', 'web'] }), came: { first: { at: 1, source: 'web' } } }, row('c', { related: ['a', 'b'] })])
  const fields: Table['fields'] = [...table.fields, { id: 'tags', name: 'Tags', type: 'choices' }, { id: 'related', name: 'Related', type: 'link', to: table.id }]
  const book = box.put('table', { ...table, fields }), page = (id: string) => box.one('row', id)!
  for (const id of ['a', 'b', 'c']) box.put('buyer', { ...base, id, code: id, people: [{ id, name: id, yes: 1, main: true }], ...(id !== 'b' ? { sent: [{ ...base, id, row: 'b' }] } : { is: 'firm', places: [{ id, kind: 'site', name: id, place: 'Site' }] }) })
  box.put('contactKey', key('b', '11:99'))
  const before = structuredClone(box.all('buyer'))
  expect(join(box, book, page('a'), page('b'))).toBe(true)
  expect(box.one('buyer', 'a')?.people?.map(one => one.main)).toEqual([true, undefined])
  expect(box.one('buyer', 'c')?.sent?.[0]?.row).toBe('a')
  expect(box.one('buyer', 'a')?.sent?.[0]?.row).toBeUndefined()
  expect(page('a').values.tags).toEqual(['top', 'web'])
  expect(page('a').came).toEqual(page('b').came)
  expect(contactIndex(box).lookup('11:99')).toEqual(['a'])
  expect(split(box, page('b'))).toBe(true)
  expect(box.all('buyer')).toEqual(before)
  expect(page('a').values.tags).toEqual(['top'])
  expect(page('a').came).toBeUndefined()
  expect(page('c').values.related).toEqual(['a', 'b'])
  expect(contactIndex(box).lookup('11:99')).toEqual(['b'])
})
it('requires the outer join to be undone first and rejects replaying a split', () => {
  const box = setup([row('a'), row('b'), row('c')]), page = (id: string) => box.one('row', id)!
  join(box, table, page('a'), page('b'))
  const inside = page('b')
  join(box, table, page('c'), page('a'))
  expect(split(box, inside)).toBe(false)
  expect(split(box, page('a'))).toBe(true)
  expect(split(box, inside)).toBe(true)
  expect(split(box, inside)).toBe(false)
})
it('checks both versions and refuses omitted business records, concurrent joins and self-approval', () => {
  const box = setup(), preview = setup()
  join(preview, table, preview.one('row', 'a')!, preview.one('row', 'b')!)
  const changes = preview.changes
  expect(wrongCustomerJoin(box, 'owner', changes)).toBeUndefined()
  box.patch('row', 'a', { at: 9 })
  expect(wrongCustomerJoin(box, 'owner', changes)).toBeTruthy()
  box.patch('row', 'a', { at: base.at })
  box.put('order', newOrder(box, { id: 'sale', row: 'b', who: 'b' }))
  expect(wrongCustomerJoin(box, 'owner', changes)).toBeTruthy()
  expect(needsYes(box, 'owner', changes, ['owner'])).toEqual({ gates: ['joins'], needs: 1 })
  box.put('deed', { ...base, id: 'asked', state: 'asks', tool: 'step', told: '', gates: ['joins'], changes })
  expect(join(box, table, box.one('row', 'a')!, box.one('row', 'b')!)).toBe(false)
})

import { everyDue } from '../workspace/src/calls/who.ts'
import { owed } from '../workspace/src/inbox/owe.ts'
import { dayKey } from '../workspace/src/fields/values.ts'
const day = 86_400_000, today = Date.UTC(2026, 8, 16, 12)
const lead = (id: string, days: number) => row(id, { phone: '+44 20 7946 0123' }, today - days * day)
it('orders callbacks first, then newest leads, pending orders, follow-up, interest, retry and win-back', () => {
  const box = setup(['old','fresh','back','pending','after','interest','retry','win','future','lost'].map(id => lead(id, id === 'fresh' ? .1 : 3)))
  for (const [id, days] of [['pending', 2], ['after', 5], ['win', 90]] as const) box.put('order', newOrder(box, { id, row: id, who: id, state: id === 'pending' ? 'confirmed' : 'over', at: today - days * day, steps: [] }))
  for (const id of ['back','interest','retry','future','lost']) box.put('call', { ...base, id, name: id, to: id, at: today - 5 * day, how: id === 'retry' ? 'missed' : 'spoke', why: 'fresh', ...(id === 'back' || id === 'future' ? { again: dayKey(today + (id === 'back' ? -1 : 1) * day) } : {}), ...(id === 'interest' || id === 'future' ? { stage: 'talking/see' as const } : id === 'lost' ? { stage: 'no/wrong' as const } : {}) })
  expect(everyDue(box, today).map(one => [one.id, one.why])).toEqual([['back','again'],['fresh','fresh'],['old','fresh'],['pending','pending'],['after','after'],['interest','interested'],['retry','retry'],['win','winBack']])
  box.put('call', { ...base, id: 'done', name: 'after', to: 'after', at: today, how: 'spoke', why: 'after' })
  expect(everyDue(box, today).some(one => one.id === 'after')).toBe(false)
})
it('waits a full day before retrying a lead and stops after three missed calls', () => {
  const box = setup([lead('a', 4)])
  for (let i = 1; i <= 3; i++) {
    const at = today - (3 - i) * day
    box.put('call', { ...base, id: String(i), name: 'A', to: 'a', at, how: 'missed', why: 'retry' })
    expect(everyDue(box, at + day - 1)).toHaveLength(0)
    expect(everyDue(box, at + day)).toHaveLength(i < 3 ? 1 : 0)
  }
})
it('collapses only linked waits across distinct inboxes, keeping their first start and all assignees', () => {
  const box = setup()
  for (const [i, wire] of (['web','email','web','email'] as const).entries()) box.put('thread', { id: String(i), wire, state: 'open', ...(i < 3 ? { row: 'a' } : {}), whose: String(i), who: { name: 'A' }, read: {}, made: 1, at: 1, since: today - day + i })
  const waits = owed(box, today)
  expect(waits).toHaveLength(3)
  expect(waits[0]?.since).toBe(today - day)
  expect(waits[0]?.threads?.map(t => t.whose)).toEqual(['0','1'])
})

import { netSpend, reviewTiers, standing, validPlan } from '../workspace/src/customers/tiers.ts'
import type { TierPlan } from '../workspace/src/customers/kinds.ts'
import { newLine } from '../workspace/src/order-rules/new.ts'
const plan: TierPlan = { ...base, id: 'tiers', currency: 'VND', months: 12, reviewMonth: 1, days: 7, policy: 'annual', levels: [
  { id: 'member', name: 'Member', min: 0 }, { id: 'silver', name: 'Silver', min: 500 }, { id: 'top', name: 'Best clients', min: 2000 },
] }
it('upgrades immediately, keeps spend current while holding rank, and lowers during review only', () => {
  const base = standing(plan, 'a', 0, '2026-03-01'), top = standing(plan, 'a', 2000, '2026-03-15', base)
  const held = standing(plan, 'a', 1400, '2026-04-20', top)
  expect(held).toMatchObject({ level: 'top', checked: '2026-04-20', spend: 1400, since: '2026-03-15' })
  const lower = standing(plan, 'a', 1400, '2027-01-02', held)
  expect(lower.level).toBe('silver')
  expect(lower.history.map(one => one.direction)).toEqual(['first', 'up', 'down'])
  expect(standing(plan, 'a', 1400, '2027-01-08', held).level).toBe('top')
  expect(standing({ ...plan, policy: 'immediate' }, 'a', 1400, '2026-04-20', top).level).toBe('silver')
})
it('uses paid net sales and slip dates even for older orders and zero-point sales, once per review', () => {
  const box = setup(), line = newLine({ id: 'line', count: 2, words: 'Goods', price: 1000 })
  box.put('tierPlan', plan)
  for (const id of ['paid', 'old', 'free', 'due']) {
    const at = id === 'old' ? Date.UTC(2025, 8, 16, 12) : today
    const order = newOrder(box, { id, row: 'a', state: 'over', at, steps: [], lines: [line], off: { cents: id === 'free' ? 2000 : 200 } })
    if (id === 'old' || id === 'free') order.back = [{ ...base, at: today, id: 'return', lines: [{ line: 'line', count: 1 }] }]
    box.put('order', order)
    if (id === 'paid' || id === 'old') box.put('payment', { ...base, id, order: id, amount: 1800, dir: 'in', way: 'transfer', currency: 'VND', for: 'rest' })
  }
  expect(netSpend(box, plan, '2026-09-16').get('a')).toBe(900)
  expect(reviewTiers(box, today)).toBe(2)
  expect(box.one('memberTier', 'a')).toMatchObject({ level: 'silver', spend: 900 })
  expect(reviewTiers(box, today)).toBe(0)
  expect(box.one('memberTier', 'a')!.history).toHaveLength(1)
  expect(judge(box, box.me, { of: 'memberTier', was: null, now: box.one('memberTier', 'a')! })).toBe('server')
})
it('checks whole thresholds, ordered levels, review windows and owner permissions', () => {
  const box = setup()
  expect(validPlan(plan)).toBe(true)
  expect(validPlan({ ...plan, days: 29 })).toBe(false)
  expect(validPlan({ ...plan, levels: [...plan.levels].reverse() })).toBe(false)
  expect(validPlan({ ...plan, levels: [...plan.levels, { id: 'x', name: 'X', min: 2100.1 }] })).toBe(false)
  box.put('person', { ...box.one('person', box.me)!, id: 'staff', access: 'member' })
  expect(judge(box, 'staff', { of: 'tierPlan', was: null, now: plan })).toBe('owner')
})

import { applyBook, previewBook } from '../workspace/src/customers/import.ts'
import { checkEntry } from '../workspace/src/customers/intake.ts'
import { addBuyer } from '../workspace/src/customers/who.ts'
it('finds the header through row 30 and skips every repeated phone, including the first occurrence', () => {
  const box = setup()
  const rows = [['Name', 'Phone'], ['One', '0900000111'], ['Two', '0900000222'], ['Three', 'bad'], ['Four', '+84 900 000 111']]
  const preview = previewBook(box, rows)!
  expect(preview.map(item => item.line)).toEqual([2, 5, 4, 3])
  expect(preview[0]?.duplicate).toEqual([2, 5])
  expect(box.all('row')).toHaveLength(2)
  expect(applyBook(box, rows, preview)).toBe(1)
  expect(applyBook(box, rows, preview)).toBeUndefined()
  expect(box.all('row')).toHaveLength(3)
  expect(previewBook(box, [...Array<string[]>(29).fill([]), ...rows])).toBeDefined()
  expect(previewBook(box, [...Array<string[]>(30).fill([]), ...rows])).toBeUndefined()
})
it('preserves stored contact and attribution, rejects conflicts, and never writes a purchased stage', () => {
  const box = setup([{ ...row('a', { phone: '0900000111' }), came: { first: { source: 'paper', at: 1 } } }, row('b', { phone: '0900000222' })])
  box.put('buyer', { id: 'a', code: 'C1', ...base })
  const cells = [['Name', 'Phone', 'Code', 'Source', 'Stage'], ['Changed', '+84900000111', 'C1', 'social', 'bought'], ['Other', '0900000222', 'C1', '', '']]
  const preview = previewBook(box, cells)!
  expect(preview[0]?.issue).toBe('conflict')
  expect(preview[1]?.warnings).toEqual(['keptName', 'keptPhone', 'keptSource', 'derived'])
  expect(applyBook(box, cells, preview)).toBe(0)
  expect(box.one('row', 'a')).toMatchObject({ values: { text: 'Same', phone: '0900000111' }, came: { first: { source: 'paper' } } })
  expect(box.all('call')).toHaveLength(0)
})
it('logs a new manual stage once, rechecks the preview, and blocks seller imports and missing sources', () => {
  const box = setup([row('a', { phone: '0900000111' })])
  const cells = [['Name', 'Phone', 'Stage'], ['Same', '0900000111', 'talking/see']]
  expect(applyBook(box, cells, previewBook(box, cells)!)).toBe(1)
  expect(applyBook(box, cells, previewBook(box, cells)!)).toBe(0)
  expect(box.all('call')).toHaveLength(1)
  box.put('person', { ...box.one('person', box.me)!, id: 'staff', access: 'member' })
  box.me = 'staff'
  expect(previewBook(box, cells)).toBeUndefined()
  expect(addBuyer(box, { name: 'New' })).toBeUndefined()
  expect(checkEntry(box, 'staff', null, { ...row('new'), intake: { seller: 'staff' } })).toMatch(/Pick how/)
  expect(checkEntry(box, 'staff', null, { ...row('new'), intake: { file: 'batch' } })).toBeTruthy()
  expect(addBuyer(box, { name: 'New', source: 'friend' })).toMatchObject({ intake: { seller: 'staff' }, came: { first: { source: 'friend' } } })
})
it('skips two changes to the same holder and duplicate email addresses on new rows', () => {
  const box = setup([row('a', { phone: '0900000111 / 0900000222' })])
  const cells = [['Name', 'Phone', 'Email'], ['One', '0900000111'], ['Two', '0900000222'], ['Three', '0900000333', 'A@example.org'], ['Four', '0900000444', 'a@example.org']]
  const rows = previewBook(box, cells)!
  expect(rows.map(r => r.duplicate)).toEqual([[2, 3], [2, 3], [4, 5], [4, 5]])
  expect(applyBook(box, cells, rows)).toBe(0)
  expect(box.all('row')).toHaveLength(1)
})
it('matches the selected customer table and refuses to redirect a preview if that table disappears', () => {
  const box = setup()
  box.put('table', { ...table, id: 'other', order: 2 })
  box.put('row', { ...row('second', { phone: '0900000111' }), table: 'other' })
  const data = [['Name', 'Phone'], ['New', '0900000111']]
  expect(previewBook(box, data)?.[0]?.state).toBe('fresh')
  const rows = previewBook(box, data, 'other')!
  expect(rows[0]?.state).toBe('match')
  box.drop('table', 'other')
  expect(applyBook(box, data, rows, 'other')).toBeUndefined()
})
it('requires a source even if a seller omits the intake record and assigns leads without a person column', () => {
  const box = setup()
  box.put('role', { ...base, id: 'sell', name: 'Sales', icon: 'Users', order: 1, opens: ['customers'], parts: { customers: { sees: 'own', add: true } }, tables: {} })
  box.put('person', { ...box.one('person', box.me)!, id: 'rep', access: 'member', roles: ['sell'] })
  box.me = 'rep'
  expect(checkEntry(box, 'rep', null, row('new'))).toMatch(/Pick how/)
  const made = addBuyer(box, { name: 'New', phone: '+44 20 7946 0124', source: 'friend' })!
  expect(everyDue(box).find(item => item.id === made.id)?.whose).toBe('rep')
})
it('can call a customer who only supplied a linked number and keeps other sellers’ pages separate', () => {
  const box = setup([row('a', {}, today - day), row('b')])
  box.put('contactKey', key('a', '+442079460123', 'phone'))
  expect(everyDue(box, today)[0]).toMatchObject({ id: 'a', phone: '+442079460123' })
  box.put('person', { ...box.one('person', box.me)!, id: 'rep', access: 'member' })
  box.me = 'rep'
  box.patch('row', 'b', { intake: { seller: 'owner' } })
  expect(join(box, table, box.one('row', 'a')!, box.one('row', 'b')!)).toBe(false)
})
