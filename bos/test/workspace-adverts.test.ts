// origin: a partner's tests, set on our words. The advert rules on made-up accounts whose answer is known, from fixed seeds: curves that were planted
// are found again, money moves off the one that is full, nothing moves on noise, planted oddities are seen and few others, and the week ahead
// falls inside its band about four times in five.
import { describe, expect, it } from 'vitest'
import type { Advert, AdvertDay } from '../workspace/src/base/model.ts'
import { ahead, type Flow } from '../workspace/src/marketing/adverts/ahead.ts'
import { at, fitted, moves, type Curve, type Spender } from '../workspace/src/marketing/adverts/more.ts'
import { WHATS, against, odds, type Running, type What } from '../workspace/src/marketing/adverts/odd.ts'
import { addDays, die, middle, shareAt, weekdayOf } from '../workspace/src/marketing/adverts/stats.ts'
import { apart, backOf } from '../workspace/src/marketing/adverts/weeks.ts'
import { MOST, becauseOf, coinsOf, countsOf, workOf } from '../workspace/src/marketing/adverts/today.ts'

const UNTIL = '2026-11-29', ago = (n: number) => addDays(UNTIL, -n), COINS = coinsOf('VND')
const bell = (r: () => number) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r())
function counted(r: () => number, most: number): number { if (most <= 0) return 0; if (most >= 30) return Math.max(0, Math.round(most + Math.sqrt(most) * bell(r))); const end = Math.exp(-most); let n = 0, p = 1; do { n += 1; p *= r() } while (p > end); return n - 1 }
const WEEK = [1, .97, 1.03, 1.06, 1.08, .94, .92], LEVELS = [.45, .8, 1.3, 1.9, .6, 1.5, 1]
const PLANTED = [{ id: 'full', top: 9e6, half: 2e6, now: 4e6 }, { id: 'room', top: 24e6, half: 5e6, now: 3.5e6 }, { id: 'mid', top: 12e6, half: 3.5e6, now: 3e6 }, { id: 'usual', top: 14e6, half: 4e6, now: 3.5e6 }]
function curves(seed: number, { noise = .15, flat = false } = {}): (Spender & { real: Curve; now: number })[] {
  const r = die(seed)
  return PLANTED.map(({ id, top, half, now }) => { const real = { top, half }, days = Array.from({ length: 60 }, (_, n) => { const day = ago(59 - n), spent = Math.round(now * (59 - n < 3 ? 1 : LEVELS[Math.floor(n / 9) % 7]!) * Math.exp(.08 * bell(r)) / 1000) * 1000; return { day, spent, y: Math.round(at(real, flat ? now : spent) * WEEK[weekdayOf(day)]! * Math.exp(noise * bell(r) - noise * noise / 2)) } }); return { id, name: id, net: 'facebook' as const, days, real, now } })
}
function strange(seed: number, { adverts = 12, planted = 24 } = {}): { all: Running[]; put: { id: string; day: string; what: What }[] } {
  const r = die(seed), put: { id: string; day: string; what: What }[] = [], had = new Set<string>()
  while (put.length < planted) { const id = `ad-${Math.floor(r() * adverts)}`, day = ago(Math.floor(r() * 28)); if (had.has(id + day)) continue; had.add(id + day); put.push({ id, day, what: WHATS[put.length % 4]! }) }
  const all = Array.from({ length: adverts }, (_, c): Running => {
    const id = `ad-${c}`, base = 1e6 + r() * 3e6, thousand = 6e4 + r() * 3e4, rate = .012 + r() * .02, each = 3e4 + r() * 5e4
    return { id, name: id, net: 'facebook', days: Array.from({ length: 90 }, (_, n): AdvertDay => {
      const day = ago(89 - n), w = WEEK[weekdayOf(day)]!, what = put.find((one) => one.id === id && one.day === day)?.what, spent = Math.round(base * w * Math.exp(.06 * bell(r)) * (what === 'spent' ? (c % 2 ? 2.6 : .35) : 1)), shown = Math.round(spent / thousand * 1000)
      const pressed = counted(r, shown * rate * w * (what === 'rate' ? .35 : 1)), got = counted(r, spent / each * (what === 'each' ? .3 : 1)), sales = counted(r, Math.max(.5, got * .3)); let earned = 0; for (let k = 0; k < sales; k++) earned += Math.round(4e5 + r() * 6e5)
      return { day, spent, shown, pressed, got, earned: Math.round(earned * (what === 'back' ? .15 : 1)) }
    }) }
  })
  return { all, put }
}
function flow(seed: number, long = 90): { past: Flow[]; next: Flow[] } {
  const r = die(seed), A = [1, 1, 1.05, 1.1, 1.15, .9, .8], B = [.9, 1, 1, 1.1, 1.2, 1, .8]
  const all = Array.from({ length: long + 7 }, (_, n) => { const day = ago(long - 1 - n), spent = 5e6 * A[weekdayOf(day)]! * Math.exp(.08 * bell(r)); return { day, spent: Math.round(spent), earned: Math.round(spent * 3 * B[weekdayOf(day)]! * Math.exp(.25 * bell(r) - .03)), got: counted(r, spent / 4e4) } }); return { past: all.slice(0, long), next: all.slice(long) }
}
const advert = (one: Running, part: Partial<Advert> = {}): Advert => ({ id: one.id, net: one.net, name: one.name, currency: 'VND', days: [...one.days], by: 'ines', at: 1, ...part })

describe('what the next coin brings', () => {
  it('finds every planted top and half again, within a fifth', () => {
    for (let seed = 1; seed <= 8; seed++) for (const one of curves(seed, { noise: .1 })) { const { curve } = fitted(one.days.map((day) => day.spent), one.days.map((day) => day.y), 2); expect(Math.abs(curve.top / one.real.top - 1), `${seed} ${one.id}`).toBeLessThanOrEqual(.2); expect(Math.abs(curve.half / one.real.half - 1), `${seed} ${one.id}`).toBeLessThanOrEqual(.2) }
  })
  it('moves money off the full one onto the one with room: the same total, whole steps, never too much', () => {
    const { lines, moves: all } = moves(curves(1, { noise: .1 }), UNTIL, 'sales', COINS)
    expect(all[0]).toMatchObject({ from: 'full', to: 'room', sure: 'sure' }); expect(lines.reduce((sum, one) => sum + one.then - one.now, 0)).toBe(0)
    for (const one of lines) { expect(Math.abs(one.then - one.now)).toBeLessThanOrEqual(.2 * one.now + 1); if (one.then > one.now) expect(one.then).toBeLessThanOrEqual(one.most); expect(Math.abs((one.then - one.now) % COINS.step)).toBe(0) }
    for (const one of all) { expect(one.low).toBeGreaterThan(0); expect(one.low).toBeLessThanOrEqual(one.more); expect(one.high).toBeGreaterThanOrEqual(one.more) }
  })
  it('moves nothing when sales do not follow spend', () => { for (let seed = 1; seed <= 12; seed++) expect(moves(curves(100 + seed, { flat: true }), UNTIL, 'sales', COINS).moves, `${seed}`).toEqual([]) }, 60_000)
  it('says why it cannot read one, and draws no curve', () => {
    const [a, b, c, d] = curves(3), all = moves([{ ...a!, days: a!.days.slice(-10) }, { ...b!, days: b!.days.map((day) => ({ ...day, spent: 2e6 })) }, { ...c!, days: c!.days.map((day) => ({ ...day, y: 0 })) }, { ...d!, days: d!.days.slice(0, -5) }], UNTIL, 'sales', COINS)
    expect(Object.fromEntries(all.lines.map((one) => [one.id, one.read]))).toEqual({ full: 'few-days', room: 'same-spend', mid: 'few-results', usual: 'stopped' }); expect(all.lines.every((one) => one.top === undefined)).toBe(true); expect(all.moves).toEqual([])
  })
})
describe('what left its usual band', () => {
  it('sees nine in ten of the planted ones, and calls at most one in twenty of the rest', () => {
    let hit = 0, planted = 0, wrong = 0, rest = 0
    for (let seed = 1; seed <= 5; seed++) { const { all, put } = strange(seed), touched = new Set(put.map((one) => one.id + one.day)); planted += put.length
      for (const one of all) for (let n = 0; n < 28; n++) for (const what of WHATS) { const day = ago(n), found = against(one, day, what, COINS.floor); if (!found) continue; if (put.some((each) => each.id === one.id && each.day === day && each.what === what)) { if (Math.abs(found.far) >= 3.5 && found.bad) hit += 1; continue } if (touched.has(one.id + day)) continue; rest += 1; if (Math.abs(found.far) >= 3.5) wrong += 1 } }
    expect(hit / planted).toBeGreaterThanOrEqual(.9); expect(wrong / rest).toBeLessThanOrEqual(.05)
  }, 60_000)
  it('says at most five, the bad ones and the most money first, and nothing with too few days', () => {
    const { all } = strange(1, { planted: 40 }), found = odds(all, UNTIL, COINS.floor), bad = found.odd.filter((one) => one.bad).map((one) => one.money)
    expect(found.odd.length).toBeLessThanOrEqual(5); expect(bad).toEqual([...bad].sort((a, b) => b - a)); expect(odds(all.map((one) => ({ ...one, days: one.days.slice(-15) })), UNTIL, COINS.floor)).toMatchObject({ odd: [], checked: 0 })
  })
  it('knows a quiet Sunday from an odd one', () => {
    const [one] = strange(3, { planted: 0, adverts: 1 }).all, quiet = { ...one!, days: one!.days.map((day) => (weekdayOf(day.day) === 6 ? { ...day, spent: Math.round(day.spent * .4) } : day)) }, sunday = [...quiet.days].reverse().find((day) => weekdayOf(day.day) === 6)!.day
    expect(Math.abs(against(quiet, sunday, 'spent', COINS.floor)!.far)).toBeLessThan(3.5); expect(against({ ...quiet, days: quiet.days.map((day) => (day.day === sunday ? { ...day, spent: Math.round(day.spent / .4) } : day)) }, sunday, 'spent', COINS.floor)!.far).toBeGreaterThanOrEqual(3.5)
  })
  it('never calls figures that come late a stop', () => { const { all } = strange(2, { planted: 0 }); expect(odds(all.map((one) => ({ ...one, days: one.days.filter((day) => day.day < UNTIL), until: ago(1) })), UNTIL, COINS.floor).odd.filter((one) => one.what === 'spent' && !one.up)).toEqual([]) })
})
describe('the week ahead', () => {
  it('holds about four in five of what comes, and beats "the same day last week"', () => {
    let inside = 0, all = 0, off = 0, simple = 0
    for (let seed = 1; seed <= 30; seed++) { const { past, next } = flow(seed); for (const one of ahead('facebook', past, UNTIL).series) { expect(one.read).toBe('read'); one.days.forEach((day, n) => { all += 1; const real = next[n]![one.of]; if (real >= day.low && real <= day.high) inside += 1 }); off += one.off!; simple += one.offSimple! } }
    expect(inside / all).toBeGreaterThanOrEqual(.7); expect(inside / all).toBeLessThanOrEqual(.9); expect(off).toBeLessThan(simple)
  })
  it('says when there is too little, or too few sales, to say', () => { expect(ahead('facebook', flow(1, 30).past, UNTIL).series.map((one) => one.read)).toEqual(['few-days', 'few-days', 'few-days']); expect(ahead('facebook', flow(2).past.map((one, n) => ({ ...one, earned: n % 5 ? 0 : one.earned })), UNTIL).series.find((one) => one.of === 'earned')!.read).toBe('thin'); expect(ahead('x', [], UNTIL).series.every((one) => one.read === 'few-days')).toBe(true) })
})
describe('today', () => {
  it('is at most five things, the most money first', () => { const work = workOf(strange(1, { planted: 60 }).all.map((one) => advert(one)), 'VND'); expect(work.until).toBe(UNTIL); expect(work.things.length).toBeLessThanOrEqual(MOST); expect(work.things.map((one) => one.money)).toEqual([...work.things.map((one) => one.money)].sort((a, b) => b - a)); expect(work.things.length).toBeGreaterThan(0) })
  it('is empty without figures, and says what was read', () => { const none = workOf([], 'GBP'); expect(none).toMatchObject({ until: '', things: [], more: 0 }); expect(becauseOf(none)).toEqual({ moves: { read: 0, running: 0 }, odds: { checked: 0, adverts: 0 }, ahead: { read: [] } }) })
  it('leaves out what is switched off and what is paid in other money', () => { const [a, b, c] = strange(1).all; expect(workOf([advert(a!, { off: true }), advert(b!, { currency: 'USD' }), advert(c!)], 'VND').moves.lines.map((one) => one.id)).toEqual([c!.id]) })
  it('counts sales only when they are given', () => { const [one] = strange(1).all, bare = advert({ ...one!, days: one!.days.map(({ earned: _, ...day }) => day) }); expect(countsOf([advert(one!)], UNTIL)).toBe('sales'); expect(countsOf([bare], UNTIL)).toBe('results') })
  it('reads the same in any money: a hundredth of the figures, the same things', () => {
    const { all } = strange(4, { planted: 40 }), small = all.map((one) => advert({ ...one, days: one.days.map((day) => ({ ...day, spent: day.spent / 100, earned: day.earned! / 100 })) }, { currency: 'GBP' })), big = all.map((one) => advert(one)); expect(workOf(small, 'GBP').odds.odd.map((one) => [one.id, one.what, one.far])).toEqual(workOf(big, 'VND').odds.odd.map((one) => [one.id, one.what, one.far])); expect(coinsOf('GBP')).toEqual({ step: 100, least: 500, floor: 10 })
  })
})
describe('the arithmetic', () => { it('takes shares of a list, and rolls the same die twice', () => { expect(shareAt([1, 2, 3, 4], .5)).toBe(2.5); expect(middle([])).toBeNaN(); const a = die(7), b = die(7); expect([a(), a()]).toEqual([b(), b()]) }) })

describe('the one figure on top', () => {
  const run = (days: number, back: (ago: number) => number, part: Partial<Advert> = {}): Advert => ({ id: 'a', net: 'facebook', name: 'a', currency: 'VND', by: 'ines', at: 1, days: Array.from({ length: days }, (_, n) => ({ day: ago(days - 1 - n), spent: 1000, shown: 100, pressed: 5, got: 2, earned: 1000 * back(days - 1 - n) })), ...part })
  it('is what came back for each coin in four weeks, against the eight before them', () => {
    const back = backOf([run(84, (n) => (n < 28 ? 3 : 2))])!; expect(back).toMatchObject({ of: 'back', is: 3, usual: 2, spent: 28_000, earned: 84_000, until: UNTIL }); expect(back.weeks.map((one) => one.n)).toEqual([2, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3]); expect(back.weeks.at(-1)!.at).toBe(UNTIL); expect(apart(back)).toEqual({ by: 50, up: true, good: true })
  })
  it('says no usual before there are four weeks of it, and draws only the weeks there are', () => { const back = backOf([run(40, () => 2)])!; expect(back.usual).toBeUndefined(); expect(apart(back)).toBeUndefined(); expect(back.weeks).toHaveLength(6); expect(backOf([])).toBeUndefined() })
  it('is the cost of one result where nobody counts sales, and then less is better', () => { const back = backOf([run(84, () => 0)].map((one) => ({ ...one, days: one.days.map((day, n) => ({ ...day, got: n >= 56 ? 4 : 2 })) })))!; expect(back).toMatchObject({ of: 'each', is: 250, usual: 500 }); expect(apart(back)).toEqual({ by: 50, up: false, good: true }) })
  it('leaves a week without spending without a figure, and calls a hair as usual', () => { const one = run(84, () => 2), back = backOf([{ ...one, days: one.days.filter((day) => day.day <= ago(14) || day.day > ago(7)) }])!; expect(back.weeks.at(-2)!.n).toBeUndefined(); expect(apart({ of: 'back', is: 2.02, usual: 2 })).toMatchObject({ by: 0, good: true }) })
})
