// origin: siso build. The weeks of the made-up shop once everything in it stands: what was worked before this month is laid under the last weeks, last week is handed
// in by nine of thirteen, and two months of pay come out of it. All of it is counted by the pay's own rules, so it holds when somebody counts it again.
import type { Held, House, Kind, Lang, PayRun, Shift, Week } from '../../base/model.ts'
import { countMonth, lastDay, monthOf } from '../../pay/run.ts'
import { counter, idOfWeek } from '../../pay/week.ts'
import type { World } from '../../base/line.ts'
import { monthOn } from '../../profit/period.ts'
import { mondayOn } from '../../rota/plan.ts'
import { say } from './words.ts'
import { dayOf, midnight } from './year.ts'

const HOUR = 3_600_000, MINUTE = 60_000
/** Whoever says yes for them, when it is not the owner. */
const BOSS: Record<string, string> = { lena: 'idris', tomas: 'idris', ayla: 'idris', duc: 'idris', jory: 'idris', finn: 'mai', rosa: 'mai', kofi: 'mai' }
const SENT = ['mai', 'petra', 'owen', 'suki', 'bram', 'lena', 'tomas', 'finn', 'rosa'], OPEN = new Set(['idris', 'ayla', 'kofi'])
const worldOf = (held: Held): World => { const maps = new Map<Kind, Map<string, unknown>>(); return { all: (of: Kind) => (held[of] ?? []) as never, one: (of: Kind, id: string | null | undefined) => { let map = maps.get(of); if (!map) maps.set(of, map = new Map((held[of] ?? []).map((one) => [one.id, one]))); return map.get(id ?? '') as never } } }

export function weeksOf(held: Held, before: Shift[], { now, lang, currency }: { now: number; lang: Lang; currency: string }): Pick<Held, 'shift' | 'week' | 'payrun' | 'house'> {
  const t = (en: string, vi: string) => say(lang, [en, vi]), much = (cents: number, dong: number) => (currency === 'VND' ? dong : cents), this_ = midnight(now, -((new Date(now).getDay() + 6) % 7)), last = midnight(this_, -7), monday = dayOf(last), mine = held.shift ?? [], first = Math.min(...mine.map((one) => one.start)), under = midnight(first, -((new Date(first).getDay() + 6) % 7))
  // One long shift of last week has no break written down, so the one that was agreed to comes off.
  const bare = mine.find((one) => one.who === 'finn' && one.start >= last && one.start < this_ && one.end! - one.start > 7 * HOUR)
  const shift = [...before.filter((one) => one.start < under), ...mine.map((one) => { if (one !== bare) return one; const { rest: _rest, ...left } = one; return left })]
  const other = currency === 'VND' ? { currency: 'USD', per: 'theirs' as const, rate: '25400', next: '25650' } : { currency: 'EUR', per: 'ours' as const, rate: '0.92', next: '0.9145' }, spell = monthOn(monthOf(dayOf(now)), -1), house = held.house!.map((one): House => ({ ...one, rates: [{ id: 'r-1', currency: other.currency, rate: other.rate, per: other.per, from: `${monthOn(spell, -2)}-01`, by: 'nora', at: midnight(now, -100) }, { id: 'r-2', currency: other.currency, rate: other.next, per: other.per, from: dayOf(midnight(last, -2)), by: 'nora', at: midnight(last, -2) + 9 * HOUR }] }))
  const start: Held = { ...held, shift, house, week: [], payrun: [] }, count = counter(worldOf(start), now), all = new Map<string, { who: string; monday: string }>()
  for (const one of shift) { const from = mondayOn(dayOf(one.start)); if (from <= monday) all.set(idOfWeek(one.who, from), { who: one.who, monday: from }) }
  const week = [...all.values()].flatMap(({ who, monday: from }): Week[] => {
    const id = idOfWeek(who, from), order = SENT.indexOf(who), counts = count(who, from), own = who === 'nora', till = new Date(`${from}T00:00`).getTime(), by = BOSS[who] ?? 'nora', one = { id, who, monday: from, ...counts }, saw = { minutes: counts.minutes, ...(counts.pay ? { cents: counts.pay.sum } : {}) }
    if (from < monday) return [{ ...one, state: 'yes', by, at: midnight(till, 7) + 10 * HOUR, ...(own ? {} : { saw }) }]
    const at = Math.min(now - (order + 2) * 9 * MINUTE, midnight(this_) + 9 * HOUR + (order + 1) * 11 * MINUTE)
    return OPEN.has(who) ? [] : [{ ...one, at, ...(own ? { state: 'yes', by } : who === 'duc' ? { state: 'back', by, why: t('Did you really lock up at Quayside both nights? Please look again.', 'Cả hai tối bạn đều khoá cửa Quayside à? Xem lại giúp nhé.') } : { state: 'sent' }) }]
  })
  // After it was handed in somebody put an hour right.
  const longer = shift.findLast((one) => one.who === 'tomas' && one.start >= last && one.start < this_)
  start.shift = shift.map((one) => (one === longer ? { ...one, end: one.end! + 45 * MINUTE } : one)); start.week = week

  const prior = monthOn(spell, -1), paidOn = dayOf(midnight(new Date(`${lastDay(prior)}T12:00`).getTime(), 2)), saidAt = new Date(`${paidOn}T11:00`).getTime(), asked = Math.min(now - 2 * HOUR, midnight(new Date(`${lastDay(spell)}T12:00`).getTime(), 2) + 10 * HOUR), world = worldOf(start), thanks = [{ id: 'o-1', who: 'finn', words: t('Thanks for the flood weekend', 'Cảm ơn cuối tuần chống ngập'), cents: much(8000, 1_000_000) }]
  const run = (month: string, once: PayRun['once'], at: number): PayRun => ({ id: `${month}.1`, month, n: 1, state: 'asked', once, lines: countMonth(world, month, once, now).lines, by: 'owen', at })
  const done: PayRun = { ...run(prior, [], saidAt - 24 * HOUR), state: 'yes', said: { by: 'nora', at: saidAt }, paid: { on: paidOn, by: 'owen', at: saidAt + 3 * HOUR } }
  return { shift: start.shift, week, house, payrun: [done, run(spell, thanks, asked)] }
}
