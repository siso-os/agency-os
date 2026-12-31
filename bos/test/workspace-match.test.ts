// origin: a partner's matching engine and its tests, taken over as code. Every name, brand and code here is made up. The set at the end is the promise: not one
// pair that is another thing is ever offered, and all the right ones are found.
import { describe, expect, it } from 'vitest'
import { alike, findGtin, gtin, lettersOnly, numbersIn, tailColour } from '../workspace/src/supply/match/codes.ts'
import { across, coloursIn, setOf, sideOf, type Cells } from '../workspace/src/supply/match/side.ts'
import { score, type Chip, type Verdict } from '../workspace/src/supply/match/score.ts'
import { indexOf, knownOf, matchAll, type Ours, type Theirs } from '../workspace/src/supply/match/search.ts'

const BRANDS = ['Fornello', 'Brasa', 'Kelda', 'Tavola Tavola', 'Orrin', 'Juva'], ours = (name: string, brand?: string, more: Partial<Ours> = {}): Ours => ({ id: more.id ?? name, name, codes: [], ...(brand ? { brand } : {}), ...more })
const KNOWN = knownOf(BRANDS.map((one) => ours(one, one)), ['Zilvo', 'Magnar']), theirs = (name: string, more: Partial<Cells> = {}, seller = 'Harbour Trading') => sideOf(KNOWN, { name, ...more }, seller)
const ask = (line: string | ReturnType<typeof theirs>, thing: Ours, taught?: Chip[]): Verdict => score(typeof line === 'string' ? theirs(line) : line, sideOf(KNOWN, thing), taught ? { taught: new Set(taught) } : {})
const point = (verdict: Verdict, of: string) => verdict.points.find((one) => one.of === of || one.fact === of)
const GOOD = '4006381333931', OTHER = '5012345678900'

describe('codes', () => {
  it('knows a good number under the bars, whatever its length', () => {
    expect(gtin(GOOD)).toBe(`0${GOOD}`); expect(gtin('036000291452')).toBe('00036000291452'); expect(gtin('0036000291452')).toBe('00036000291452')
    for (const bad of ['4006381333932', '12345', '', '0000000000000', '2012345678903', undefined]) expect(gtin(bad)).toBeUndefined()
  })
  it('finds it under its heading, in a loose cell, as the code or in the name, and not eight figures in a loose cell', () => {
    expect(findGtin({ barcode: GOOD })).toBe(GOOD); expect(findGtin({ cells: ['12', GOOD] })).toBe(GOOD); expect(findGtin({ code: GOOD })).toBe(GOOD); expect(findGtin({ name: `Kettle ${GOOD} steel` })).toBe(GOOD)
    expect(findGtin({ cells: ['96385074'] })).toBeUndefined(); expect(gtin('96385074')).toBeTruthy()
  })
  it('reads a model written as a plain number, and no measure, price, phone or year', () => {
    expect(numbersIn('Tavola Tavola 10576 Nest')).toEqual(['10576']); expect(numbersIn('Air 12000 BTU 2024, 10000 mAh, 1.200.000 đ, 0912345678')).toEqual([])
  })
  it('reads a code in letters only when it is written as one', () => {
    expect(lettersOnly('H-AA-BBEC')).toBe('HAABBEC'); for (const word of ['Premium', 'BLACK', 'INOX', 'Kilburn', 'AB']) expect(lettersOnly(word)).toBeUndefined()
  })
  it('says how alike two names are', () => { expect(alike('kettle z4', 'kettle z4 steel')).toBe(100); expect(alike('kettle', 'umbrella')).toBeLessThan(60) })
})

describe('what a name says', () => {
  it('a size with a sign or a word before it', () => { expect(across('Chảo Ø24 chống dính')).toEqual([240]); expect(across('Nồi phi 20')).toEqual([200]); expect(across('Chảo đường kính 28cm')).toEqual([280]); expect(across('Pot size 160 mm')).toEqual([160]); expect(across('Mug size M')).toEqual([]) })
  it('how many make a set', () => {
    expect(setOf('Bộ 3 nồi inox')).toEqual([3]); expect(setOf('Set 6 ly thủy tinh')).toEqual([6]); expect(setOf('Set of 6 mugs')).toEqual([6]); expect(setOf('Cookware: includes 3 pots + 1 pan')).toEqual([4]); expect(setOf('Bộ 28cm chảo')).toEqual([]); expect(setOf('Nồi 1 lớp')).toEqual([])
  })
  it('the colour a code ends in', () => { expect(tailColour('CH3011BK')).toBe('black'); expect(tailColour('CH3011RD')).toBe('red'); expect(tailColour('PAN28')).toBeUndefined() })
  it('colours in several languages, and no word that is something else there', () => {
    for (const [text, colour] of [['Kettle black', 'black'], ['Ấm màu đen', 'black'], ['Wasserkocher schwarz', 'black'], ['Bouilloire noire bleu', 'blue'], ['Tetera roja azul', 'blue'], ['电热水壶 黑色', 'black'], ['Ghế xanh dương', 'blue'], ['Ly vàng hồng', 'rose gold']]) expect([...coloursIn(text!, false)]).toEqual([colour])
    expect([...coloursIn('Máy sữa rot', false)]).toEqual([]); expect([...coloursIn('Web cam holder', false)]).toEqual([]); expect([...coloursIn('Topf für den Herd', false)]).toEqual([])
  })
  it('measures as each country writes them', () => {
    const litres = (name: string) => [...theirs(name).measures.get('volume') ?? []]
    expect(litres('Kettle 1.7 l')).toEqual([1700]); expect(litres('Ấm 1,7L')).toEqual([1700]); expect(litres('Bình 2.000ml')).toEqual([2000]); expect(litres('Bottle 50 cl')).toEqual([500]); expect([...theirs('Rug 10 inch').measures.get('length')!]).toEqual([254]); expect([...theirs('Drive 2 TB').measures.get('storage')!]).toEqual([2048])
  })
  it('a rating or a year is no code', () => { for (const name of ['Grinder Orrin 12000 BTU 2024', 'Lamp 10000 mAh 2023', 'Pan 28x28cm L14cm 220V']) expect([...theirs(name).codes]).toEqual([]) })
})

describe('the brand is a gate', () => {
  it('another brand is a no, whether we carry it or not', () => {
    expect(ask('Meat grinder ZILVO', ours('Meat grinder Kelda', 'Kelda'))).toMatchObject({ heap: 'none', reason: { why: 'differs' } }); expect(point(ask('Meat grinder ZILVO', ours('Meat grinder Kelda', 'Kelda')), 'brand')).toMatchObject({ is: 'differs', why: 'brand-other' })
    expect(ask('Meat grinder Brasa CH3011BK', ours('Meat grinder Kelda', 'Kelda')).heap).toBe('none'); expect(ask(theirs('Meat grinder CH3011BK', { brand: 'Nobody Knows' }), ours('Meat grinder Brasa', 'Brasa', { models: ['CH3011BK'] })).heap).toBe('none')
  })
  it('one brand and one model are sure', () => { const one = ask('Máy xay thịt đa năng BRASA CH3011BK', ours('Meat grinder Brasa', 'Brasa', { models: ['CH3011BK'] })); expect(one).toMatchObject({ heap: 'sure', how: 'model' }); expect(one.score).toBeGreaterThanOrEqual(95) })
  it('a line that names none is not offered by its model', () => { expect(ask('Meat grinder CH3011BK', ours('Meat grinder Brasa', 'Brasa', { models: ['CH3011BK'] }))).toMatchObject({ heap: 'none', reason: { why: 'brand' } }) })
  it('a brand known only from whose list it is makes it a look', () => { expect(ask(theirs('Pot Original Profi 5 pcs', {}, 'Fornello GmbH'), ours('Pot Fornello Original Profi 5 pcs', 'Fornello'))).toMatchObject({ heap: 'look' }) })
  it('knows a brand written another way', () => { for (const name of ['Grinder TAVOLA-TAVOLA 800W', 'Grinder TavolaTavola 800W', 'Grinder Tavola & Tavola 800W']) expect(point(ask(name, ours('Grinder Tavola Tavola 800W', 'Tavola Tavola')), 'brand')!.is).toBe('same') })
  it('a brand that looks like a code is no model', () => { const known = knownOf([ours('Lock', '2LOCK')]); expect([...sideOf(known, { name: '2LOCK box 20cm' }).codes]).toEqual([]) })
})

describe('the model', () => {
  it('another one is a no, and one that says a little more is near', () => {
    const black = ours('Meat grinder Brasa CH3011BK', 'Brasa', { models: ['CH3011BK'] })
    expect(point(ask('Meat grinder Brasa MQ5000', black), 'model')).toMatchObject({ is: 'differs' }); expect(point(ask('Meat grinder Brasa CH3011', black), 'model')).toMatchObject({ is: 'missing', why: 'model-near' })
  })
  it('two plain numbers that begin alike are two things', () => { expect(point(ask('Pot Fornello 10576', ours('Pot Fornello 105761', 'Fornello')), 'model')!.is).toBe('differs') })
  it('two numbers that share none are refused, whatever the names say', () => {
    const nest = ours('Bộ dụng cụ nấu ăn 3 món Tavola Tavola 10576 Nest', 'Tavola Tavola'), one = ask('Bộ 3 món dụng cụ nướng BBQ Tavola Tavola 2000004 Grillo', nest)
    expect(one.heap).toBe('none'); expect(point(one, 'model')).toMatchObject({ is: 'differs', theirs: ['2000004'], ours: ['10576'] }); expect(ask('Bộ 3 món dụng cụ nấu ăn Tavola Tavola 10576 Nest', nest)).toMatchObject({ heap: 'sure', how: 'model' })
  })
  it('without a code the words that name it have to share one, and then a person looks', () => {
    expect(ask('Rice cooker Fornello Alpha 3 pcs', ours('Rice cooker Fornello Beta 3 pcs', 'Fornello')).heap).toBe('none'); expect(ask('Air fryer Fornello Vitaquick 5L', ours('Air fryer Fornello Vitaquick 5L', 'Fornello')).heap).toBe('look')
  })
  it('what stands behind the slash counts', () => {
    const fifty = ours('Blender Orrin HR2041/50', 'Orrin'); expect(ask('Blender Orrin HR2041/10', fifty).heap).toBe('none'); expect(ask('Blender Orrin HR2041', fifty).heap).toBe('look'); expect(ask('Blender Orrin HR2041/50', fifty).heap).toBe('sure')
  })
  it('a code in letters is read under its own brand only', () => {
    const known = knownOf([ours('Juicer', 'Juva', { models: ['H-AA-BBEC'] })]); expect([...sideOf(known, { name: 'Juva juicer H AA BBEC' }).codes]).toEqual(['HAABBEC']); expect([...sideOf(known, { name: 'juicer H AA BBEC' }).codes]).toEqual([])
  })
  it('the second and the third of a name are two things', () => { expect(ask('Speaker Orrin Emberton II', ours('Speaker Orrin Emberton III', 'Orrin')).heap).toBe('none') })
})

describe('anything that differs is a no, even with one brand and one model', () => {
  const red = ours('Nồi Fornello Adamo ADA100 24cm màu đỏ', 'Fornello', { models: ['ADA100'] })
  it('is sure when all agree', () => { expect(ask('Nồi Fornello Adamo ADA100 24cm màu đỏ', red)).toMatchObject({ heap: 'sure', how: 'model' }); expect(ask('Pot Fornello Adamo ADA100 24 cm red', red)).toMatchObject({ heap: 'sure' }) })
  it.each([['colour', 'Nồi Fornello Adamo ADA100 24cm màu đen'], ['length', 'Nồi Fornello Adamo ADA100 20cm màu đỏ'], ['length', 'Nồi Fornello Adamo ADA100 Ø20 màu đỏ'], ['kind', 'Nắp nồi Fornello Adamo ADA100 24cm màu đỏ'], ['kind', 'Chảo Fornello Adamo ADA100 24cm màu đỏ'], ['set', 'Bộ 3 nồi Fornello Adamo ADA100 24cm màu đỏ']])('another %s: %s', (of, line) => { const one = ask(line, red); expect(one.heap).toBe('none'); expect(point(one, of)!.is).toBe('differs') })
  it('another unit or another pack', () => { const box = ours('Pot Fornello ADA100', 'Fornello', { unit: 'piece', pack: 1 }); expect(ask(theirs('Pot Fornello ADA100', { unit: 'thùng' }), box).heap).toBe('none'); expect(ask(theirs('Pot Fornello ADA100', { unit: 'chiếc', pack: 24 }), box).heap).toBe('none'); expect(ask(theirs('Pot Fornello ADA100', { unit: 'pcs', pack: 1 }), box).heap).toBe('sure') })
  it('a spare part is not the machine', () => { expect(point(ask('Replacement jar Orrin blender HR2041', ours('Blender Orrin HR2041', 'Orrin')), 'kind')).toMatchObject({ is: 'differs', why: 'apart' }); expect(ask('Lõi ấm máy ép chậm Juva H320N', ours('Máy ép chậm Juva H320N', 'Juva')).heap).toBe('none') })
  it.each([['Bát tô Orrin EL-1234', 'Thố sứ Orrin EL-1234'], ['Máy tiệt trùng bình sữa sấy khô Orrin FB-1', 'Máy hút đệm diệt khuẩn Orrin FB-1'], ['Nồi lẩu điện Orrin SH-123', 'Nồi inox Orrin SH-123'], ['Đầu bàn chải Orrin HX6064', 'Bàn chải điện Orrin HX6064'], ['Máy sấy tóc Orrin HP8100', 'Máy sấy quần áo Orrin HP8100'], ['Đĩa sứ Orrin EL-77', 'Bát sứ Orrin EL-77'], ['Đũa inox Orrin EL-88', 'Thìa inox Orrin EL-88'], ['Hair dryer Orrin HP8100', 'Clothes dryer Orrin HP8100']])('near kinds stay apart: %s, %s', (line, thing) => { const one = ask(line, ours(thing, 'Orrin')); expect(one.heap).toBe('none'); expect(point(one, 'kind')!.is).toBe('differs') })
  it('a family goes with its members, and two words for one kind agree', () => { expect(ask('Máy xay Orrin HR1234 800W', ours('Máy xay thịt Orrin HR1234 800W', 'Orrin')).heap).toBe('sure'); expect(ask('Bát sứ Orrin EL-9999', ours('Chén sứ Orrin EL-9999', 'Orrin')).heap).toBe('sure') })
})

describe('what only one side says', () => {
  it('a size the line has and we do not is a look', () => { expect(ask('Pot Fornello Adamo ADA100 24cm', ours('Pot Fornello Adamo ADA100', 'Fornello', { models: ['ADA100'] }))).toMatchObject({ heap: 'look', how: 'name', reason: { why: 'lone' } }) })
  it('a colour in our own column alone is carried by the code; one in our name is a look', () => { expect(ask('Pot Fornello Adamo ADA100', ours('Pot Fornello Adamo ADA100', 'Fornello', { colour: 'red' })).heap).toBe('sure'); expect(ask('Pot Fornello Adamo ADA100', ours('Pot Fornello Adamo ADA100 red', 'Fornello')).heap).toBe('look') })
})

describe('the bars', () => {
  it('are sure whatever the names say, and two that differ keep a model from being sure', () => {
    expect(ask(theirs('Something', { barcode: GOOD }), ours('Meat grinder Kelda', 'Kelda', { barcode: GOOD }))).toMatchObject({ heap: 'sure', how: 'barcode', score: 100 })
    expect(ask(theirs('Grinder Brasa CH3011BK', { barcode: GOOD }), ours('Grinder Brasa', 'Brasa', { models: ['CH3011BK'], barcode: OTHER })).heap).toBe('look')
  })
  it('with another brand are a look, and on a set against one piece nothing', () => {
    expect(ask(theirs('Grinder Zilvo', { barcode: GOOD }), ours('Grinder Kelda', 'Kelda', { barcode: GOOD }))).toMatchObject({ heap: 'look', score: 90 }); expect(ask(theirs('Set of 3 pots Kelda', { barcode: GOOD }), ours('Pot Kelda', 'Kelda', { barcode: GOOD })).heap).toBe('none')
  })
})

describe('what a refusal teaches', () => {
  const red = ours('Pot Fornello Adamo ADA100 red', 'Fornello')
  it('has to be said and agree from then on', () => { expect(ask('Pot Fornello Adamo ADA100', red).heap).toBe('look'); expect(ask('Pot Fornello Adamo ADA100', red, ['colour'])).toMatchObject({ heap: 'none', reason: { why: 'taught', chip: 'colour' } }); expect(ask('Pot Fornello Adamo ADA100 red', red, ['colour']).heap).toBe('sure') })
})

describe('the promise', () => {
  const pairs: [line: string, thing: string, brand: string, model: string, same: boolean][] = [
    ['Nồi Fornello Adamo ADA100 24cm màu đỏ', 'Nồi Fornello Adamo ADA100 24cm đỏ', 'Fornello', 'ADA100', true], ['Nồi Fornello Adamo ADA100 24cm màu xanh', 'Nồi Fornello Adamo ADA100 24cm đỏ', 'Fornello', 'ADA100', false], ['Nồi Fornello Adamo ADA100 20cm', 'Nồi Fornello Adamo ADA100 24cm', 'Fornello', 'ADA100', false],
    ['Chảo chống dính Fornello PRO28 28cm', 'Chảo chống dính Fornello PRO28 28cm', 'Fornello', 'PRO28', true], ['Chảo chống dính Fornello PRO24 24cm', 'Chảo chống dính Fornello PRO28 28cm', 'Fornello', 'PRO28', false], ['Nắp kính Fornello PRO28 28cm', 'Chảo chống dính Fornello PRO28 28cm', 'Fornello', 'PRO28', false],
    ['Bình giữ nhiệt Orrin THERMO1 1L đen', 'Bình giữ nhiệt Orrin THERMO1 1L đen', 'Orrin', 'THERMO1', true], ['Bình giữ nhiệt Orrin THERMO1 0,5L đen', 'Bình giữ nhiệt Orrin THERMO1 1L đen', 'Orrin', 'THERMO1', false], ['Bình giữ nhiệt Orrin THERMO1 1L bạc', 'Bình giữ nhiệt Orrin THERMO1 1L đen', 'Orrin', 'THERMO1', false],
    ['Bộ 3 nồi Kelda Diadem DIA30', 'Bộ 3 nồi Kelda Diadem DIA30', 'Kelda', 'DIA30', true], ['Bộ 5 nồi Kelda Diadem DIA30', 'Bộ 3 nồi Kelda Diadem DIA30', 'Kelda', 'DIA30', false], ['Máy xay thịt Brasa CH3011BK', 'Máy xay thịt Brasa CH3011BK', 'Brasa', 'CH3011BK', true], ['Máy xay thịt Brasa CH3011RD', 'Máy xay thịt Brasa CH3011BK', 'Brasa', 'CH3011BK', false],
    ['Máy xay thịt Brasa MQ5000', 'Máy xay thịt Brasa CH3011BK', 'Brasa', 'CH3011BK', false], ['Nồi áp suất Fornello Vita VQ100 4,5L', 'Nồi áp suất Fornello Vita VQ100 4,5L', 'Fornello', 'VQ100', true], ['Nồi áp suất Fornello Vita VQ100 6L', 'Nồi áp suất Fornello Vita VQ100 4,5L', 'Fornello', 'VQ100', false], ['Nồi Fornello Vita VQ100', 'Chảo Fornello Vita VQ100', 'Fornello', 'VQ100', false],
    ['Dao bếp Orrin Pro ZP200 20cm', 'Dao bếp Orrin Pro ZP200 20cm', 'Orrin', 'ZP200', true], ['Dao bếp Orrin Pro ZP200 16cm', 'Dao bếp Orrin Pro ZP200 20cm', 'Orrin', 'ZP200', false], ['Dao bếp Orrin Pro ZP200 phi 20', 'Dao bếp Orrin Pro ZP200 16cm', 'Orrin', 'ZP200', false],
    // The same in other languages, and across them.
    ['Pressure cooker Fornello Vita VQ100 4.5 l', 'Nồi áp suất Fornello Vita VQ100 4,5L', 'Fornello', 'VQ100', true], ['Chef knife Orrin Pro ZP200 20 cm', 'Dao bếp Orrin Pro ZP200 20cm', 'Orrin', 'ZP200', true], ['Isolierflasche Orrin THERMO1 1 l schwarz', 'Bình giữ nhiệt Orrin THERMO1 1L đen', 'Orrin', 'THERMO1', true], ['Isolierflasche Orrin THERMO1 1 l rot', 'Bình giữ nhiệt Orrin THERMO1 1L đen', 'Orrin', 'THERMO1', false],
    ['Orrin THERMO1 保温瓶 1L 黑色', 'Vacuum flask Orrin THERMO1 1L black', 'Orrin', 'THERMO1', true], ['Orrin THERMO1 保温瓶 1L 红色', 'Vacuum flask Orrin THERMO1 1L black', 'Orrin', 'THERMO1', false], ['T-shirt Kelda KT550 black 3 pack', 'T-shirt Kelda KT550 white', 'Kelda', 'KT550', false], ['External drive Juva JD900 2TB', 'External drive Juva JD900 4TB', 'Juva', 'JD900', false],
  ]
  const said = pairs.map(([line, thing, brand, model, same]) => ({ line, same, verdict: ask(line, ours(thing, brand, { models: [model] })) }))
  it('never offers one that is another thing', () => { for (const one of said.filter((each) => !each.same)) expect(one.verdict.heap, one.line).toBe('none') })
  it('finds every right one, and is sure of it', () => { for (const one of said.filter((each) => each.same)) expect(one.verdict.heap, one.line).toBe('sure') })
})

describe('a whole list', () => {
  const things = [ours('Kettle Kelda KT17 1.7L black', 'Kelda', { id: 'kt17', models: ['KT17'], codes: ['A-100'] }), ours('Kettle Kelda KT15 1.5L', 'Kelda', { id: 'kt15', models: ['KT15'], codes: ['A-101'] }), ours('Toaster Orrin OT200', 'Orrin', { id: 'ot200', models: ['OT200'], codes: ['A-102'], barcode: GOOD })]
  const index = indexOf(things, knownOf(things, ['Zilvo'])), line = (code: string, name: string, more: Partial<Theirs> = {}): Theirs => ({ code, name, ...more })
  it('finds each its own, by the bars, the model, a code of ours or the name', () => {
    const found = matchAll(index, [line('S1', 'Kelda kettle KT17 1.7 l black'), line('S2', 'Toaster', { barcode: GOOD }), line('A101', 'Kettle Kelda'), line('S4', 'Kettle Zilvo KT17')])
    expect([...found].map(([code, { row, how, heap }]) => [code, row, how, heap])).toEqual([['S1', 'kt17', 'model', 'sure'], ['S2', 'ot200', 'barcode', 'sure'], ['A101', 'kt15', 'code', 'look']])
  })
  it('gives one thing to one code, and is not sure of it when two asked', () => {
    const found = matchAll(index, [line('S1', 'Kelda kettle KT17 1.7L black'), line('S2', 'Kelda KT17 kettle 1.7L black special')])
    expect(found.size).toBe(1); expect(found.get('S1')).toMatchObject({ row: 'kt17', heap: 'look', reason: { why: 'rivals', codes: ['S2'] } })
  })
  it('leaves what another code has, and what it was said not to be', () => {
    const one = line('S1', 'Kelda kettle KT17 1.7L black'); expect(matchAll(index, [one], { had: new Map([['OLD', 'kt17']]) }).size).toBe(0); expect(matchAll(index, [one], { no: new Map([['S1', new Set(['kt17'])]]) }).size).toBe(0); expect(matchAll(index, [one], { had: new Map([['S1', 'kt15']]) }).size).toBe(0)
  })
  it('works for a business that keeps no brands: the bars are sure, a name or a model is a look', () => {
    const shop = [ours('Harbour mug', undefined, { id: 'mug', barcode: GOOD }), ours('Site sensor', undefined, { id: 'sensor', models: ['SN-2200'] }), ours('Label tape', undefined, { id: 'tape' })], plainly = indexOf(shop, knownOf(shop, ['Zilvo']))
    const found = matchAll(plainly, [line('1', 'Mug', { barcode: GOOD }), line('2', 'Site sensor SN-2200 Zilvo'), line('3', 'Label tape'), line('4', 'Paper cups')])
    expect([...found].map(([code, { row, heap }]) => [code, row, heap])).toEqual([['1', 'mug', 'sure'], ['2', 'sensor', 'look'], ['3', 'tape', 'look']])
  })
  it('holds two thousand lines beside two thousand things in a moment, with their codes and without', () => {
    const many = Array.from({ length: 2000 }, (_, n) => ours(`Kettle ${BRANDS[n % 6]} model M${1000 + n} ${n % 3 ? 'black' : 'red'} 1.7L`, BRANDS[n % 6], { id: `t${n}`, models: [`M${1000 + n}`] })), big = indexOf(many, knownOf(many)), began = performance.now()
    const found = matchAll(big, many.map((one, n) => line(`C${n}`, one.name))), then = performance.now(); expect(found.size).toBe(2000); expect([...found.values()].every((one, n) => one.row === `t${n}` && one.heap === 'sure')).toBe(true)
    expect(matchAll(big, many.map((_, n) => line(`C${n}`, `Kettle ${BRANDS[n % 6]} model Q${5000 + n} 1.7L`))).size).toBe(0); console.info(Math.round(then - began), Math.round(performance.now() - then)); expect(performance.now() - began).toBeLessThan(20_000)
  })
})
