// origin: a partner's tests, set on our words. Posts: the price that is never typed, the breaks that are kept, what each network takes, where a post
// stands, the days nobody posts, and who may say yes.
import { describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Pitch } from '../workspace/src/base/model.ts'
import { askPitch, didNot, lacksOf, noPitch, reopenPitch, savePitch, tryAgain, wentUp, yesPitch, EMPTY } from '../workspace/src/marketing/acts.ts'
import { breaksOf, cleanBreaks, formsFor, hasPrice, hourFor, pieces, quietRuns, spanOf, standOf, swapPrice, turnSpan, typedPrice, withPrice, wrongOn } from '../workspace/src/marketing/post.ts'
import { sample } from '../workspace/src/sample.ts'

const WORDS = ['🔥 Rice cookers, this weekend', '', '✅ 1.8 litres, enough for the house.', '✅ Two years of cover.', '', '', 'Yours today: {price}'].join('\n')
describe('no break is lost, and only what cannot be seen changes', () => {
  it('leaves clean words byte for byte', () => { for (const one of [WORDS, 'One.\n\nTwo.', 'Ấm đun siêu tốc 1,8L ☕\nNgày 08/12 “Giá sốc”']) expect(cleanBreaks(one)).toBe(one) })
  it('makes one kind of line end, and a line of spaces truly blank', () => {
    expect(cleanBreaks('One.\r\n\r\nTwo.\r\nThree.\rFour.')).toBe('One.\n\nTwo.\nThree.\nFour.')
    expect(cleanBreaks('One.\n \u00a0 \nTwo.\n\u200b\u200b\nThree.')).toBe('One.\n\nTwo.\n\nThree.')
    expect(cleanBreaks('  Less  \t\nFrom now   on ')).toBe('  Less\nFrom now   on')
  })
  it('counts them and warns', () => {
    expect(breaksOf(WORDS)).toEqual({ lines: 7, parts: 3, blanks: 3, warns: [] }); expect(breaksOf('  \n \n')).toEqual({ lines: 0, parts: 0, blanks: 0, warns: [] })
    expect(breaksOf('One\n  \nTwo').warns).toEqual(['spaces']); expect(breaksOf('One\n\n\n\nTwo').warns).toEqual(['gap'])
    expect(breaksOf('Word '.repeat(150)).warns).toEqual(['wall']); expect(breaksOf(`${'Word '.repeat(70)}\n\n${'Word '.repeat(70)}`).warns).toEqual([])
  })
})
describe('a price comes from the product', () => {
  it('finds one typed by hand, and leaves other numbers alone', () => {
    for (const [words, currency, typed] of [['Only £12.50 today', 'GBP', '£12.50'], ['12,50 € each', 'EUR', '12,50 €'], ['Giá 1.290.000đ', 'VND', '1.290.000đ'], ['chỉ 290k', 'VND', '290k'], ['còn 1,2 triệu', 'VND', '1,2 triệu']] as const) expect(typedPrice(words, currency)).toBe(typed)
    for (const [words, currency] of [['Model PY-890 is 28 cm', 'GBP'], ['2 for you, 24 months', 'GBP'], ['{price} each', 'GBP'], ['Nồi 24cm, bảo hành 12 tháng', 'VND'], ['{giá}', 'VND']] as const) expect(typedPrice(words, currency)).toBeUndefined()
  })
  it('puts the price in where the tag stands', () => { expect(withPrice('Now {price}, yes {giá}', '£3.10')).toBe('Now £3.10, yes £3.10'); expect(hasPrice('{PRICE}')).toBe(true); expect(swapPrice('Only £12.50 today', '£12.50', '{price}')).toBe('Only {price} today'); expect(withPrice('$& {price}', '$&1')).toBe('$& $&1') })
})
describe('what a network takes', () => {
  it('cuts at its end and counts the price as long as it is', () => { const cut = pieces(`${'a'.repeat(276)}{price}b`, 280, '£3.10'); expect(cut.long).toBe(282); expect(cut.pieces.filter((one) => one.over).map((one) => one.text)).toEqual(['£3.10', 'b']) })
  it('says what is wrong on each', () => { expect(wrongOn('a'.repeat(300), false, ['x', 'facebook', 'instagram', 'x'])).toEqual([{ net: 'x', what: 'long', over: 20 }, { net: 'instagram', what: 'picture' }]); expect(wrongOn('Hi', true, ['instagram'])).toEqual([]) })
  it('offers only the forms every page takes', () => { expect(formsFor(['youtube', 'x'])).toEqual(['video']); expect(formsFor(['google', 'tiktok'])).toEqual(['photos']); expect(formsFor([])).toHaveLength(5) })
})
describe('where it stands and when', () => {
  const post = (part: Partial<Pitch>): Pitch => ({ id: 'p', words: 'Hi', state: 'yes', to: [{ outlet: 'a', state: 'waits' }], by: 'ines', at: 1, ...part }), now = '2026-12-24T12:00'
  it('goes by its pages, then by its hour', () => {
    expect([post({ state: 'draft' }), post({}), post({ when: '2026-12-24T12:01' }), post({ when: now }), post({ to: [{ outlet: 'a', state: 'out' }, { outlet: 'b', state: 'waits' }], when: now }), post({ to: [{ outlet: 'a', state: 'out' }] }), post({ to: [{ outlet: 'a', state: 'out' }, { outlet: 'b', state: 'failed' }] })].map((one) => standOf(one, now))).toEqual(['draft', 'yes', 'planned', 'due', 'due', 'out', 'failed'])
  })
  it('has weeks from Monday and whole months, over a year end', () => { expect(spanOf('2026-12-27', 'week')).toEqual({ from: '2026-12-21', until: '2026-12-27' }); expect(spanOf('2028-02-09', 'month')).toEqual({ from: '2028-02-01', until: '2028-02-29' }); expect(turnSpan('2026-12-31', 'month', 1)).toBe('2027-01-01'); expect(turnSpan('2027-01-03', 'week', -1)).toBe('2026-12-27') })
  it('finds the quiet days, three in a row or more', () => { const all = { from: '2026-12-21', until: '2026-12-27' }; expect(quietRuns(['2026-12-21', '2026-12-24'], all)).toEqual([{ from: '2026-12-25', until: '2026-12-27' }]); expect(quietRuns([], all)).toEqual([all]); expect(quietRuns(['2026-12-23', '2026-12-26'], all)).toEqual([]) })
  it('opens a day in the evening, or an hour from now', () => { expect(hourFor('2026-12-25', new Date('2026-12-24T12:00'))).toBe('2026-12-25T19:30'); expect(hourFor('2026-12-24', new Date('2026-12-24T21:10'))).toBe('2026-12-24T22:10') })
})
describe('a post is asked for, answered, and put up', () => {
  const open = () => new Box(memorySource(), sample())
  it('does not go for a yes while something is missing', () => {
    const box = open(), made = savePitch(box, { ...EMPTY, words: 'New mugs £12', to: ['page-insta'] })
    expect(lacksOf(box, made).map((one) => one.what)).toEqual(['typed', 'picture']); expect(askPitch(box, made.id)).toBe('lacks'); expect(box.one('pitch', made.id)!.state).toBe('draft')
  })
  it('keeps the price of the day it got its yes', () => {
    const box = open(); expect(yesPitch(box, 'post-mug')).toBeUndefined()
    const one = box.one('pitch', 'post-mug')!; expect(one.price?.cents).toBe(1200); box.patch('row', 'shop-mug', { values: { ...box.one('row', 'shop-mug')!.values, price: 14 } }); expect(box.one('pitch', 'post-mug')!.price?.cents).toBe(1200)
    reopenPitch(box, 'post-mug'); expect(box.one('pitch', 'post-mug')).not.toHaveProperty('price')
  })
  it('goes back with a reason, and never without one', () => { const box = open(); noPitch(box, 'post-mug', ' '); expect(box.one('pitch', 'post-mug')!.state).toBe('asks'); noPitch(box, 'post-mug', 'Too long'); expect(box.one('pitch', 'post-mug')).toMatchObject({ state: 'draft', said: { by: 'ines', no: 'Too long' } }) })
  it('is out for good once somebody put it up, and can be tried again after it failed', () => {
    const box = open(); tryAgain(box, 'post-loaf', 'page-map'); expect(box.one('pitch', 'post-loaf')!.to[0]).toEqual({ outlet: 'page-map', state: 'waits', tries: 1 })
    didNot(box, 'post-loaf', 'page-map', 'No answer', 5); expect(box.one('pitch', 'post-loaf')!.to[0]).toMatchObject({ state: 'failed', tries: 2 })
    wentUp(box, 'post-loaf', 'page-map', 'javascript:alert(1)', 6); expect(box.one('pitch', 'post-loaf')!.to[0]).toEqual({ outlet: 'page-map', state: 'out', at: 6, by: 'ines', tries: 2 })
    wentUp(box, 'post-loaf', 'page-map', 'https://example.com/1', 7); tryAgain(box, 'post-loaf', 'page-map'); reopenPitch(box, 'post-loaf'); expect(box.one('pitch', 'post-loaf')).toMatchObject({ state: 'yes', to: [{ state: 'out', at: 6 }] })
  })
  it('keeps approval for posts with a price, while marketing staff approve priceless posts directly when posts.second is off', () => {
    const box = open()
    box.me = 'hana'
    expect(yesPitch(box, 'post-mug')).toBe('own')
    const priceless = savePitch(box, { ...EMPTY, words: 'Warm light for calm evenings.', to: ['page-map'] })
    box.put('role', { id: 'r-mkt', name: 'Marketing', icon: 'megaphone', order: 1, opens: ['marketing'], parts: { marketing: { sees: 'all', change: true } }, tables: {}, by: 'ines', at: 1 })
    box.patch('person', 'hana', { roles: ['r-mkt'] })
    expect(yesPitch(box, priceless.id)).toBeUndefined()
    box.patch('house', 'house', { posts: { second: true } })
    const second = savePitch(box, { ...EMPTY, words: 'Second check needed here.', to: ['page-map'] })
    expect(yesPitch(box, second.id)).toBe('own')
    box.me = 'ines'
    expect(yesPitch(box, 'post-mug')).toBeUndefined()
  })
})
