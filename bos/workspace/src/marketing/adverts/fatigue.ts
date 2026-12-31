import type { Advert, AdvertDay } from '../../base/model.ts'
import { daysTo, middle, sumOf } from './stats.ts'
import { accountOf } from './identity.ts'

export const FATIGUE = { span: 3, active: 7, impressions: 1000, pause: 3, drop: .30, rise: 0 }
type Status = 'tired' | 'recovered' | 'healthy' | 'young' | 'small' | 'stopped'
function span(days: AdvertDay[]) {
  const total = (key: 'shown' | 'spent' | 'pressed' | 'got') => sumOf(days.map(one => one[key]))
  const presses = total('pressed'), shown = total('shown'), spent = total('spent'), results = total('got')
  return { from: days[0]!.day, until: days.at(-1)!.day, shown, spent, ctr: presses / shown,
    cpc: presses ? spent / presses : undefined, cpr: results ? spent / results : undefined }
}
interface Evidence {
  first: ReturnType<typeof span>; last: ReturnType<typeof span>; drop: number
  cpc?: number | null; cpr?: number | null; since?: string
}
interface Finding { id: string; name: string; status: Status; active: number; until: string; evidence?: Evidence }
/** null means money was spent for no clicks/results. Missing means no baseline. */
function change(before: number | undefined, after: number | undefined, spent: number) {
  if (!before) return
  return after !== undefined ? after / before - 1 : spent ? null : undefined
}
export function fatigue(ad: Advert, until: string, settings = FATIGUE): Finding {
  const { span: n, pause, active, impressions, drop, rise } = settings
  const days = ad.days.filter(day => day.shown > 0 && day.day <= until).sort((a,b) => a.day.localeCompare(b.day))
  const base = { id: ad.id, name: ad.name, active: days.length, until }
  if (!days.length || daysTo(days.at(-1)!.day, until) >= pause) return { ...base, status: 'stopped' }
  if (days.length < Math.max(active, 2 * n)) return { ...base, status: 'young' }
  const launch = days.slice(0, n), first = span(launch), last = span(days.slice(-n))
  first.ctr = middle(launch.map(day => day.pressed / day.shown))
  if (Math.min(first.shown, last.shown) < impressions || !first.ctr) return { ...base, status: 'small' }
  const evidence: Evidence = { first, last, drop: 1 - last.ctr / first.ctr,
    cpc: change(first.cpc, last.cpc, last.spent), cpr: change(first.cpr, last.cpr, last.spent) }
  const higher = [evidence.cpc, evidence.cpr].some(delta => delta === null || (delta !== undefined && delta > rise))
  let run: string | undefined, earlier = false, restart = ''
  for (let i = n; i < days.length; i++) {
    if (daysTo(days[i - 1]!.day, days[i]!.day) - 1 > pause) restart = days[i]!.day
    if (i < 2 * n - 1) continue
    const recent = span(days.slice(i - n + 1, i + 1))
    if (recent.ctr <= first.ctr * (1 - drop) + Number.EPSILON) {
      run ??= recent.from
      if (run < restart) run = restart
      earlier = true
    } else run = undefined
  }
  if (run && higher) return { ...base, status: 'tired', evidence: { ...evidence, since: run } }
  return { ...base, status: !run && earlier ? 'recovered' : 'healthy', evidence }
}
export function creativeHealth(adverts: Advert[], settings = FATIGUE) {
  const active = adverts.filter(one => !one.off)
  const ends = new Map<string, string>()
  for (const ad of active) {
    const key = accountOf(ad)
    for (const { day } of ad.days) if (day > (ends.get(key) ?? '')) ends.set(key, day)
  }
  const findings = active.filter(one => !one.report?.item && !/^gads_(ag|pmax)_/.test(one.id))
    .map(one => fatigue(one, ends.get(accountOf(one)) ?? '', settings))
  const order: Status[] = ['tired', 'recovered', 'healthy', 'young', 'small', 'stopped']
  return { skipped: active.length - findings.length, counts: order.map(status => ({ status, count: findings.filter(one => one.status === status).length })),
    rows: findings.filter(one => one.evidence).sort((a,b) => order.indexOf(a.status) - order.indexOf(b.status) ||
      b.evidence!.drop - a.evidence!.drop || b.evidence!.last.spent - a.evidence!.last.spent) }
}
