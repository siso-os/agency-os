// A ready role gives the same rights in every language: it goes by what a table and a column are, never by a word in their names. "Khách hàng" (customers) has the word for
// goods in it, "Số lượng" (how many) the one for wages. What nothing explains is left out, and the role says so.
import { describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import type { Field, Held, House, Kind, Role, Table } from '../workspace/src/base/model.ts'
import { beyond, chosen, draftOf, READY, type ReadyId } from '../workspace/src/roles/ready.ts'
import { hiddenOf, roleSays } from '../workspace/src/roles/say.ts'
import { tableLot } from '../workspace/src/roles/things.ts'
import { agencyOps } from '../workspace/src/sample/agency-ops.ts'
import { agency } from '../workspace/src/sample/agency/open.ts'
import { shop } from '../workspace/src/sample/shop/open.ts'
import { sample } from '../workspace/src/sample.ts'
import { sees } from '../workspace/src/server/sight.ts'

const NOW = Date.parse('2026-12-30T10:00:00Z'), of = (held: Held) => new Box({ read: async () => ({}), write: async () => {} }, held)
const whole = (box: Box, id: ReadyId, vi = false, more: Partial<Role> = {}): Role => ({ ...draftOf(box, id, vi), id: `r-${id}`, order: 1, by: 'ann', at: 1, ...more })

describe.each<[string, (house: Partial<House>) => Held | Promise<Held>]>([
  ['the shop', (house) => shop({ now: NOW, house })], ['Common', (house) => sample(house)], ['the agency', (house) => agency(house)], ['the agency with its own pages', (house) => agencyOps(house)],
])('%s, in English and in Vietnamese', (_, open) => {
  it('gives every ready role the same rights', async () => {
    const [en, vi] = [of(await open({ lang: 'en', currency: 'USD' })), of(await open({ lang: 'vi', currency: 'USD' }))]
    expect(vi.all('table').map((one) => one.id).sort()).toEqual(en.all('table').map((one) => one.id).sort())
    for (const id of READY) { const { name: _en, ...left } = draftOf(en, id, false), { name: _vi, ...right } = draftOf(vi, id, true); expect(right, id).toEqual(left) }
  })
  // They are off until a business asks for them. Once on, they are for the staff, so only the bookkeeper from outside goes without.
  it('opens Quests and Coach in every ready role for staff', async () => {
    const box = of(await open({ lang: 'en', currency: 'USD' }))
    for (const id of READY) expect(['quests', 'coach'].filter((page) => draftOf(box, id, false).opens.includes(page)), id).toEqual(id === 'books' ? [] : ['quests', 'coach'])
  })
})

const text = (id: string, name: string): Field => ({ id, name, type: 'text' }), number = (id: string, name: string): Field => ({ id, name, type: 'number' }), money = (id: string, name: string): Field => ({ id, name, type: 'money', currency: 'USD' })
const table = (id: string, name: string, fields: Field[], more: Partial<Table> = {}): Table => ({ id, name, one: name, icon: 'Table2', order: 1, by: 'ann', at: 1, fields: [text('name', 'Tên'), ...fields], views: [], ...more })
const GOODS = table('goods', 'Sản phẩm', [number('left', 'Còn'), number('low', 'Đặt khi còn'), number('weigh', 'Nặng'), number('cost', 'Giá vốn'), money('price', 'Giá bán'), money('landed', 'Về kho'), { id: 'from', name: 'Mua của', type: 'link', to: 'makers' }], { stock: { field: 'left', low: 'low', kg: 'weigh', cost: 'cost', from: 'from', moves: [{ id: 'm', table: 'taken', link: 'what', count: 'many' }] }, sell: { price: 'price' } })
const TABLES = [GOODS, table('taken', 'Đã lấy', [{ id: 'what', name: 'Món', type: 'link', to: 'goods' }, number('many', 'Số lượng')]), table('makers', 'Nhà cung cấp', [money('owed', 'Đang nợ')]), table('buyers', 'Khách hàng', [number('limit', 'Hạn mức'), number('days', 'Số ngày trả tiền'), number('rank', 'Lương'), money('worth', 'Đã mua')]), table('staff', 'Orders and parts', [number('pay', 'Salary')]), table('booked', 'Lịch hẹn', [{ ...text('when', 'Ngày'), type: 'date', hour: true }, number('long', 'Phút'), number('guests', 'Khách'), money('deposit', 'Cọc')], { views: [{ id: 'v', name: 'Ngày', kind: 'diary', tests: [], sort: [], hidden: [], date: 'when', until: 'long' }] })]
const box = of({ table: TABLES }), seen = (role: Role) => Object.fromEntries(TABLES.map((one) => [one.id, tableLot(role, one.id)])), not = (role: Role, id: string) => hiddenOf(role, TABLES.find((one) => one.id === id)!).map((one) => one.id)

describe('a business with tables of its own', () => {
  it('opens to the storekeeper the goods, what takes from them and who they come from, and nothing by its name', () => {
    const role = whole(box, 'warehouse'), { goods, taken, makers, buyers, staff } = seen(role)
    expect([goods, taken]).toEqual(Array(2).fill({ sees: 'all', add: true, change: true, money: 'hidden' })); expect(makers).toEqual({ sees: 'all', money: 'hidden' })
    expect([buyers!.sees, staff!.sees]).toEqual(['none', 'none'])
    expect(roleSays(box, role, 'en').join(' ')).toContain('It does not open the tables Khách hàng, Orders and parts or Lịch hẹn.'); expect(roleSays(box, role, 'vi').join(' ')).toContain('Không mở được bảng Khách hàng, Orders and parts hoặc Lịch hẹn.')
  })
  it('opens nothing to the storekeeper of a business that keeps no stock', () => {
    const none = of({ table: TABLES.filter((one) => one.id === 'buyers' || one.id === 'staff') }); expect(whole(none, 'warehouse').tables).toEqual({})
  })
  it.each(['sales', 'desk'] as const)('keeps from %s what may be a cost or a wage, and shows what the workspace itself reads', (id) => {
    const role = whole(box, id)
    expect(not(role, 'goods')).toEqual(['cost', 'landed']); expect(not(role, 'taken')).toEqual([]); expect(not(role, 'makers')).toEqual(['owed'])
    expect(not(role, 'buyers')).toEqual(['rank', 'worth']); expect(not(role, 'staff')).toEqual(['pay']); expect(not(role, 'booked')).toEqual(['deposit'])
    expect(roleSays(box, role, 'en').join(' ')).toContain('Lương or 3 more')
  })
})

describe('a role somebody has already', () => {
  const old = whole(box, 'warehouse', true, { tables: { ...draftOf(box, 'warehouse', true).tables, buyers: { sees: 'all', add: true, change: true, money: 'hidden' } } })
  it('keeps what it has, and the owner is shown what a new one would not see', () => {
    expect(beyond(box, old).map((one) => one.table.id)).toEqual(['buyers']); expect(tableLot(old, 'buyers').change).toBe(true)
    expect(beyond(box, { ...old, name: 'Kho Quận 1' }).map((one) => one.table.id)).toEqual(['buyers'])
    const desk = whole(box, 'desk'); expect(beyond(box, { ...desk, tables: { ...desk.tables, staff: { sees: 'all' } } })).toEqual([{ table: TABLES[4], fields: [TABLES[4]!.fields[1]] }])
  })
  it('says nothing of a new one, of one the owner keeps, or of one they made themselves', () => {
    for (const id of READY) expect(beyond(box, whole(box, id)), id).toEqual([])
    expect(beyond(box, { ...old, kept: true })).toEqual([]); expect(beyond(box, { ...old, name: 'Ours', parts: {} })).toEqual([])
  })
  it('asks nothing about what an owner opens themselves, and goes on asking about what was there before', () => {
    const more = (role: Role, id: string) => ({ tables: { ...role.tables, [id]: { sees: 'all' as const } } }), fresh = whole(box, 'warehouse')
    expect(chosen(box, fresh, more(fresh, 'staff')).kept).toBe(true); expect(chosen(box, fresh, { name: 'Yard' })).toEqual({ name: 'Yard' }); expect(chosen(box, old, more(old, 'staff')).kept).toBeUndefined()
  })
})

describe('somebody without a role', () => {
  it('is given what the page about roles says: every order with its invoice, and of other bills, hours and wages only what is theirs', async () => {
    const held = await shop({ now: NOW, house: { lang: 'en', currency: 'USD' } }), had = of(held), who = had.all('person').find((one) => one.access === 'member' && !one.agent && !had.all('person').some((each) => each.boss === one.id))!
    const here = of({ ...held, person: had.all('person').map((one) => (one.id === who.id ? { ...one, roles: [] } : one)) }), gets = <K extends Kind>(kind: K) => here.all(kind).filter((one) => sees(here, who.id, kind, one))
    expect(gets('order')).toHaveLength(here.all('order').length); expect(gets('wage')).toEqual([])
    const bills = here.all('bill'), mine = gets('bill'); expect(bills.filter((one) => one.order && !mine.includes(one))).toEqual([]); expect(mine.length).toBeLessThan(bills.length)
    expect(mine.filter((one) => !one.order && one.by !== who.id && one.seller !== who.id)).toEqual([]); expect(gets('shift').filter((one) => one.who !== who.id)).toEqual([])
  })
})
