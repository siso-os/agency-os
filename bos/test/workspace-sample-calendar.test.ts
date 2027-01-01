// origin: siso build. In the made-up businesses nobody works on a day they are not there: before they came, after they left, on the weekday they
// have off, or while they are away with a yes. What they did has a day on it, so the days are held to the people and not to the script behind them.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, Start } from '../workspace/src/base/model.ts'
import { countMonth } from '../workspace/src/pay/run.ts'
import { agency } from '../workspace/src/sample/agency/open.ts'
import { shop, shopYear, type ShopAsked } from '../workspace/src/sample/shop/open.ts'
import { dayOf, midnight, type Year } from '../workspace/src/sample/shop/year.ts'
import { salesOf } from '../workspace/src/today/sales.ts'

const HOUR = 3_600_000
const DAYS: [string, ShopAsked][] = [['the last day of a year', { now: new Date(2026, 11, 31, 15, 20).getTime(), house: { currency: 'GBP' } }], ['a weekday in June', { now: new Date(2026, 5, 16, 15, 20).getTime() }], ['a Sunday, đồng', { now: new Date(2027, 1, 14, 11).getTime(), house: { currency: 'VND', lang: 'vi' } }], ['the first of a month before opening', { now: new Date(2026, 11, 1, 6, 30).getTime(), house: { currency: 'GBP' }, seed: 12 }]]
/** Who has which weekday off in the shop, beside Sunday: written here again on purpose, 0 is Sunday. */
const OFF: Record<string, number[]> = { lena: [1], ayla: [1], tomas: [2], jory: [2], duc: [3], finn: [6], rosa: [6], kofi: [6], idris: [1], mai: [6], owen: [6], petra: [6], suki: [6], bram: [6] }

describe.each(DAYS)('the people of the shop on %s', (_, asked) => {
  const now = asked.now!; let start: Start, year: Year, box: Box
  beforeAll(async () => { ({ year } = await shopYear(asked)); start = await shop(asked); box = new Box(memorySource(), start) }, 60_000)
  /** Why somebody cannot have done a thing at that moment. Nothing: they can. */
  const cannot = (who: string, at: number): string | undefined => {
    const one = start.person!.find((each) => each.id === who), day = dayOf(at), week = new Date(at).getDay(); if (!one || one.agent) return undefined
    if (one.since && one.since > day) return `${who} came ${one.since}`
    if (one.left && one.left < at) return `${who} had left`
    if (OFF[who] && (!week || OFF[who]!.includes(week))) return `${who} has weekday ${week} off`
    const away = start.leave!.find((each) => each.who === who && each.state === 'yes' && !each.half && each.from <= day && each.until >= day); return away && `${who} is away until ${away.until}`
  }
  const wrong = (all: { who: string; at: number }[]) => [...new Set(all.flatMap(({ who, at }) => { const why = cannot(who, at); return why ? [`${dayOf(at)} ${why}`] : [] }))].slice(0, 8)

  it('nobody sells, packs or hands over', () => { expect(wrong(year.held.order.flatMap((one) => one.steps.map((step) => ({ who: step.by, at: step.at }))))).toEqual([]) })
  it('nobody moves a thing on the shelves', () => { expect(wrong((start.trip ?? []).flatMap((one) => (one.by ? [{ who: one.by, at: one.at }] : [])))).toEqual([]) })
  it('nobody hands over a parcel, mends a thing or answers a customer', () => {
    expect.soft(wrong(start.parcel!.flatMap((one) => one.steps.map((step) => ({ who: step.by ?? '', at: step.at }))))).toEqual([]); expect.soft(wrong(start.claim!.flatMap((one) => one.steps.map((step) => ({ who: step.by, at: step.at }))))).toEqual([])
    expect.soft(wrong(start.turn!.flatMap((one) => (one.way === 'out' ? [{ who: one.by, at: one.at }] : [])))).toEqual([])
  })
  it('nobody signs a drawer', () => { expect(wrong(start.drawer!.flatMap((one) => [{ who: one.by, at: one.at }, ...(one.closed ? [{ who: one.closed.by, at: one.closed.at }] : [])]))).toEqual([]) })
  it('nobody ticks a list', () => { expect(wrong(start.round!.flatMap((one) => [...(one.by ? [{ who: one.by, at: one.at }] : []), ...Object.values(one.answers).map((each) => ({ who: each.by, at: each.at }))]))).toEqual([]) })
  it('nobody is on the clock, and nobody is planned', () => { expect(wrong(start.shift!.map((one) => ({ who: one.who, at: one.start })))).toEqual([]); expect(wrong(start.duty!.flatMap((one) => (one.who ? [{ who: one.who, at: one.start }] : [])))).toEqual([]) })
  it('whoever sold was on the clock, on every day the hours are kept for', () => {
    const from = Math.min(...start.shift!.map((one) => one.start)), missing = year.held.order.filter((one) => one.at >= from && year.ways.get(one.id) === 'shop' && !start.shift!.some((each) => each.who === one.by && each.start <= one.at && (each.end ?? now) >= one.at))
    expect(missing.map((one) => `${dayOf(one.at)} ${one.by}`)).toEqual([])
  })
  it('says who is away: somebody is ill today, and the holidays of the year stand there', () => {
    const today = dayOf(now), yes = start.leave!.filter((one) => one.state === 'yes'); expect(yes.some((one) => one.who === 'suki' && one.kind === 'sick' && one.from <= today && one.until >= today)).toBe(true)
    expect(new Set(yes.filter((one) => one.until < today).map((one) => one.who)).size).toBeGreaterThan(5); expect(new Set(start.leave!.map((one) => one.id)).size).toBe(start.leave!.length)
    for (const one of start.leave!) { const since = start.person!.find((each) => each.id === one.who)!.since; if (since) expect([one.id, one.from >= since]).toEqual([one.id, true]) }
  })
  it('the tills sold all year: in every month, most on the busy ones, never two weeks without a sale', () => {
    const tills = year.held.order.filter((one) => year.ways.get(one.id) === 'shop'), months = new Map<string, number>(); expect(tills).toHaveLength(360)
    for (const one of tills) months.set(dayOf(one.at).slice(0, 7), (months.get(dayOf(one.at).slice(0, 7)) ?? 0) + 1)
    const whole = [...months].filter(([month]) => month > dayOf(year.start).slice(0, 7) && month < dayOf(now).slice(0, 7)); expect(whole).toHaveLength(11); for (const [month, n] of whole) expect([month, n >= 10]).toEqual([month, true])
    const on = tills.map((one) => one.at).sort((a, z) => a - z); expect(on[0]! - year.start).toBeLessThan(14 * 24 * HOUR); for (let n = 1; n < on.length; n++) expect(on[n]! - on[n - 1]!).toBeLessThan(14 * 24 * HOUR)
    expect(new Set(tills.map((one) => one.drawer!.slice(-1))).size).toBe(2)
  })
  it('what the people are paid fits what was sold, in the last whole months', () => {
    const today = dayOf(now), currency = box.one('house', 'house')!.currency, net = new Map<string, number>(); for (const one of salesOf(box)) if (one.currency === currency) net.set(dayOf(one.at).slice(0, 7), (net.get(dayOf(one.at).slice(0, 7)) ?? 0) + one.cents)
    const month = dayOf(midnight(new Date(`${today.slice(0, 7)}-01T00:00`).getTime(), -1)).slice(0, 7), pay = countMonth(box, month).lines.reduce((n, one) => n + one.sum, 0)
    expect(pay).toBeGreaterThan(0); expect(pay / net.get(month)!).toBeLessThan(.5)
    const all = [...net].filter(([each]) => each > dayOf(year.start).slice(0, 7) && each < today.slice(0, 7)).map(([, cents]) => cents); expect(all).toHaveLength(11); expect(pay / (all.reduce((n, one) => n + one, 0) / all.length)).toBeLessThan(.45)
  })
  it('what happened before today does not turn on the hour somebody looks', async () => {
    const at = (hour: number) => shopYear({ ...asked, now: midnight(now) + hour * HOUR }), before = (one: Year) => one.held.order.filter((each) => each.at < midnight(now)).map((each) => [each.id, each.at, each.by, each.lines.map((line) => [line.stock, line.count, line.price])])
    const [early, late] = [await at(11), await at(21)]; expect(before(early.year)).toEqual(before(late.year)); expect(late.year.held.order).toHaveLength(900); expect(early.year.held.order).toHaveLength(900)
  })
})

/** The desk of the agency and the teams beside it, written here again on purpose: who, from, until, on which weekdays. 0 is Sunday; past 24 is the next morning. */
const WEEK = [1, 2, 3, 4, 5], ROTA: [who: string, from: number, until: number, days: number[]][] = [
  ['mina', 6, 14, WEEK], ['rosa', 8, 16, WEEK], ['grace', 10, 18, WEEK], ['petra', 16, 24, [1, 2, 4]], ['petra', 6, 14, [6, 0]], ['lucas', 16, 24, [3, 4, 5, 6, 0]], ['tariq', 22, 30, [1, 4, 5, 6, 0]], ['sami', 22, 30, [6, 0, 1, 2, 3]],
  ['mateo', 13, 21, WEEK], ['kofi', 9, 17, WEEK], ['elsa', 10, 18, [2, 3, 4, 5, 6]], ['june', 16, 24, [1, 3, 5, 6, 0]], ['dara', 8.5, 16.5, WEEK], ['viktor', 9, 17, [1, 2, 3, 4]], ['amina', 10, 18, [1, 2, 4, 5, 6]], ['nils', 12, 20, [2, 3, 4, 5, 6]],
  ['hugo', 9, 17, WEEK], ['clara', 9.5, 17.5, WEEK], ['leila', 13, 21, [2, 3, 4, 5, 6]], ['yara', 9, 17, WEEK], ['oscar', 9, 17.5, WEEK], ['bruno', 10, 18, WEEK],
]
const OPENED: [string, 'en' | 'vi', number][] = [['a Thursday afternoon', 'en', new Date(2026, 11, 31, 15, 20).getTime()], ['a Sunday, in Vietnamese', 'vi', new Date(2027, 1, 14, 11).getTime()], ['a Tuesday before six', 'en', new Date(2026, 11, 1, 5, 30).getTime()], ['the middle of a Wednesday night', 'en', new Date(2026, 5, 17, 3, 10).getTime()], ['a Saturday, late', 'en', new Date(2026, 7, 8, 23, 10).getTime()], ['a Monday at nine', 'en', new Date(2026, 9, 5, 9, 5).getTime()]]
describe.each(OPENED)('the people of the agency on %s', (_, lang, now) => {
  let held: Held
  beforeAll(() => { vi.useFakeTimers({ now, toFake: ['Date'] }); held = agency({ lang }) }); afterAll(() => { vi.useRealTimers() })
  /** Why somebody cannot have been there then. `day` asks for the day alone, not for the hour of it. */
  const cannot = (who: string, at: number, day = false): string | undefined => {
    const one = held.person!.find((each) => each.id === who), said = `${who} ${new Date(at).toString().slice(0, 21)}`; if (!one || one.agent) return undefined
    const on = (n: number) => dayOf(midnight(at, n)), away = (key: string) => held.leave!.some((each) => each.who === who && each.state === 'yes' && !each.half && each.from <= key && each.until >= key)
    if (one.since && one.since.slice(0, 10) > dayOf(at)) return `${said}: came ${one.since}`
    if (who === 'iris') return away(on(0)) ? `${said}: away` : undefined
    return ROTA.some(([is, from, until, days]) => is === who && [0, -1].some((n) => days.includes(new Date(midnight(at, n)).getDay()) && !away(on(n)) && (day ? !n : at >= midnight(at, n) + (from - .5) * HOUR && at <= midnight(at, n) + (until + .5) * HOUR))) ? undefined : said
  }
  const wrong = (all: { who: string; at: number; day?: boolean }[]) => [...new Set(all.flatMap(({ who, at, day }) => cannot(who, at, day) ?? []))].slice(0, 8)

  it('nobody is planned or on the clock', () => {
    expect(wrong(held.duty!.flatMap((one) => (one.who ? [{ who: one.who, at: one.start }] : [])))).toEqual([]); expect(wrong(held.shift!.map((one) => ({ who: one.who, at: one.start, day: true })))).toEqual([])
  })
  it('nobody has an account on the shift desk in a part of the day they are not there for', () => {
    const parts = { early: [6, 12], day: [12, 18], late: [18, 24], night: [24, 30] } as const
    expect(held.cover!.filter((one) => { if (!one.who) return false; const who = one.who, from = new Date(`${one.day}T00:00`).getTime(), [first, last] = parts[one.shift]; return !Array.from({ length: last - first }, (_, n) => cannot(who, from + (first + n + .5) * HOUR)).some((why) => !why) }).map((one) => `${one.id} ${one.who}`)).toEqual([])
    const over = held.handover![0]!; expect(wrong([{ who: over.from, at: over.at }])).toEqual([])
  })
  it('nobody answered a talk of the desk while they were out', () => { expect(wrong(held.turn!.filter((one) => /^c[ov]-/.test(one.id) && one.way === 'out').map((one) => ({ who: one.by, at: one.at })))).toEqual([]) })
  it('nobody ticked a checklist on a day off', () => { expect(wrong(held.round!.filter((one) => one.list.startsWith('ag-check-')).flatMap((one) => Object.values(one.answers ?? {}).map((said) => ({ who: said.by, at: said.at, day: one.list !== 'ag-check-night' }))))).toEqual([]) })
  it('nobody looked at work, was looked at, or sent practice on a day off', () => {
    expect(held.score!.length).toBeGreaterThan(18); expect(wrong(held.score!.flatMap((one) => [{ who: one.judge, at: one.at }, ...(one.on.of === 'seen' ? [{ who: one.who, at: one.at, day: true }] : [])]))).toEqual([]); expect(wrong(held.practice!.map((one) => ({ who: one.by, at: one.at })))).toEqual([])
  })
  it('nobody finished a quest, bought a treat or was thanked on a day off', () => {
    expect(held.questdone!.length).toBeGreaterThan(150); expect(wrong(held.questdone!.map((one) => ({ who: one.who, at: one.at })))).toEqual([]); expect(held.questdone!.filter((one) => one.at > now || (one.seen?.at ?? 0) > now)).toEqual([])
    expect(wrong(held.treat!.flatMap((one) => [{ who: one.who, at: one.at }, ...(one.answer ? [{ who: one.answer.by, at: one.answer.at }] : [])]))).toEqual([])
    expect(wrong(held.thanks!.filter((one) => one.id.startsWith('ag-quest')).flatMap((one) => one.to.map((who) => ({ who, at: one.at }))))).toEqual([])
  })
  it('nobody is asked to a meeting they are not there for', () => { expect(wrong(held.day!.filter((one) => ['ag-rehearsal', 'ag-edit', 'ag-lineup'].includes(one.id)).flatMap((one) => (one.people ?? []).map((who) => ({ who, at: one.start }))))).toEqual([]) })
  it('in every talk an answer comes after what it answers, and nothing is said after now', () => {
    for (const one of held.thread!.filter((each) => /^c[ov]-/.test(each.id))) { const all = held.turn!.filter((turn) => turn.thread === one.id).map((turn) => turn.at); expect([one.id, all]).toEqual([one.id, [...all].sort((a, z) => a - z)]); expect(new Set(all).size).toBe(all.length); expect(all.at(-1)).toBeLessThanOrEqual(now) }
  })
  it('is a talent agency: it sells no pots, cards or paintings, and its people live in London', () => {
    const { cover: _, ...rest } = held, said = JSON.stringify(Object.fromEntries(Object.entries(rest).filter(([of]) => ['thread', 'turn', 'order', 'handover', 'commission', 'house', 'daily', 'desk', 'saying', 'row', 'practice', 'score'].includes(of))))
    expect(said.match(/[^"]{0,30}(?:glazed pot|potting soil|big(?:ger)? pots?|two pots|pot enquiry|flower ?pot|by hand|painted picture|painting|cushion cover|old curtain|birthday card|workshop answers|chậu|đất trồng|thiệp viết tay|tranh vẽ|vỏ gối)[^"]{0,20}/gi) ?? []).toEqual([])
    expect(JSON.stringify([held.guard, held.person]).match(/\+1-555[^"]*/g) ?? []).toEqual([])
    const phones = held.person!.flatMap((one) => (one.phone ? [one.phone] : [])); expect(phones.length).toBeGreaterThan(1); expect(phones.every((one) => /^\+44 20 7946 0\d{3}$/.test(one))).toBe(true); expect(new Set(phones).size).toBe(phones.length)
    const house = held.guard!.find((one) => one.id === 'house')!.things.find((one) => one.sort === 'street')!.text; if (lang === 'en') expect(held.house![0]!.head).toContain(house)
  })
})
