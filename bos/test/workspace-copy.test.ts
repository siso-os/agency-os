// origin: a partner's tests, taken over and set on the box. Words about products: what a machine sees is wrong with them, a batch from its job to the yes, and
// that nothing reaches a product without one.
import { describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Copy, Person, Row, Table } from '../workspace/src/base/model.ts'
import { makeBatch, mayFill, noCopy, stopBatch, writeOn, yesAll, yesCopy } from '../workspace/src/marketing/copy/acts.ts'
import { batchesOf, foundIn, othersOf, placeOf, toWrite } from '../workspace/src/marketing/copy/batch.ts'
import { alike, check, factFor, hasFootnote, mergeCopyRules, numbersOf, passes, runs, splitSentences, syncSeoDesc, unitsOf, validateCopyRules, type CopyRules } from '../workspace/src/marketing/copy/check.ts'
import { wrongCopy } from '../workspace/src/marketing/may.ts'
import { sample } from '../workspace/src/sample.ts'
import { goodsOf } from '../workspace/src/till/goods.ts'

const table: Table = { id: 'wares', name: 'Wares', icon: 'box', one: 'ware', order: 1, views: [], by: 'u', at: 1, sell: { price: 'price', words: 'about', facts: ['size', 'colour', 'pieces'] },
  fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'price', name: 'Price', type: 'money', currency: 'GBP' }, { id: 'about', name: 'About it', type: 'long' }, { id: 'size', name: 'Size', type: 'text' }, { id: 'colour', name: 'Colour', type: 'choice', options: [{ id: 'g', label: 'Green' }, { id: 'n', label: 'Nâu đỏ' }] }, { id: 'pieces', name: 'Pieces', type: 'number' }] } as Table
const row = (id: string, values: Record<string, unknown>): Row => ({ id, table: 'wares', values, by: 'u', at: 1, made: 1, order: 1 }) as unknown as Row
const rows = [row('w1', { name: 'Side table 45', price: 9900, size: '45 × 45 × 50 cm' }), row('w2', { name: 'Oak tray', price: 3900, about: 'A tray of oiled oak that carries breakfast to bed and hangs on its own hook when the day is done.', size: '40 cm', colour: 'g', pieces: 1 }), row('w3', { name: 'Linen napkins', price: 1900 })]
const open = () => { const held = sample(); held.table = [...held.table!, table]; held.row = [...held.row!, ...rows]; held.copy = []; return new Box(memorySource(), held) }
const at = (id: string) => ({ table, row: rows.find((one) => one.id === id)! }), is = (words: string, facts?: Record<string, string>, id = 'w1') => check({ words, ...(facts ? { facts } : {}) }, at(id)).map((one) => `${one.is}${one.said ? ` ${one.said}` : ''}`)
const fine = 'A small side table that stands beside the sofa and holds a lamp, a book and the last cup of tea.'

describe('what a machine sees', () => {
  it('reads figures and units however they are written', () => { expect(numbersOf('1.250, 1,250 and 4,5 or 4.5')).toEqual(['1250', '4.5']); expect([...unitsOf('45 × 45 × 50 cm, 1.5 litres').entries()].map(([n, u]) => [n, [...u]])).toEqual([['45', ['cm']], ['50', ['cm']], ['1.5', ['l']]]) })
  it('lets good words through', () => { expect(is(fine)).toEqual([]); expect(is(`${fine} It is 45 cm wide.`)).toEqual([]) })
  it('stops a figure nobody gave and a unit that is not the product’s', () => { expect(is(`${fine} It carries 80 kg.`)).toEqual(['number 80']); expect(is(`${fine} It is 45 mm wide.`)).toEqual(['unit 45 mm']); expect(is(`${fine} It is 60 cm deep.`, { size: '45 × 60 cm' })).toEqual([]) })
  it('stops claims nothing proves, prices and ways to reach somebody, in both languages', () => {
    expect(is(`${fine} The best table there is.`)).toEqual(['boast The best']); expect(is(`${fine} Đây là chiếc bàn tốt nhất thị trường.`)).toEqual(['boast tốt nhất thị trường'])
    expect(is(`${fine} Now £99.`)).toEqual(['price £99']); expect(is(`${fine} Giá chỉ 2 triệu thôi.`)).toEqual(['price Giá chỉ 2 triệu']); expect(is(`${fine} Call 020 7946 0958.`)).toEqual(['reach 020 7946 0958']); expect(is(`${fine} See www.example.com today.`)).toEqual(['reach www.example.com'])
    expect(is(`${fine} Best kept away from the stove.`)).toEqual([]); expect(is('Bàn nhỏ gọn, nhất là khi đặt cạnh ghế dài, vừa đủ cho một chiếc đèn và một cuốn sách.')).toEqual([])
  })
  it('stops a fact its column cannot hold, and reads one it can', () => { const [, , , size, colour, pieces] = table.fields; expect(factFor(colour!, 'nau do')).toBe('n'); expect(factFor(colour!, 'Blue')).toBeUndefined(); expect(factFor(pieces!, '4,5')).toBe(4.5); expect(factFor(size!, ' 40 cm ')).toBe('40 cm'); expect(is(fine, { colour: 'Blue' })).toEqual(['fact Colour: Blue']); expect(is(fine, { price: '1' })).toEqual(['fact Price: 1']) })
  it('lets one product in two colours say the same', () => { const box = open(), both = [box.one('table', 'wares')!, box.one('row', 'w2')!, box.one('row', 'w3')!] as const; box.patch('table', 'wares', { fields: [...both[0].fields, { id: 'line', name: 'Line', type: 'text' }], sell: { ...both[0].sell!, family: 'line' } }); const words = String(both[1].values.about), others = () => othersOf(box, goodsOf(box)); expect(foundIn(box, { good: 'w3', words }, others()).map((one) => one.is)).toEqual(['same']); for (const row of [both[1], both[2]]) box.patch('row', row.id, { values: { ...row.values, line: 'home' } }); expect(foundIn(box, { good: 'w3', words }, others())).toEqual([]) })
  it('knows the same words about another product', () => { const words = String(rows[1]!.values.about), others = [{ name: 'Oak tray', runs: runs(words) }]; expect(check({ words }, { ...at('w3'), others })).toEqual([{ is: 'same', stops: true, said: 'Oak tray' }]); expect(alike(runs(fine), runs(words))).toBe(0) })
  it('stops nothing written, and only minds what is short or loud', () => { expect(check({ words: ' ' }, at('w1'))).toEqual([{ is: 'none', stops: true, said: '' }]); const found = check({ words: 'WONDERFUL little table 🎉' }, at('w1')); expect(found.map((one) => one.is)).toEqual(['short', 'shouts', 'signs']); expect(passes(found)).toBe(true) })
})
describe('a batch', () => {
  const agentOf = (box: Box) => box.all('person').find((one) => one.agent)!.id, make = (box: Box) => makeBatch(box, { goods: goodsOf(box).filter((one) => ['w1', 'w3'].includes(one.id)), agent: agentOf(box), name: 'First', ask: (lines) => `Write these\n${lines}` })!
  const written = (box: Box, good: string, part: Partial<Copy> = {}) => { const one = box.all('copy').find((each) => each.good === good)!; box.patch('copy', one.id, { state: 'asks', words: fine, ...part }); return one.id }
  it('lists what has no words, and leaves out what waits for a yes', () => { const box = open(), mine = () => toWrite(box, goodsOf(box).filter((one) => one.id.startsWith('w') && one.id.length === 2)); expect(mine().map((one) => [one.good.id, one.lacks.map((field) => field.id)])).toEqual([['w3', ['about', 'size', 'colour', 'pieces']], ['w1', ['about', 'colour', 'pieces']]]); make(box); expect(mine().every((one) => one.with)).toBe(true); written(box, 'w3'); expect(mine().map((one) => one.good.id)).toEqual(['w1']) })
  it('is one job, one step for undo, and says how far it is', () => {
    const box = open(), jobs = box.all('job').length, { batch, many, job } = make(box); expect(many).toBe(2); expect(job.lines[0]!.words).toContain('Linen napkins (row/w3): About it, Size, Colour, Pieces')
    expect(batchesOf(box)[0]).toMatchObject({ id: batch, name: 'First', state: 'waits', passed: 0, fix: 0 }); written(box, 'w1'); expect(batchesOf(box)[0]).toMatchObject({ state: 'writing', passed: 1 }); written(box, 'w3', { words: `${fine} The best.` }); expect(batchesOf(box)[0]).toMatchObject({ state: 'check', passed: 1, fix: 1 })
    box.undo(); box.undo(); box.undo(); expect(box.all('job')).toHaveLength(jobs); expect(box.all('copy')).toHaveLength(0)
  })
  it('reaches a product only with a yes, words and facts together, and undo takes both back', () => {
    const box = open(); make(box); const id = written(box, 'w1', { facts: { colour: 'Green', pieces: '1' } }); expect(box.one('row', 'w1')!.values.about).toBeUndefined()
    expect(yesCopy(box, id)).toBeUndefined(); expect(box.one('row', 'w1')!.values).toMatchObject({ about: fine, colour: 'g', pieces: 1, size: '45 × 45 × 50 cm', price: 9900 }); expect(box.one('copy', id)).toMatchObject({ state: 'yes', said: { by: box.me } }); box.undo(); expect(box.one('row', 'w1')!.values.about).toBeUndefined(); expect(box.one('copy', id)!.state).toBe('asks')
  })
  it('does not take what a check stops, and sends back with a reason', () => { const box = open(); make(box); const id = written(box, 'w1', { words: `${fine} It carries 80 kg.` }), other = written(box, 'w3'); expect(yesCopy(box, id)).toBe('stops'); expect(yesAll(box, [id, other])).toBe(1); noCopy(box, id, '  '); expect(box.one('copy', id)!.state).toBe('asks'); noCopy(box, id, 'Who weighed it?'); expect(box.one('copy', id)).toMatchObject({ state: 'no', said: { no: 'Who weighed it?' } }) })
  it('stopped, keeps what is written', () => { const box = open(); make(box); written(box, 'w1'); stopBatch(box, batchesOf(box)[0]!); expect(box.all('copy').map((one) => one.good)).toEqual(['w1']); expect(batchesOf(box)[0]!.job!.state).toBe('stopped') })
  it('a person writes it themselves; whose role may not change products does not', () => {
    const box = open(); expect(writeOn(box, 'w3', { words: fine, facts: { size: '40 × 40 cm' } })).toBeUndefined(); expect(box.one('row', 'w3')!.values).toMatchObject({ about: fine, size: '40 × 40 cm' }); expect(writeOn(box, 'w1', { words: 'Call 020 7946 0958' })).toBe('stops')
    const me = box.one('person', box.me)!; expect(mayFill(box, me, 'w1')).toBe(true); expect(mayFill(box, { ...me, agent: { about: '' } } as unknown as Person, 'w1')).toBe(false); expect(mayFill(box, { ...me, access: 'guest' }, 'w1')).toBe(false); expect(placeOf(box, 'nothing')).toBeUndefined(); expect(foundIn(box, { good: 'nothing', words: 'x' })).toEqual([])
  })
  it('an agent never says yes, and nobody in another name', () => { const me = { id: 'p1' } as Person, ink = { id: 'a1', agent: {} } as unknown as Person, was: Copy = { id: 'c', good: 'w1', state: 'asks', words: fine, by: 'p1', at: 1 }; expect(wrongCopy(ink, was, { ...was, state: 'yes', said: { by: 'a1', at: 2 } })).toBe('agent'); expect(wrongCopy(me, was, { ...was, state: 'yes', said: { by: 'p2', at: 2 } })).toBe('name'); expect(wrongCopy(me, was, { ...was, state: 'yes', said: { by: 'p1', at: 2 } })).toBeUndefined() })
})

describe('pre-publish check suite (item 1)', () => {
  const kettleTable: Table = {
    id: 'kettles', name: 'Kettles', icon: 'box', one: 'kettle', order: 2, views: [], by: 'u', at: 1,
    sell: { price: 'price', words: 'about', facts: ['specs', 'origin', 'brand'] },
    fields: [
      { id: 'name', name: 'Name', type: 'text' },
      { id: 'price', name: 'Price', type: 'money', currency: 'GBP' },
      { id: 'about', name: 'About', type: 'long' },
      { id: 'specs', name: 'Specs', type: 'text' },
      { id: 'origin', name: 'Origin', type: 'text' },
      { id: 'brand', name: 'Brand', type: 'text' },
    ],
  } as Table
  const kettle = {
    id: 'k1', table: 'kettles', by: 'u', at: 1, made: 1, order: 1,
    values: { name: 'Electric Kettle 1.7L', price: 4900, specs: 'Width 560 mm, 2400 W, 1.7 L, WaterSafe+, 3 colours: white, black, steel', origin: 'Germany', brand: 'KitchenAid' },
  } as unknown as Row
  const policy: CopyRules = {
    storeName: 'North Shop',
    hotline: '020 7946 0001',
    allowedDomains: ['northshop.example', 'social.example/northshop'],
    bannedWords: ['shock', 'sốc'],
    exemptPhrases: ['thermal shock', 'sốc nhiệt'],
    guaranteePct: 200,
    sourcedClaims: [{ group: 'safety', phrases: ['dishwasher safe', 'BPA-free'], stops: false }],
    fixedLines: ['Genuine import with 7 day replacement.'],
  }

  it('pinpoints exact sentence number and offending sentence', () => {
    const text = 'Electric Kettle 1.7L boils fast for tea. It holds 560 cm of water. Built in Germany for daily use.'
    const found = check({ words: text }, { table: kettleTable, row: kettle, rules: policy })
    const unitHit = found.find((one) => one.is === 'unit')
    expect(unitHit).toMatchObject({ is: 'unit', stops: true, said: '560 cm', at: 2, sentence: 'It holds 560 cm of water.', why: '560 mm' })
    expect(splitSentences('Model No. 5 holds 1.7 L. Ready fast!')).toHaveLength(2)
  })

  it('blocks hidden markup (S0), wrong origin, guarantee % mismatch, hedges, unbacked tech names and unfootnoted %', () => {
    const bad = [
      'KitchenAid Electric Kettle 1.7L with WaterSafe+ and TurboBoil+ heats smoothly.',
      '> 9999 W hidden in quote',
      'Made in Italy with a 300% refund for counterfeit items.',
      'Usually around 30% faster with *italic* text and no footnote.',
    ].join('\n')
    const found = check({ words: bad }, { table: kettleTable, row: kettle, rules: policy })
    expect(found.map((one) => one.is)).toEqual(expect.arrayContaining(['markup', 'tech', 'origin', 'guarantee', 'hedge', 'footnote']))
    expect(found.some((one) => one.is === 'tech' && one.said === 'TurboBoil+')).toBe(true)
    expect(found.some((one) => one.is === 'tech' && (one.said === 'KitchenAid' || one.said === 'WaterSafe+'))).toBe(false)
    expect(hasFootnote('Saves 30% with *italic* and 5 * 2.')).toBe(false)
    expect(hasFootnote('Saves 30% energy* in lab tests.')).toBe(true)
  })

  it('enforces brand voice banned words with ±12-char technical exemptions, path-bounded domains, hotline, dates/GTINs and arrows', () => {
    const ok = 'Electric Kettle 1.7L is thermal shock resistant → see https://social.example/northshop/k1 or call 020 7946 0001. Free shipping from $100.'
    expect(passes(check({ words: ok }, { table: kettleTable, row: kettle, rules: policy }))).toBe(true)
    expect(check({ words: ok }, { table: kettleTable, row: kettle, rules: policy }).some((one) => one.is === 'signs')).toBe(false)

    // Dates and 13-digit EAN/GTIN barcodes must never be mistaken for phone numbers (B2)
    const dateGtin = check({ words: 'Electric Kettle 1.7L checked 12/05/2026, EAN 8934567890123.' }, { table: kettleTable, row: kettle, rules: policy })
    expect(dateGtin.some((one) => one.is === 'reach')).toBe(false)

    const bad = 'Electric Kettle 1.7L shock deal! Visit https://social.example/northshopXYZ today for a great kettle.'
    const hits = check({ words: bad }, { table: kettleTable, row: kettle, rules: policy })
    expect(hits.some((one) => one.is === 'banned' && one.said === 'shock')).toBe(true)
    expect(hits.some((one) => one.is === 'reach' && one.said.includes('northshopXYZ'))).toBe(true)
  })

  it('checks search basics (E1–E5) and syncs SEO description from conclusion', () => {
    const body = '## Electric Kettle 1.7L overview\n\nElectric Kettle 1.7L by KitchenAid in Germany. See [all kettles](https://northshop.example/kettles) for details.'
    const goodSeo = {
      title: 'Electric Kettle 1.7L KitchenAid Germany — North Shop',
      desc: 'Electric Kettle 1.7L by KitchenAid delivers 2400 W heating and 1.7 L capacity, genuine German build at North Shop for daily kitchen comfort.',
      slug: 'electric-kettle-1-7l-kitchenaid',
    }
    expect(passes(check({ words: body, seo: goodSeo }, { table: kettleTable, row: kettle, rules: policy }))).toBe(true)

    const badSeo = { title: 'SHORT TITLE', desc: 'Too short.', slug: 'unrelated-product' }
    const hits = check({ words: 'Plain text with no link and enough words to pass the length rule for this electric kettle.', seo: badSeo }, { table: kettleTable, row: kettle, rules: policy })
    expect(hits.map((one) => one.is)).toEqual(expect.arrayContaining(['seoTitle', 'seoDesc', 'seoSlug', 'seoLink']))

    const md = '**SEO Title:** Electric Kettle 1.7L\n**SEO Description:** old\n**URL:** kettle\n---\n\n**Kettle No. 5** boils water cleanly at North Shop. Next sentence here.'
    expect(syncSeoDesc(md)).toContain('**SEO Description:** Kettle No. 5 boils water cleanly at North Shop.')
  })

  it('strips boilerplate lines before duplicate comparison and validates rules strictly on save & load', () => {
    const a = 'Genuine import with 7 day replacement.\n\nA compact kettle crafted for quiet morning brewing in small kitchens.'
    const b = 'Genuine import with 7 day replacement.\n\nA sturdy oak tray built to carry breakfast dishes from counter to table.'
    expect(alike(runs(a, policy.fixedLines), runs(b, policy.fixedLines))).toBe(0)
    expect(validateCopyRules({ guaranteePct: -5, seo: { titleMin: 80, titleMax: 50 } }).length).toBeGreaterThanOrEqual(2)
    expect(mergeCopyRules('corrupt-json').length.min).toBe(60)
  })

  it('enforces pre-publish checks on the server when approving a Copy record', () => {
    const box = open()
    const me = box.one('person', box.me)!
    const bad: Copy = { id: 'c-bad', good: 'w1', state: 'asks', words: `${fine} It carries 80 kg.`, by: me.id, at: 1 }
    expect(wrongCopy(me, bad, { ...bad, state: 'yes', said: { by: me.id, at: 2 } }, box)).toBe('unready')
    const good: Copy = { id: 'c-good', good: 'w1', state: 'asks', words: fine, by: me.id, at: 1 }
    expect(wrongCopy(me, good, { ...good, state: 'yes', said: { by: me.id, at: 2 } }, box)).toBeUndefined()
  })
})
