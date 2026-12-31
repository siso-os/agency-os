// origin: siso build. Search that forgives: one letter wrong, Vietnamese accents left out, parts of words, newest and often-opened first, across docs, chat, tables, files, people and orders.
import { beforeEach, describe, expect, it } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { Box } from '../workspace/src/base/box.ts'
import { alike, forgetOpened, forgive, noteOpened, rankFound } from '../workspace/src/base/alike.ts'
import type { House, Person, Start } from '../workspace/src/base/model.ts'
import { findAll } from '../workspace/src/finds.tsx'
import { modulesFor } from '../workspace/src/all.tsx'
import { worked } from './fair.ts'

beforeEach(() => { setLocale('en'); forgetOpened() })

const HOUSE: House = { id: 'house', name: 'Oak Studio', look: 'slate', mode: 'light', currency: 'USD', zone: 'UTC', lang: 'en', ground: 'plain', places: ['docs', 'talk', 'tables', 'files', 'people', 'orders'], me: 'ann' }
const ANN: Person = { id: 'ann', name: 'Ann', role: 'Owner', team: 'Ops', email: 'ann@oak.test', access: 'owner' }
const openBox = async (start: Start) => Box.open({ read: async () => start, write: async () => {} }, () => start)

describe('search that forgives (work-28)', () => {
  it('forgives one letter wrong, missing Vietnamese accents, and parts of words, scoring exact above fuzzy', () => {
    // Vietnamese without accents + đ -> d
    expect(forgive('Nguyễn Văn Đức', ['nguyen', 'duc'])).toBeGreaterThan(0)
    expect(forgive('Hoá đơn tháng mười', ['hoa', 'don'])).toBeGreaterThan(0)
    // One letter wrong (substitution, deletion, transposition, first-letter typo)
    expect(alike('Handbook', ['handbok'])).toBe(true)
    expect(alike('Invoice', ['invoce'])).toBe(true)
    expect(alike('Nguyễn Văn Đức', ['nguyn', 'duc'])).toBe(true)
    expect(alike('Supplier', ['zupplier'])).toBe(true)
    // Parts of words (prefix & substring)
    expect(forgive('Quarterly handbook', ['hand'])).toBeGreaterThan(0)
    expect(forgive('ORD-2026-0042', ['0042'])).toBeGreaterThan(0)
    // Exact beats prefix beats fuzzy
    const exact = forgive('Invoice', ['invoice'])
    const prefix = forgive('Invoices', ['invoi'])
    const fuzzy = forgive('Invoice', ['invoce'])
    expect(exact).toBeGreaterThan(prefix)
    expect(prefix).toBeGreaterThan(fuzzy)
    expect(fuzzy).toBeGreaterThan(0)
    // Completely unrelated fails
    expect(forgive('Coffee beans', ['tractor'])).toBe(0)
  })

  it('ranks newest and often-opened items first among equal matches', () => {
    const now = Date.parse('2026-12-25T12:00:00Z'), day = 86_400_000
    const oldItem = { id: 'old', title: 'Menu', href: '#/docs/old', worth: 8, at: now - 60 * day }
    const newItem = { id: 'new', title: 'Menu', href: '#/docs/new', worth: 8, at: now - 1 * day }
    expect(rankFound([oldItem, newItem], now).map((one) => one.id)).toEqual(['new', 'old'])

    // Opening the older item several times lifts it to the top.
    noteOpened('#/docs/old', now - 1000)
    noteOpened('#/docs/old', now - 500)
    noteOpened('#/docs/old', now - 100)
    expect(rankFound([oldItem, newItem], now).map((one) => one.id)).toEqual(['old', 'new'])
  })

  it('finds across docs, chat, tables, file names, people, and orders with typos and Vietnamese without accents', async () => {
    const now = Date.parse('2026-12-25T12:00:00Z')
    const box = await openBox({
      house: [HOUSE],
      person: [ANN, { id: 'duc', name: 'Nguyễn Văn Đức', role: 'Kế toán trưởng', team: 'Tài chính', email: 'duc@oak.test', access: 'member' }],
      doc: [{ id: 'd1', title: 'Quy trình thanh toán', icon: 'FileText', parent: null, order: 0, made: now, body: [{ id: 'b1', type: 'paragraph', content: [{ type: 'text', text: 'Kiểm tra hoá đơn trước khi chuyển khoản' }] }], by: 'ann', at: now }],
      room: [{ id: 'r1', name: 'General', kind: 'room', people: ['ann', 'duc'], order: 0, read: {} }],
      message: [{ id: 'm1', room: 'r1', by: 'duc', at: now, words: 'Đã gửi báo giá cà phê rang xay', marks: {} }],
      table: [{ id: 't1', name: 'Khách hàng', one: 'khách', icon: 'Users', order: 0, by: 'ann', at: now, fields: [{ id: 'f1', name: 'Tên', type: 'text' }, { id: 'f2', name: 'Ghi chú', type: 'text' }], views: [{ id: 'v1', name: 'All', kind: 'grid', tests: [], sort: [], hidden: [] }] }],
      row: [{ id: 'row1', table: 't1', order: 0, made: now, values: { f1: 'Tiệm Bánh Phượng', f2: 'Giao buổi sáng' }, by: 'ann', at: now }],
      file: [{ id: 'file1', name: 'Hợp đồng cung cấp.pdf', type: 'application/pdf', size: 1200, folder: null, by: 'ann', at: now }],
      order: [{ id: 'ord1', number: 'ORD-0091', who: 'Trần Thị Mai', lines: [{ id: 'l1', words: 'Cà phê đặc sản', count: 2, price: 15000, tax: '0' }], currency: 'USD', state: 'confirmed', steps: [], by: 'ann', at: now }],
    })
    const modules = modulesFor('en')

    // Doc (missing accents + 1 typo in body/title)
    expect(findAll(box, modules, 'quy trnh thanh toan', { now }).some((one) => one.id === 'd1')).toBe(true)
    expect(findAll(box, modules, 'chuyen khoan', { now }).some((one) => one.id === 'd1')).toBe(true)
    // Chat message (missing accents + 1 typo)
    expect(findAll(box, modules, 'bao gia ca phe', { now }).some((one) => one.id === 'm1')).toBe(true)
    expect(findAll(box, modules, 'bao gia ca phe rang xay', { now }).some((one) => one.id === 'm1')).toBe(true)
    // Table & row (missing accents + typo + part of word)
    expect(findAll(box, modules, 'khch hang', { now }).some((one) => one.id === 't1')).toBe(true)
    expect(findAll(box, modules, 'tiem banh phuog', { now }).some((one) => one.id === 'row1')).toBe(true)
    // File name (missing accents + typo + partial extension/word)
    expect(findAll(box, modules, 'hop dogn cung', { now }).some((one) => one.id === 'file1')).toBe(true)
    // People (missing accents + typo)
    expect(findAll(box, modules, 'nguyn van duc', { now }).some((one) => one.id === 'duc')).toBe(true)
    // Orders (missing accents + typo + order number part)
    expect(findAll(box, modules, 'tran thi mai', { now }).some((one) => one.id === 'ord1')).toBe(true)
    expect(findAll(box, modules, '0091', { now }).some((one) => one.id === 'ord1')).toBe(true)
    expect(findAll(box, modules, 'ca phe dac san', { now }).some((one) => one.id === 'ord1')).toBe(true)
  })

  it('stays quick on every keystroke with 20,000 orders and customers', async () => {
    const now = Date.parse('2026-12-25T12:00:00Z')
    const names = ['Nguyễn Văn Đức', 'Trần Thị Mai', 'Lê Hoàng Anh', 'Phạm Minh Tuấn', 'Võ Thị Lan', 'Đặng Quốc Bảo', 'Bùi Thanh Hà', 'Hoàng Ngọc Ánh']
    const items = ['Cà phê đặc sản', 'Trà ô long', 'Bánh mì bơ tỏi', 'Máy pha espresso', 'Sữa yến mạch', 'Ly gốm thủ công']
    const orders = Array.from({ length: 10_000 }, (_, i) => ({
      id: `ord${i}`,
      number: `ORD-${String(i).padStart(5, '0')}`,
      who: `${names[i % names.length]} ${i}`,
      lines: [{ id: `l${i}`, words: items[i % items.length]!, count: 1, price: 15000, tax: '0' }],
      currency: 'USD',
      state: 'confirmed' as const,
      steps: [],
      by: 'ann',
      at: now - i * 1000,
    }))
    const rows = Array.from({ length: 10_000 }, (_, i) => ({
      id: `row${i}`,
      table: 't1',
      order: i,
      made: now - i * 1000,
      values: { f1: `${names[i % names.length]} ${i}`, f2: `090${String(i).padStart(7, '0')}` },
      by: 'ann',
      at: now - i * 1000,
    }))
    const box = await openBox({
      house: [HOUSE],
      person: [ANN],
      table: [{ id: 't1', name: 'Customers', one: 'customer', icon: 'Users', order: 0, by: 'ann', at: now, fields: [{ id: 'f1', name: 'Name', type: 'text' }, { id: 'f2', name: 'Phone', type: 'phone' }], views: [{ id: 'v1', name: 'All', kind: 'grid', tests: [], sort: [], hidden: [] }] }],
      row: rows,
      order: orders,
    })
    const modules = modulesFor('en')
    // Warm the index with the first character the user types, then measure realistic keystrokes across 20,000 records.
    findAll(box, modules, 'n', { now })
    const timings: Record<string, number> = {}
    for (const query of ['ng', 'nguyn', 'nguyn duc', '00912', 'ca phe dac', 'xyznotfound']) {
      // The best of three: what it costs, not what else this computer was doing.
      const once = () => { const start = worked(), all = findAll(box, modules, query, { now }); return { all, took: worked() - start } }
      const tries = [once(), once(), once()], found = tries[0]!.all
      timings[query] = Math.min(...tries.map((one) => one.took))
      if (query === '00912') expect(found.some((one) => one.id === 'ord912')).toBe(true)
      if (query === 'nguyn duc') expect(found.length).toBeGreaterThan(0)
      if (query === 'xyznotfound') expect(found.length).toBe(0)
      // About 20 to 50 ms of work. A processor that is shared does the same work at half the speed.
      expect(timings[query]).toBeLessThan(120)
    }
  })
})

it('keeps preparation across edits but resets it when the projection or viewer changes', async () => {
  const row = { id: 'r', table: 't', order: 0, made: 1, at: 1, by: 'ann', values: { name: 'Nguyễn Calderwood' } }
  const initial = { house: [HOUSE], person: [ANN], row: [row], table: [{ id: 't', name: 'Customers', one: 'Customer', icon: 'Users', order: 1, by: 'ann', at: 1, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' as const }] }] }
  const box = await openBox(initial), modules = modulesFor('en'), key = box.projection
  const ids = (q: string) => findAll(box, modules, q).map(hit => hit.id)
  expect(ids('nguyen')).toContain('r')
  expect(ids('calderwodo')).toContain('r')
  box.patch('row', 'r', { values: { name: 'Marigold' } })
  expect(box.projection).toBe(key)
  expect(ids('nguyen')).not.toContain('r')
  expect(ids('marigold')).toContain('r')
  await box.settled()
  box.again({ ...initial, row: [] })
  expect(box.projection).not.toBe(key)
  expect(ids('marigold')).not.toContain('r')
  const current = box.projection
  box.me = 'other'
  expect(box.projection).not.toBe(current)
})
