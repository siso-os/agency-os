// origin: siso build. A brand's own shop: what points are and are not, what several at once cost, what fits whom, which rows stand in it, and what its page writes.
import { describe, expect, it } from 'vitest'
import { plainDeal, nextPack, sumOf } from '../workspace/src/shop-brand/deals.ts'
import { find, isDone } from '../workspace/src/shop-brand/finder.ts'
import { ABOUT, KINDS, SHAPES, change, drawn, drop, lacks, move, put, safeTo, sayOf, turn, wayOf, type Front } from '../workspace/src/shop-brand/front.ts'
import { chosen, only } from '../workspace/src/shop-brand/good.ts'
import { LOOKS, LOOK_IDS, coloursOf, onto, reads, readable, tinted } from '../workspace/src/shop-brand/looks.ts'
import { PLAN, balance, cardFor, cardOf, earn, earned, free, fullCards, join, plainPlan, play, spend, streakOf, takeBack, tierOf, visit, type Entry } from '../workspace/src/shop-brand/rewards.ts'
import { basketOf, standIn, startOf, type Stand } from '../workspace/src/shop-brand/sample/server.ts'
import { sampleShop } from '../workspace/src/shop-brand/sample/shops.ts'
import { WORDS } from '../workspace/src/shop-brand/words.ts'

const who = 'ana', at = 1_800_000_000_000
const bought = (book: Entry[], order: string, paid: number, by = who) => { const next = join(book, [earn(PLAN, book, { order, who: by, paid, at })]); return join(next, fullCards(PLAN, next, by, at)) }

describe('points are money', () => {
  it('counts an order once, however often it is told', () => {
    let book = bought([], 'o1', 4_999)
    expect(balance(book, who)).toBe(49)
    book = bought(bought(book, 'o1', 4_999), 'o1', 900_000)
    expect(balance(book, who)).toBe(49); expect(cardOf(PLAN, book, who)!.filled).toBe(1)
  })
  it('gives nothing for what is no payment', () => { for (const paid of [0, -500, 10.5, Number.NaN, Infinity]) expect(earn(PLAN, [], { order: 'o', who, paid, at })).toBeUndefined(); expect(earn(PLAN, [], { order: 'o', who: '', paid: 500, at })).toBeUndefined() })
  it('takes back the share that was paid back, and all of it once all of it was, in any number of parts', () => {
    for (const parts of [[3_333, 3_333, 3_333], [1, 9_998], [9_999], [5_000, 40_000]]) {
      let book = bought([], 'o1', 9_999)
      parts.forEach((cents, n) => { book = join(book, [takeBack(book, { order: 'o1', back: `r${n}`, cents, at })]) })
      expect(balance(book, who)).toBe(0); expect(cardOf(PLAN, book, who)!.filled).toBe(0)
    }
  })
  it('hears a return twice and takes it once', () => { let book = bought([], 'o1', 10_000); for (let n = 0; n < 3; n++) book = join(book, [takeBack(book, { order: 'o1', back: 'r1', cents: 2_500, at })]); expect(balance(book, who)).toBe(75) })
  it('never lets anybody spend what they have not got, nor twice with one press', () => {
    let book = bought([], 'o1', 15_000)
    const swap = (ask: string, by = who) => { const got = spend(PLAN, book, { who: by, gift: 'small', ask, code: `C-${ask}`, at }); if (got && 'entry' in got) book = join(book, [got.entry]); return got }
    expect(swap('a')).toMatchObject({ entry: { points: -100, code: 'C-a' } })
    expect(swap('a')).toMatchObject({ had: { code: 'C-a' } }); expect(free(book, who)).toBe(50)
    expect(swap('b')).toEqual({ short: 50 }); expect(swap('a', 'ben')).toBeUndefined()
  })
  it('spent points do not cost the tier, and an order that comes back after its points were spent leaves a debt nobody can spend', () => {
    let book = bought([], 'o1', 60_000)
    const got = spend(PLAN, book, { who, gift: 'large', ask: 'a', code: 'x', at }); book = join(book, [got && 'entry' in got ? got.entry : undefined])
    expect(earned(book, who)).toBe(600); expect(tierOf(PLAN, book, who).tier.id).toBe('second')
    book = join(book, [takeBack(book, { order: 'o1', back: 'r', cents: 60_000, at })])
    expect(balance(book, who)).toBe(-500); expect(free(book, who)).toBe(0); expect(tierOf(PLAN, book, who).tier.id).toBe('first')
  })
  it('pays a full card once, and takes that back when a stamp goes', () => {
    let book: Entry[] = []; for (let n = 0; n < 10; n++) book = bought(book, `o${n}`, 100)
    expect(book.filter((one) => one.id.startsWith('card:'))).toHaveLength(1); expect(balance(book, who)).toBe(210)
    book = join(book, fullCards(PLAN, book, who, at)); expect(balance(book, who)).toBe(210)
    book = join(book, [takeBack(book, { order: 'o3', back: 'r', cents: 100, at })]); book = join(book, fullCards(PLAN, book, who, at)); expect(balance(book, who)).toBe(9)
    book = bought(book, 'again', 100); expect(balance(book, who)).toBe(210); expect(cardOf(PLAN, book, who)).toMatchObject({ filled: 0, full: 1 })
  })
  it('two of the same at once are still one', () => { const book = bought([], 'o1', 10_000), a = visit(PLAN, { who, day: '2026-12-24', at }), b = visit(PLAN, { who, day: '2026-12-24', at: at + 1 }); expect(balance(join(join(book, [a]), [b]), who)).toBe(105) })
  it('keeps everybody apart', () => { const book = bought(bought([], 'o1', 5_000), 'o2', 7_000, 'ben'); expect([balance(book, who), balance(book, 'ben'), balance(book, 'nobody')]).toEqual([50, 70, 0]) })
  it('a game gives once a day, and asking again shows the same', () => {
    const first = play(PLAN, [], { who, game: 'ten', day: '2026-12-24', luck: 0, at })!, book = join([], [first.entry])
    expect(first).toMatchObject({ again: false, entry: { points: 5 } })
    expect(play(PLAN, book, { who, game: 'ten', day: '2026-12-24', luck: .999, at })).toMatchObject({ again: true, entry: { points: 5 } })
    expect(play(PLAN, book, { who, game: 'ten', day: '2026-12-25', luck: .999, at })).toMatchObject({ again: false, entry: { points: 100 } })
    for (const luck of [-1, 1, Number.NaN]) expect(play(PLAN, [], { who, game: 'x', day: '2026-12-24', luck, at })).toBeUndefined()
  })
  it('a plan that was typed wrong can give nothing for nothing', () => {
    const plan = plainPlan({ per: 0, tiers: [{ id: 'b', name: 'B', from: 200, times: 50 }, { id: 'a', name: 'A', from: 90, times: Number.NaN }], gifts: [{ id: 'g', name: 'G', points: -5, off: 100 }], card: { places: 0, worth: -3, each: 'order' } })
    expect(plan.per).toBe(1); expect(plan.tiers.map((one) => [one.id, one.from, one.times])).toEqual([['a', 0, 100], ['b', 200, 100]]); expect(plan.gifts[0]!.points).toBe(1); expect(plan.card).toMatchObject({ places: 2, worth: 0 })
  })
  it('counts weeks in a row, with one missed week a month', () => {
    expect(streakOf(['2026-12-22', '2026-12-15', '2026-12-08'], '2026-12-24')).toEqual({ weeks: 3, grace: true })
    expect(streakOf(['2026-12-22', '2026-12-08'], '2026-12-24')).toEqual({ weeks: 2, grace: false })
    expect(streakOf(['2026-12-15'], '2026-12-24').weeks).toBe(1); expect(streakOf([], '2026-12-24').weeks).toBe(0)
  })
  it('the card that goes out names nobody and no order', () => { const card = cardFor(PLAN, bought([], 'secret-order', 9_000), who, '2026-12-24'); expect(JSON.stringify(card)).not.toMatch(/secret|ana/); expect(card).toMatchObject({ points: 90, tier: 0, left: 410 }) })
})

describe('several at once', () => {
  const deal = { packs: [{ many: 1, off: 0 }, { many: 3, off: 15 }, { many: 6, off: 25 }], again: { weeks: [4, 8], off: 5 } }
  it('is counted in whole cents, once', () => { expect(sumOf(deal, [{ cost: 3_333, many: 3 }])).toMatchObject({ full: 9_999, total: 8_499, off: 1_500, share: 15 }); expect(sumOf(deal, [{ cost: 3_333, many: 3 }], true).total).toBe(8_074); expect(sumOf(deal, [])).toMatchObject({ total: 0, share: 0 }) })
  it('one more for the same price each never makes all of them dearer each', () => { for (let n = 1; n < 12; n++) expect(sumOf(deal, [{ cost: 3_250, many: n + 1 }]).total / (n + 1)).toBeLessThanOrEqual(sumOf(deal, [{ cost: 3_250, many: n }]).total / n + .5) })
  it('says what is missing to the next', () => { expect(nextPack(deal, 1)).toMatchObject({ more: 2, off: 15 }); expect(nextPack(deal, 6)).toBeUndefined() })
  it('is put right when it was typed wrong', () => { expect(plainDeal({ packs: [{ many: 6, off: 10 }, { many: 3, off: 400 }, { many: 0, off: 5 }, { many: Number.NaN, off: 5 }], again: { weeks: [8, 8, 0, 4], off: -3 } })).toEqual({ packs: [{ many: 3, off: 90 }, { many: 6, off: 90 }], again: { weeks: [4, 8], off: 0 } }) })
})

describe('the things and the words', () => {
  for (const look of LOOK_IDS) for (const lang of ['en', 'vi'] as const) it(`${look} in ${lang}: rows that are sold, and every section has what it needs`, () => {
    const { goods, front } = sampleShop(look, lang)
    expect(goods.length).toBeGreaterThan(5); for (const one of goods) { expect(one.name && one.line && one.facts.length).toBeTruthy(); expect(Number.isInteger(one.price)).toBe(true) }
    for (const where of ['home', 'item'] as const) { expect(new Set(front[where].map((one) => one.id)).size).toBe(front[where].length); for (const one of front[where]) expect([one.id, lacks(front, one)]).toEqual([one.id, undefined]) }
    const ids = new Set(front.home.map((one) => one.id)); for (const link of [...front.menu, ...front.foot.columns.flatMap((one) => one.links), ...front.home.flatMap((one) => one.links ?? [])]) if (link.to.startsWith('#')) expect([link.to, ids.has(link.to.slice(1))]).toEqual([link.to, true])
    // Everything that is said is said in both languages.
    const walk = (one: unknown): void => { if (Array.isArray(one)) one.forEach(walk); else if (one && typeof one === 'object') { if ('en' in one) expect(Object.keys(one)).toEqual(['en', 'vi']); Object.values(one).forEach(walk) } }; walk(front)
  })
  it('one with sizes is one thing with a choice', () => {
    const { goods } = sampleShop('gallery', 'en'), hoodie = goods.find((one) => one.name === 'Heavy Hoodie')!
    expect(hoodie.options).toEqual([{ name: 'Size', of: ['S', 'M', 'L', 'XL'] }]); expect(only(hoodie)).toBeUndefined(); expect(chosen(hoodie, { Size: 'M' })?.id).toBe('hoodie-m'); expect(chosen(hoodie, {})).toBeUndefined(); expect(hoodie.choices.at(-1)!.gone).toBe(true)
    const umbrella = goods.find((one) => one.id === 'umbrella')!; expect([umbrella.price, umbrella.was]).toEqual([11_000, 13_500]); expect(only(umbrella)?.id).toBe('umbrella')
  })
  it('finds what fits, and never what is gone or still to come', () => {
    const { goods, front } = sampleShop('neon', 'en'), said = { mood: 'sleep', sum: 'low', shape: 'all' }
    expect(isDone(front.ask!, {})).toBe(false); expect(isDone(front.ask!, said)).toBe(true)
    expect(find(goods, front.ask!, said)[0]!.good.id).toBe('half'); expect(find(goods, front.ask!, {}, 3)).toHaveLength(3)
    expect(find(goods.map((one) => (one.id === 'half' ? { ...one, gone: true } : one)), front.ask!, said).some((one) => one.good.id === 'half')).toBe(false)
  })
  it('says the same things in both languages', () => { const keys = (one: object): string[] => Object.entries(one).flatMap(([key, value]) => (typeof value === 'object' ? keys(value).map((each) => `${key}.${each}`) : [key])); expect(keys(WORDS.vi).sort()).toEqual(keys(WORDS.en).sort()); const holes = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort(); for (const key of Object.keys(WORDS.en) as (keyof typeof WORDS.en)[]) { const en = WORDS.en[key]; if (typeof en === 'string') expect([key, holes(WORDS.vi[key] as string)]).toEqual([key, holes(en)]) } })
  it('an address that runs something leads nowhere', () => { for (const bad of ['javascript:alert(1)', ' JavaScript:x', 'data:text/html,x', '//evil.example', 'vbscript:x', undefined, '']) expect(safeTo(bad)).toBe('#'); for (const good of ['/a', '#b', 'https://a.example', 'mailto:a@b.example', 'tel:+1', '?q=1']) expect(safeTo(good)).toBe(good) })
})

describe('the page that puts it together', () => {
  const front = sampleShop('loud', 'en').front, ids = (one: Front) => one.home.map((each) => each.id)
  it('moves one past its neighbour and holds at the ends', () => { expect(ids(move(front, 'home', 'answers', 0)).slice(0, 2)).toEqual(['answers', 'open']); expect(ids(move(front, 'home', 'open', -9))).toEqual(ids(front)); expect(ids(move(front, 'home', 'open', 99)).at(-1)).toBe('open'); expect(ids(move(front, 'home', 'nobody', 1))).toEqual(ids(front)) })
  it('a section that is off keeps its words', () => { const off = turn(front, 'home', 'why', false); expect(drawn(off, 'home').some((one) => one.id === 'why')).toBe(false); expect(turn(off, 'home', 'why', true)).toEqual(front) })
  it('adds, words and takes away', () => { const more = put(front, 'home', { id: 'why-2', kind: 'why', on: true }); expect(lacks(more, more.home.at(-1)!)).toBe('items'); expect(put(more, 'home', { id: 'why-2', kind: 'last', on: true })).toBe(more); expect(sayOf(change(more, 'home', 'why-2', { title: 'Hey' }).home.at(-1)!.title, 'vi')).toBe('Hey'); expect(drop(more, 'home', 'why-2')).toEqual(front) })
  it('every kind says what it is, and an unknown shape is the first one', () => { for (const kind of KINDS) expect(ABOUT[kind].name.vi && ABOUT[kind].what.vi).toBeTruthy(); expect(wayOf({ id: 'a', kind: 'hero', on: true, way: 'nonsense' })).toBe(SHAPES.hero![0]) })
  it('a section of one thing stands only on its page', () => { const g = sampleShop('gallery', 'en').front; expect(drawn(g, 'item', 'moka').some((one) => one.id === 'item-closer')).toBe(true); expect(drawn(g, 'item', 'pen').some((one) => one.id === 'item-closer')).toBe(false) })
})

describe('everything can be read', () => {
  for (const id of LOOK_IDS) for (const mode of ['light', 'dark'] as const) for (const accent of [undefined, '#ffee00', '#123456', '#ff5a5a', '#808080', '#ffffff', '#000000']) it(`${id} ${mode} ${accent ?? 'its own'}`, () => {
    const c = coloursOf(id, mode, accent), low = [['ink', 'paper'], ['ink', 'soft'], ['ink', 'card'], ['ink', 'tile'], ['mute', 'paper'], ['mute', 'soft'], ['mute', 'card'], ['mark', 'paper'], ['mark', 'soft'], ['mark', 'card'], ['onAccent', 'accent'], ['onMain', 'main'], ['onPop', 'pop'], ['onPanel', 'panel'], ['lamp', 'night'], ['bad', 'paper'], ['bad', 'card']].map(([a, z]) => [a, z, Math.round(reads(c[a as 'ink'], c[z as 'ink']) * 100) / 100] as const).filter(([, , n]) => n < 4.5)
    expect(low).toEqual([]); expect(reads(c.star, c.card)).toBeGreaterThan(3)
  })
  it('a thing wears any colour', () => { for (let n = 0; n < 4_096; n += 37) { const hex = `#${n.toString(16).padStart(3, '0').replace(/./g, '$&$&')}`; expect(reads(onto(hex), hex)).toBeGreaterThanOrEqual(4.5); expect(reads(readable(hex, '#ffffff'), '#ffffff')).toBeGreaterThanOrEqual(4.5) } expect(tinted('red', '#ffffff')).toEqual({}); expect(LOOKS.loud.mode).toBe('light') })
})

describe('the stand-in is asked what a server is asked', () => {
  const { front, goods } = sampleShop('loud', 'en'); let kept: Stand = { ...startOf(front, at), lines: [] }
  const ask = standIn(() => front, () => kept, (next) => { kept = next }, () => at, () => .5)
  it('knows the prices itself', () => { ask.add([{ row: 'trail', many: 2 }, { row: 'tide', many: 1 }, { row: 'nobody', many: 4 }, { row: 'ember', many: -3 }]); expect(basketOf(kept, goods, front).sum).toMatchObject({ many: 3, full: 9_600, total: 8_160 }) })
  it('draws once a day and swaps no more than there is', async () => { const before = ask.card()!.points, won = await ask.play('ten'); expect(won!.again).toBe(false); expect(await ask.play('ten')).toEqual({ ...won, again: true }); expect(ask.card()!.points).toBe(before + won!.points); let codes = 0; for (let n = 0; n < 40; n++) { const got = await ask.swap('large'); if (got && 'code' in got) codes++ } expect(codes).toBe(Math.floor((before + won!.points) / 500)) })
})
