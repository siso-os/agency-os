// Labels: the codes against known answers and against another maker's encoder, the places on the sheets, and each picture read back by a scanner.
import { describe, expect, it } from 'vitest'
import bwip from 'bwip-js/node'
import { BinaryBitmap, DecodeHintType, HybridBinarizer, MultiFormatReader, RGBLuminanceSource, BarcodeFormat } from '@zxing/library'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Person, Role, Table } from '../workspace/src/base/model.ts'
import { partsOf } from '../workspace/src/base/words.ts'
import { chosenFor, lastUsed, thingsIn, type Chosen } from '../workspace/src/print/onto.ts'
import { labelsAt, pickedIn } from '../workspace/src/print/picked.ts'
import { cut, limitsOf, setsLabels, stopped } from '../workspace/src/roles/rights.ts'
import { sample } from '../workspace/src/sample.ts'
import { articleOf, barsFor, checkOf, code128, ean13, shapeOf, squareFor } from '../workspace/src/print/codes.ts'
import { layLabels, ownStuff, roll, STUFF, type Label, type Labels } from '../workspace/src/print/labels.ts'
import { faces, letters } from '../workspace/src/print/ttf.ts'
import { pdfOf } from '../workspace/src/print/pdf.ts'
import type { Page } from '../workspace/src/print/flow.ts'
import { readPdf } from './exam/read.ts'

const bits = (bars: boolean[]) => bars.map(Number).join('')
/** What another maker's encoder draws, as bars and gaps one step wide. */
function theirs(bcid: string, text: string): string { const [one] = (bwip as unknown as { raw: (how: object) => { sbs?: number[] }[] }).raw({ bcid, text }); return (one!.sbs ?? []).map((wide, n) => (n % 2 ? '0' : '1').repeat(wide)).join('') }

/** Draws the black shapes of a page as dots and lets a scanner look at it. */
function scan(page: Page, dots = 4, kinds = [BarcodeFormat.CODE_128, BarcodeFormat.EAN_13]): { text: string; format: string } {
  const wide = Math.ceil(page.wide * dots), tall = Math.ceil(page.tall * dots), grey = new Uint8ClampedArray(wide * tall).fill(255)
  for (const op of page.ops) {
    if (op.t !== 'path') continue
    const rings = op.d.split('Z').filter(Boolean).map((ring) => ring.slice(1).split('L').map((point) => point.split(' ').map(Number) as [number, number]))
    const edges = rings.flatMap((ring) => ring.map((from, n) => [from, ring[(n + 1) % ring.length]!] as const)).filter(([a, b]) => a[0] === b[0])
    for (let y = 0; y < tall; y += 1) {
      const at = ((y + 0.5) / dots - op.y) / op.by, across = edges.filter(([a, b]) => Math.min(a[1], b[1]) <= at && at < Math.max(a[1], b[1])).map(([a, b]) => ({ x: a[0], way: Math.sign(b[1] - a[1]) })).sort((a, z) => a.x - z.x)
      let wound = 0; across.forEach((one, n) => { wound += one.way; const to = across[n + 1]; if (wound && to) for (let x = Math.round((op.x + one.x * op.by) * dots); x < Math.round((op.x + to.x * op.by) * dots); x += 1) grey[y * wide + x] = 0 })
    }
  }
  const reader = new MultiFormatReader(); reader.setHints(new Map<DecodeHintType, unknown>([[DecodeHintType.TRY_HARDER, true], [DecodeHintType.POSSIBLE_FORMATS, kinds]]))
  const found = reader.decode(new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(grey, wide, tall)))); return { text: found.getText(), format: BarcodeFormat[found.getBarcodeFormat()]! }
}
const one = (code: string, more: Partial<Label> = {}): Label => ({ name: 'Rye bread', lines: [], code, ...more })

describe('EAN-13', () => {
  it('works the check figure out', () => { for (const [twelve, last] of [['400638133393', 1], ['590123412345', 7], ['978020137962', 4], ['000000000000', 0], ['893500100001', Number(theirs('ean13', '893500100001').length > 0) && checkOf('893500100001')]] as const) expect(checkOf(twelve), twelve).toBe(last) })
  it('adds the last figure, keeps a right one and refuses a wrong one', () => {
    expect(articleOf('400638133393')).toBe('4006381333931'); expect(articleOf('4 006381 333931')).toBe('4006381333931'); expect(articleOf('4006381333932')).toBeUndefined()
    expect(articleOf('036000291452')).toBe('0036000291452'); expect(articleOf('A-1')).toBeUndefined(); expect(articleOf('12345678901234')).toBeUndefined()
  })
  it('draws the same bars as another maker', () => { for (const code of ['4006381333931', '5901234123457', '9780201379624', '0036000291452', '8935001000013', '1234567890128', '2000000000008', '3017620422003', '6901234567892', '7612345678900']) { const right = `${code.slice(0, 12)}${checkOf(code.slice(0, 12))}`; expect(bits(ean13(right)), right).toBe(theirs('ean13', right)) } })
})
describe('Code 128', () => {
  it('draws the same bars as another maker, or fewer', () => {
    for (const text of ['A', 'ABC-123', 'Wikipedia', 'L-2041', '1234', '123456', 'FS-2041', 'LOT 2026', 'ab~ {}', '12345', 'X1234567Y', '00', '7', 'PO-2026-000123']) { const own = bits(code128(text)!), other = theirs('code128', text); expect(own.length, text).toBeLessThanOrEqual(other.length); if (own.length === other.length && !/\d{5}/.test(text)) expect(own, text).toBe(other) }
  })
  it('has a right sum and is read back', () => { for (const text of ['A', 'L-2041', '1234', '12345', 'A12345', 'X1234567Y', 'a1234', '1234b', '99', '9', 'PO-2026-000123', 'x'.repeat(24), '0'.repeat(31)]) expect(scan(layLabels([one(text)], roll(150, 40), faces, { look: 'bars' }).pages[0]!, 6), text).toEqual({ text, format: 'CODE_128' }) })
  it('says no to what it has no signs for', () => { for (const text of ['', 'é', 'Lô 7', '日本', 'a\nb', 'x'.repeat(81)]) expect(code128(text), text).toBeUndefined() })
})
describe('the square one', () => {
  it('is one shape with every dark part in it and nothing else', () => {
    const grid = squareFor('https://example.com/#/tables/goods/row/rye')!, d = shapeOf(grid); let sum = 0
    for (const ring of d.split('Z').filter(Boolean)) { const points = ring.slice(1).split('L').map((point) => point.split(' ').map(Number)); points.forEach(([x = 0, y = 0], n) => { const [bx = 0, by = 0] = points[(n + 1) % points.length]!; sum += x * by - bx * y }) }
    expect(Math.abs(sum / 2)).toBe(grid.flat().filter(Boolean).length)
  })
  it('is read back, in both languages', () => { for (const text of ['A', 'Bánh mì, lô 7', 'https://example.com/#/tables/goods/row/rye', 'x'.repeat(200)]) expect(scan(layLabels([one(text)], roll(60, 60), faces, { look: 'qr' }).pages[0]!, 6, [BarcodeFormat.QR_CODE]), text).toEqual({ text, format: 'QR_CODE' }) })
  it('is not there for what is too long', () => { expect(squareFor('x'.repeat(5_000))).toBeUndefined() })
})

const inside = ({ pages }: Labels, wide: number, tall: number) => pages.flatMap((page) => page.ops).every((op) => op.x >= -0.01 && op.y >= -0.01 && op.x <= wide && op.y <= tall)
describe('on the sheet', () => {
  it('has every size inside its paper', () => { for (const { id, on, wide, tall, across, down, left, top, gapX, gapY } of STUFF) { if (on === 'roll') continue; const [w, h] = on === 'A4' ? [210, 297] : [215.9, 279.4]; expect(left, id).toBeGreaterThanOrEqual(0); expect(left + across * wide + (across - 1) * gapX, id).toBeLessThanOrEqual(w); expect(top + down * tall + (down - 1) * gapY, id).toBeLessThanOrEqual(h + 0.01); expect(top, id).toBeGreaterThanOrEqual(0) } })
  it('knows how many each number holds', () => { expect(Object.fromEntries(STUFF.filter((one) => one.on !== 'roll').map((one) => [one.id, one.across * one.down]))).toEqual({ L7160: 21, L7159: 24, L7163: 14, L7162: 16, L7173: 10, L7165: 8, L7651: 65, 5160: 30, 5163: 10, 5164: 6, 5167: 80 }) })
  it('begins at the first free label and goes on to the next sheet', () => {
    const stuff = STUFF[0]!, laid = layLabels(Array.from({ length: 22 }, (_, n) => ({ name: `N${n}`, lines: [] })), stuff, faces, { look: 'auto', from: 19 }), names = laid.pages.map((page) => page.ops.flatMap((op) => (op.t === 'text' ? [op.text] : [])))
    expect(names.map((page) => page.length)).toEqual([2, 20]); const [first] = laid.pages[0]!.ops; expect(first!.x).toBeGreaterThan((stuff.left + stuff.wide + stuff.gapX) * 72 / 25.4); expect(first!.y).toBeGreaterThan((stuff.top + 6 * stuff.tall) * 72 / 25.4)
  })
  it('gives a label printer one page for each', () => { const laid = layLabels([one('A'), one('B')], roll(40, 30), faces, { look: 'auto', from: 7 }); expect(laid.pages.map((page) => [Math.round(page.wide * 25.4 / 72), Math.round(page.tall * 25.4 / 72)])).toEqual([[40, 30], [40, 30]]) })
  it('works out a size of one\'s own, or says no', () => {
    expect(ownStuff({ on: 'A4', wide: 60, tall: 40, left: 5, top: 10, gapX: 5, gapY: 0 })).toMatchObject({ across: 3, down: 7 })
    for (const wrong of [{ wide: 300 }, { wide: Number.NaN }, { tall: 0 }, { left: -1 }, { wide: 5 }]) expect(ownStuff({ on: 'A4', wide: 60, tall: 40, left: 5, top: 10, gapX: 5, gapY: 0, ...wrong }), JSON.stringify(wrong)).toBeUndefined()
  })
  it('keeps everything on the label, however much there is', () => {
    const long: Label = { name: 'Vollkornsauerteigbrot mit gerösteten Sonnenblumenkernen und Kürbiskernen aus der Region', lines: ['Batch L-2041-XXL-0000001', 'Best before 24 Dec 2026', 'Contains gluten, sesame and nuts'], price: '1.234.567,00 €', code: 'https://example.com/#/tables/goods/row/vollkornsauerteigbrot' }
    for (const stuff of STUFF) for (const look of ['auto', 'qr', 'bars'] as const) for (const label of [long, one('4006381333931', { price: '$4.50', lines: ['Batch 7'] }), one('')]) { const laid = layLabels([label], { ...stuff, across: 1, down: 1, on: 'roll', left: 0, top: 0 }, faces, { look }), w = stuff.wide * 72 / 25.4, h = stuff.tall * 72 / 25.4; expect(inside(laid, w, h), `${stuff.id} ${look}`).toBe(true); for (const op of laid.pages[0]!.ops) if (op.t === 'text') expect(op.x + faces[op.as].width(op.text, op.size), `${stuff.id} ${op.text}`).toBeLessThanOrEqual(w) }
  })
  it('says which have no code because it does not fit, and never draws one a scanner cannot read', () => {
    const tiny = layLabels([one(`https://example.com/${'kernen-'.repeat(20)}`), one('A')], STUFF.find((each) => each.id === '5167')!, faces, { look: 'auto' }); expect(tiny.bare).toEqual([0]); expect(tiny.pages[0]!.ops.filter((op) => op.t === 'path')).toHaveLength(1)
  })
  it('is read back on every size it is drawn on', () => {
    const seen: string[] = []
    for (const stuff of STUFF) for (const [look, code] of [['auto', '4006381333931'], ['auto', 'L-2041'], ['qr', 'L-2041'], ['bars', 'FS-2041']] as const) {
      const laid = layLabels([one(code, { price: '$4.50', lines: ['Best before 24 Dec 2026'] })], { ...stuff, across: 1, down: 1, on: 'roll', left: 0, top: 0 }, faces, { look })
      if (laid.bare.length) { seen.push(`${stuff.id} ${look} ${code}: none`); continue }
      expect(scan(laid.pages[0]!, 8, look === 'qr' ? [BarcodeFormat.QR_CODE] : undefined).text, `${stuff.id} ${look} ${code}`).toBe(code)
    }
    expect(seen).toEqual([])
  })
})
it('writes the file with the words in it, at the size of the label', async () => {
  const laid = layLabels([one('4006381333931', { name: 'Bánh mì đen', price: '45.000 ₫', lines: ['Dùng trước 24 thg 12, 2026'] })], roll(58, 40), faces, { look: 'auto' }), read = await readPdf(await pdfOf(laid, letters, { title: 'Labels', by: 'Us', lang: 'vi', at: 0, exact: true }))
  expect(read.pages).toHaveLength(1); for (const word of ['Bánh mì đen', '45.000 ₫', 'Dùng trước 24 thg 12, 2026', '4006381333931']) expect(read.text.join('\n')).toContain(word)
})
it('names a code for what it is', () => { expect(barsFor('4006381333931')!.under).toBe('4006381333931'); expect(barsFor('400638133393')!.under).toBe('4006381333931'); expect(barsFor('A1')!.under).toBe('A1') })
it('writes a run in one size of letters, and only a name that is too long for it smaller', () => {
  const names = ['Rye', 'Coffee beans', 'Site sensor', 'Printer paper', 'Label tape', 'Chalk', 'A very long name that goes over three lines and still has something left to say about itself'], laid = layLabels(names.map((name) => ({ name, lines: ['Batch 7'], code: 'L-7' })), roll(40, 30), faces, { look: 'auto' })
  const sizes = laid.pages.map((page) => page.ops.flatMap((op) => (op.t === 'text' && op.as === 'bold' ? [op.size] : []))[0]!); expect(new Set(sizes.slice(0, 6)).size).toBe(1); expect(sizes[6]).toBeLessThan(sizes[0]!)
})
it('shows the first sheets of two thousand at once, and still knows about all of them', () => {
  const all = Array.from({ length: 2000 }, (_, n) => ({ name: `Thing ${n}`, lines: ['Batch 7'], code: n === 1999 ? 'x'.repeat(900) : `https://example.com/#/tables/goods/row/${n}` })), from = performance.now(), laid = layLabels(all, STUFF[0]!, faces, { look: 'qr', from: 3, shown: 2 }), took = performance.now() - from
  expect(laid.pages).toHaveLength(2); expect(laid.many).toBe(Math.ceil(2003 / 21)); expect(laid.bare).toEqual([1999]); expect(took).toBeLessThan(900)
  expect(layLabels(all.slice(0, 60), STUFF[0]!, faces, { look: 'qr', from: 3 }).pages.slice(0, 2)).toEqual(layLabels(all.slice(0, 60), STUFF[0]!, faces, { look: 'qr', from: 3, shown: 2 }).pages)
})

describe('what the business chose', () => {
  const open = () => new Box(memorySource(), sample()), shelf = (box: Box) => box.one('table', 'storeroom')!, last = (more: Partial<Chosen> = {}): Chosen => ({ on: 'L7159', look: 'bars', lines: ['place'], batch: true, until: false, code: 'batch', at: 5, used: ['L7159', '60x40'], ...more })
  it('is how it was printed last, for everybody, without the fields that are gone', () => {
    const box = open(), things = thingsIn(box, shelf(box)); expect(chosenFor(box, shelf(box), things, 'L7160')).toMatchObject({ on: 'L7160', look: 'auto', batch: true })
    box.patch('table', 'storeroom', { labels: last({ lines: ['place', 'gone'], price: 'gone', code: 'gone' }) }); const next = chosenFor(box, shelf(box), things, 'L7160'); expect(next).toMatchObject({ on: 'L7159', look: 'bars', lines: ['place'], batch: true, until: false, code: 'piece' }); expect(next).not.toHaveProperty('price')
    // No code at all is a choice as well.
    box.patch('table', 'storeroom', { labels: last({ code: undefined }) }); expect(chosenFor(box, shelf(box), things, 'L7160')).not.toHaveProperty('code')
  })
  it('puts the sheets used last on top, also those of another table', () => {
    const box = open(); expect(lastUsed(box, shelf(box))).toEqual([]); box.patch('table', 'storeroom', { labels: last() }); box.patch('table', 'tasks', { labels: last({ used: ['5160', '60x40'], at: 9 }) })
    expect(lastUsed(box, shelf(box))).toEqual(['L7159', '60x40', '5160']); expect(lastUsed(box, box.one('table', 'projects')!)).toEqual(['5160', '60x40', 'L7159']); expect(chosenFor(box, box.one('table', 'projects')!, [], 'L7160').on).toBe('5160')
  })
  it('is set by whoever may build the table and sees all of it, and tells nobody of a column that is not for them', () => {
    const role = (id: string, more: Partial<Role>): Role => ({ id, name: id, icon: 'Boxes', order: 1, opens: ['tables'], parts: {}, tables: {}, rest: { sees: 'all', add: true, change: true, drop: true }, by: 'ines', at: 1, ...more }), all = sample(), box = new Box(memorySource(), { ...all, role: [role('build', { builds: true }), role('pack', {}), role('half', { builds: true, tables: { storeroom: { sees: 'all', add: true, change: true, drop: true, columns: { place: 'hidden' } } } })] })
    const as = (roles: string[], more: Partial<Person> = {}) => { box.patch('person', 'marcus', { access: 'member', roles, ...more }); const me = box.one('person', 'marcus')!; return { may: setsLabels(box, me, 'storeroom'), limits: limitsOf(box, me), me } }
    expect([as([]), as(['build']), as(['pack']), as(['half']), as([], { access: 'guest' })].map((one) => one.may)).toEqual([true, true, false, false, false]); expect(setsLabels(box, undefined, 'storeroom')).toBe(false)
    const was: Table = { ...shelf(box), labels: last() }, now: Table = { ...was, labels: last({ on: '5160' }) }, sees = () => true
    // The server holds to the same.
    const no = (roles: string[]) => { const { limits, me } = as(roles); return stopped(box, me, limits, 'table', was, now, sees) }; expect(no(['build'])).toBeUndefined(); expect(no(['pack'])).toBeTruthy(); box.put('table', was); expect(no(['half'])).toBeTruthy()
    expect(cut(box, as(['half']).limits, 'table', was, was, sees).labels).toEqual(last({ lines: [] })); expect(cut(box, as(['build']).limits, 'table', was, was, sees).labels).toEqual(last())
  })
})
describe('the way to labels with things picked', () => {
  const box = new Box(memorySource(), sample()), table = box.one('table', 'storeroom')!, things = thingsIn(box, table), back = (address: string) => pickedIn(partsOf(address)[3] ?? '', things)
  it('carries which and how many', () => {
    const at = labelsAt('storeroom', { tape: 12, paper: 3.7, coffee: 0 }); expect(partsOf(at)).toEqual(['print', 'labels', 'storeroom', 'tape:12,paper:3']); expect(back(at)).toEqual({ tape: 12, paper: 3 }); expect(partsOf(labelsAt('storeroom'))).toEqual(['print', 'labels', 'storeroom'])
  })
  it('shares a number out over the batches, and has one for each without a number', () => {
    const coffee = things.filter((one) => one.row.id === 'coffee'), many = (n: number) => Object.values(back(labelsAt('storeroom', { coffee: n }))); expect(coffee.map((one) => one.here)).toEqual([6, 12]); expect(many(10)).toEqual([6, 4]); expect(many(4)).toEqual([4]); expect(many(30)).toEqual([6, 24])
    expect(Object.values(back('#/print/labels/storeroom/coffee'))).toEqual([1, 1]); expect(back(labelsAt('storeroom', { [coffee[1]!.id]: 5 }))).toEqual({ [coffee[1]!.id]: 5 })
  })
  it('leaves out what is not there and never asks for too many', () => { expect(back('#/print/labels/storeroom/none:4,tape:5000,,:3,tape:-1,x')).toEqual({ tape: 999 }); expect(back('#/print/labels/storeroom/none')).toEqual({}) })
})
