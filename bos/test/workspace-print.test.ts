// The exam of the papers: thirty of them, each drawn as a file, read back with another reader and compared with the sums of the business.
import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { minorDigits } from '@siso-blocks/bos'
import type { Bill, Lang, Order } from '../workspace/src/base/model.ts'
import { spelled } from '../workspace/src/print/face.ts'
import { lay } from '../workspace/src/print/flow.ts'
import { sha256 } from '../workspace/src/print/letters.ts'
import { fileFor } from '../workspace/src/print/make.ts'
import { kindsOf, paperOf } from '../workspace/src/print/papers.ts'
import { pdfOf } from '../workspace/src/print/pdf.ts'
import { fits, inAddress, sizeOf } from '../workspace/src/print/pictures.ts'
import { canonical, SIZES, type Block, type Sheet } from '../workspace/src/print/sheet.ts'
import { billSum, lineSum } from '../workspace/src/money/sums.ts'
import { sumOf } from '../workspace/src/order-rules/order.ts'
import { tillOf } from '../workspace/src/order-rules/pay.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { sample } from '../workspace/src/sample.ts'
import { inItsOwn } from '../workspace/src/sample-brand.ts'
import { boxOf, cases, faces, letters, NOW } from './exam/paper.ts'
import { readPdf as read, type Word } from './exam/read.ts'

const bare = (text: string) => text.normalize('NFC').replace(/\s+/g, '')
/** An amount as somebody reads it off the paper, in whole cents again. */
const cents = (said: string, currency: string, lang: Lang) => { const digits = minorDigits(currency), plain = said.replace(/[^\d.,\-−]/g, '').replace('−', '-'), n = Number(lang === 'vi' ? plain.replace(/\./g, '').replace(',', '.') : plain.replace(/,/g, '')); return Math.round(n * 10 ** digits) }
/** What stands right of these words in the same line: the last of them on the paper. */
const beside = (pages: Word[][], name: string) => { const all = pages.flatMap((page) => page.flatMap((one) => (one.text.trim() === name ? [page.filter((each) => Math.abs(each.y - one.y) < 1 && each.x > one.x).map((each) => each.text).join(' ')] : []))); return all.at(-1) }
const drawn = async (one: (typeof cases)[number]) => { const box = boxOf(one), sheet = paperOf(box, { now: NOW, ...one.wish })!, laid = lay(sheet, faces), bytes = await pdfOf(laid, letters, { title: sheet.title, by: 'x', lang: sheet.lang, at: NOW }); return { box, sheet, laid, bytes, file: await read(bytes) } }
const rowsIn = (sheet: Sheet) => sheet.blocks.filter((one): one is Extract<Block, { is: 'rows' }> => one.is === 'rows')

describe('every paper, read back', () => {
  for (const one of cases) it(one.name, async () => {
    const { box, sheet, laid, file } = await drawn(one), text = bare(file.pages.flat().map((word) => word.text).join('')), { lang } = sheet
    expect(laid.lost, 'letters the font has not').toEqual([])
    expect(file.pages.length > 1).toBe(!!one.pages || one.name === 'sums would stand alone')
    expect(file.title).toBe(sheet.title)
    // All that is on it is in the file, word by word; a word too long for its place goes on in the next line.
    const said = [sheet.title, ...sheet.head!.name.split(' '), ...sheet.head!.lines, ...sheet.blocks.flatMap((block) => (block.is === 'big' ? [block.value, block.by ?? ''] : block.is === 'facts' ? block.list.flatMap((fact) => [fact.name, ...fact.lines]) : block.is === 'rows' ? [...block.rows.flat().flatMap((cell) => [cell.text, cell.small ?? '']), ...(block.sums ?? []).flatMap((sum) => [sum.name, sum.value])] : block.is === 'words' ? block.bits.map((bit) => bit.text) : [])), sheet.foot ?? '']
    for (const word of new Set(said.flatMap((each) => each.split(/\s+/)))) expect(text, word).toContain(bare(word).slice(0, 18))
    // Nothing runs off the paper and nothing stands on something else.
    for (const page of file.pages) for (const [n, word] of page.entries()) {
      expect(word.x, word.text).toBeGreaterThan(49); expect(word.x + word.wide, word.text).toBeLessThan(file.wide - 49)
      expect(word.y, word.text).toBeGreaterThan(20); expect(word.y, word.text).toBeLessThan(file.tall - 30)
      for (const other of page.slice(n + 1)) if (Math.abs(other.y - word.y) < Math.min(word.size, other.size) * 0.6) expect(other.x >= word.x + word.wide - 0.6 || word.x >= other.x + other.wide - 0.6, `${word.text} | ${other.text}`).toBe(true)
    }
    // "Page 2 of 3" on each, and the head of the table again on every page that has a row.
    if (file.pages.length > 1) for (const [n, page] of file.pages.entries()) expect(page.some((word) => word.text === (lang === 'vi' ? `Trang ${n + 1} / ${file.pages.length}` : `Page ${n + 1} of ${file.pages.length}`))).toBe(true)
    const [table] = rowsIn(sheet), first = table?.cols[0]?.name
    if (first && table.cols.length < 8) for (const page of file.pages) { const heads = page.filter((word) => word.text === first && word.size < 8.6 && page.some((each) => each.text === table.cols[1]!.name && each.y === word.y)); expect(heads.length).toBe(1); expect(page.filter((word) => word.y < heads[0]!.y - 8 && word.y > 60 && Math.abs(word.x - 51) < 1).length, 'a head with nothing under it').toBeGreaterThan(0) }
    // What it comes to is what the business says it comes to.
    if (one.wish.of !== 'bill' && one.wish.of !== 'order') return
    const deal = box.one(one.wish.of, one.wish.id)! as Bill | Order, sum = one.wish.of === 'bill' ? billSum(deal as Bill) : sumOf(deal as Order), till = tillOf(box), pot = one.wish.of === 'bill' ? till.bill(deal as Bill) : till.order(deal as Order), [big] = sheet.blocks, amount = (words: string | undefined) => cents(words ?? '', deal.currency, lang)
    if (sheet.kind === 'invoice' || sheet.kind === 'quote' || sheet.kind === 'order') {
      const last = table!.sums!, strong = last.filter((each) => each.strong)
      expect(amount(beside(file.pages, strong[0]!.name))).toBe(sum.all)
      if (strong[1]) expect(amount(beside(file.pages, strong[1].name))).toBe(pot.owes)
      expect(amount((big as { value: string }).value)).toBe(strong[1] && pot.owes > 0 ? pot.owes : sum.all)
      const net = beside(file.pages, lang === 'vi' ? 'Trước thuế' : 'Before tax'); if (net) expect(amount(net)).toBe(sum.net)
      const taxes = last.filter((each) => /^(Tax|Thuế) /.test(each.name)); if (taxes.length) expect(taxes.reduce((n, each) => n + amount(beside(file.pages, each.name)), 0)).toBe(sum.tax)
      // Every line is on it once, and what stands in the last column adds up.
      const right = file.wide - 51, column = file.pages.flatMap((page) => { const head = page.find((word) => word.text === table!.cols.at(-1)!.name)!; return page.filter((word) => word.y < head.y - 4 && word.size > 9 && word.size < 10 && Math.abs(word.x + word.wide - right) < 0.7) }).slice(0, deal.lines.length)
      expect(column).toHaveLength(deal.lines.length)
      expect(column.reduce((n, word) => n + amount(word.text), 0)).toBe('off' in deal && deal.lines.some((each) => each.off) ? table!.rows.reduce((n, row) => n + amount(row.at(-1)!.text), 0) : deal.lines.reduce((n, each) => n + lineSum(each), 0))
    }
    if (sheet.kind === 'receipt') expect(amount((big as { value: string }).value)).toBe(pot.paid)
  })
})

describe('the drawing of a page', () => {
  const sheet = (blocks: Block[], more: Partial<Sheet> = {}): Sheet => ({ kind: 'doc', lang: 'en', size: 'A4', title: 'T', ink: '#1a56db', blocks, ...more })
  const words = (one: Sheet) => lay(one, faces).pages.map((page) => page.ops.flatMap((op) => (op.t === 'text' ? [op.text] : [])))
  it('never leaves the sums alone, whatever number of lines there are', () => {
    for (let n = 1; n < 70; n += 1) {
      const pages = words(sheet([{ is: 'big', value: '1', by: 'by' }, { is: 'rows', cols: [{ name: 'What', grow: true }, { name: 'Sum', end: true }], rows: Array.from({ length: n }, (_, k) => [{ text: `line${k}` }, { text: String(k) }]), sums: [{ name: 'Net', value: '1' }, { name: 'All', value: '2', strong: true }] }]))
      const last = pages.at(-1)!; expect(last, `${n} lines`).toContain('All'); expect(last).toContain('Net'); expect(last.filter((word) => word.startsWith('line')).length, `${n} lines`).toBeGreaterThanOrEqual(Math.min(2, n))
      expect(pages.flat().filter((word) => word.startsWith('line'))).toHaveLength(n)
    }
  })
  it('never leaves a heading last on a page', () => {
    for (let n = 20; n < 60; n += 1) { const pages = words(sheet([...Array.from({ length: n }, () => ({ is: 'words' as const, bits: [{ text: 'a line of it' }] })), { is: 'words', as: 2, bits: [{ text: 'Heading' }] }, { is: 'words', bits: [{ text: 'after' }] }])); const on = pages.find((page) => page.includes('Heading'))!; expect(on).toContain('after') }
  })
  it('says which letters it has not, and writes a mark in their place', () => { const { lost, pages } = lay(sheet([{ is: 'words', bits: [{ text: 'Żółw 漢 ok' }] }]), faces); expect(lost).toEqual(['漢']); expect(pages[0]!.ops.some((op) => op.t === 'text' && op.text.includes('Żółw ? ok'))).toBe(true) })
  it('puts a letter written in two parts together', () => { expect(spelled('e\u0302\u0301', faces.plain)).toBe('ế') })
  it('is as large as the paper that was asked for, on its side too', () => { for (const size of ['A4', 'Letter', 'A5'] as const) for (const wide of [false, true]) { const [page] = lay(sheet([{ is: 'rule' }], { size, wide }), faces).pages; expect([page!.wide, page!.tall].sort((a, z) => a - z)).toEqual([...SIZES[size]].sort((a, z) => a - z)) } })
  it('makes a link that can be pressed, and none out of a script', async () => { const bytes = await pdfOf(lay(sheet([{ is: 'words', bits: [{ text: 'here', href: 'https://example.com/a' }] }]), faces), letters, { title: 'T', by: 'x', lang: 'en', at: NOW }); expect((await read(bytes)).links).toEqual(['https://example.com/a']) })
})

describe('the file', () => {
  it('is the same bytes for the same paper, and takes along only the letters it uses', async () => {
    const one = cases[1]!, a = await drawn(one), z = await drawn(one)
    expect(createHash('sha256').update(a.bytes).digest('hex')).toBe(createHash('sha256').update(z.bytes).digest('hex')); expect(a.bytes.length).toBeLessThan(40_000)
  })
  it('draws the logo of the business in lines, beside its name', async () => {
    const box = boxOf(cases[1]!); box.put('house', inItsOwn(box.one('house', 'house')!)); const sheet = paperOf(box, { now: NOW, ...cases[1]!.wish })!, own = fits(inAddress(sheet.head!.logo!.url))!
    expect(sizeOf(own)!.wide / sizeOf(own)!.tall).toBeCloseTo(sheet.head!.logo!.wide, 1)
    const bytes = await fileFor(sheet, 'x', NOW, async (url) => fits(inAddress(url))); expect(bytes.length).toBeGreaterThan(5_000); expect((await read(bytes)).pages[0]!.some((word) => word.text === sheet.head!.name)).toBe(true)
  })
  it('goes on without a picture that cannot be had', async () => { const sheet = { ...paperOf(boxOf(cases[1]!), { now: NOW, ...cases[1]!.wish })! }; sheet.head = { ...sheet.head!, logo: { url: 'kept:gone', wide: 3 } }; expect((await read(await fileFor(sheet, 'x', NOW, async () => undefined))).pages[0]!.some((word) => word.text === sheet.head!.name && word.size > 14)).toBe(true) })
})

describe('what is told apart', () => {
  it('hashes as every other computer does', () => { for (const words of ['', 'abc', 'a'.repeat(55), 'a'.repeat(56), 'a'.repeat(63), 'a'.repeat(64), 'a'.repeat(1000), 'Đặng Thị Ánh ₫', '😀'.repeat(40)]) expect(sha256(words)).toBe(createHash('sha256').update(words).digest('hex')) })
  it('writes the same thing the same way whatever the order', () => { expect(canonical({ b: 1, a: { z: undefined, y: [1, { d: 2, c: 'ü' }] } })).toBe('{"a":{"y":[1,{"c":"ü","d":2}]},"b":1}') })
  it('an order that is paid shows what it came to, not that nothing is left', () => {
    const box = new Box(memorySource(), sample()); expect(paperOf(box, { of: 'order', id: 'o-tideway', kind: 'order' })!.blocks[0]).toMatchObject({ is: 'big', value: expect.stringContaining('530.40') as string, by: expect.stringContaining('nothing left to pay') as string })
  })
  it('a sale without a name says how much it is, and never that it is for nobody', () => {
    const store = sample(), order = store.order!.find((one) => one.id === 'o-tideway')!; order.who = ''
    for (const kind of kindsOf(new Box(memorySource(), store), 'order', order.id)) {
      const { blocks } = paperOf(new Box(memorySource(), store), { of: 'order', id: order.id, kind })!, facts = blocks.find((one) => one.is === 'facts')!
      expect(JSON.stringify(blocks), kind).not.toMatch(/nobody|Nobody/); expect(facts.list.every((one) => one.lines.length > 0 && one.lines.every(Boolean)), kind).toBe(true)
      if (kind === 'delivery') expect(blocks[0]).toMatchObject({ is: 'big', value: expect.stringMatching(/^\d+ pieces?$/) as string })
    }
  })
  it('knows which papers there are of a thing', () => {
    setLocale('en')
    const of = (name: string) => { const one = cases.find((each) => each.name === name)!, box = boxOf(one); return kindsOf(box, one.wish.of, one.wish.id) }
    expect(of('paid')).toEqual(['invoice', 'receipt', 'statement']); expect(of('a quote')[0]).toBe('quote'); expect(of('a table')).toEqual(['table'])
  })
})
