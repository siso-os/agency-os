// origin: a partner's rules, taken over as code and set on the box. Summarise four Monday-based weeks from the publishing and activity logs.
import type { Net, Outlet, Pitch, Stint, StintKind } from '../base/model.ts'
import { dayKey } from '../fields/values.ts'
import { NETS, addDays, spanOf, type Span } from './post.ts'

export type On = Net | 'web' | 'others'
export const WEEKS = 4, HIGHEST = 1000
export const DIDS: StintKind[] = ['web', 'photos', 'post', 'again', 'other']
// Preserve existing workspaces' targets until the owner sets house.aims.
export const AIMS: Readonly<Record<string, number>> = {
  'who:*': 10, 'did:post': 10, 'did:web': 5, 'did:again': 5, 'did:photos': 3,
  'on:facebook': 5, 'on:web': 5, 'on:youtube': 1, 'on:others': 3, 'on:instagram': 3, 'on:tiktok': 3,
}
// What the made-up shop asks of its own team: near what they do, so the page shows somebody over the target and somebody under it.
export const demoAims: Readonly<Record<string, number>> = {
  'who:*': 6, 'did:post': 6, 'did:web': 3, 'did:again': 2, 'did:photos': 3,
  'on:facebook': 3, 'on:web': 3, 'on:youtube': 1, 'on:others': 2, 'on:instagram': 2, 'on:tiktok': 2,
}
export interface Done { id: string; did: StintKind; on?: On; to?: string; words: string; good?: string; pitch?: string; note?: string; by: string; at: number; day: string; /** Written by hand, so it can be taken back. */ own: boolean }
/** Everything done, newest first: what somebody wrote down, and each post on each page it went out on. */
export function doneOf(stints: readonly Stint[], pitches: readonly Pitch[], outlets: readonly Outlet[]): Done[] {
  const nets = new Map(outlets.map((one) => [one.id, one.net]))
  return [
    ...stints.map((one): Done => ({ id: one.id, did: one.did, ...(one.did === 'again' ? { on: one.net ?? 'others' as const } : one.did === 'web' ? { on: 'web' as const } : one.net ? { on: one.net } : {}), words: one.words, ...(one.to ? { to: one.to } : {}), ...(one.good ? { good: one.good } : {}), ...(one.pitch ? { pitch: one.pitch } : {}), ...(one.note ? { note: one.note } : {}), by: one.by, at: one.at, day: dayKey(one.at), own: true })),
    ...pitches.flatMap((one) => one.to.flatMap((to): Done[] => (to.state === 'out' && to.at && !to.withdrawnAt ? [{ id: `${one.id} ${to.outlet}`, did: 'post', ...(nets.has(to.outlet) ? { on: nets.get(to.outlet)! } : {}), words: one.title ?? one.words.trim().split('\n')[0]!, ...(one.good ? { good: one.good } : {}), pitch: one.id, by: to.by ?? one.by, at: to.at, day: dayKey(to.at), own: false }] : []))),
  ].sort((a, b) => b.at - a.at || (a.id < b.id ? -1 : 1))
}
export interface Line { key: string; aim?: number; /** Nobody set it. */ usual: boolean; done: number; percent?: number; /** This week and the three before, oldest first. */ weeks: { from: string; done: number }[] }
export interface Week { span: Span; on: Line[]; who: Line[]; did: Line[]; all: number }
export const percentOf = (done: number, aim: number | undefined) => aim ? Math.round(100 * done / aim) : undefined

export function weekOf(done: readonly Done[], aims: Record<string, number>, outlets: readonly Outlet[], day: string, defaults = AIMS): Week {
  const span = spanOf(day, 'week')
  const starts = Array.from({ length: WEEKS }, (_, i) => addDays(span.from, (1 + i - WEEKS) * 7))
  const counts = new Map<string, number[]>(), people = new Set<string>()
  const channels = new Set<On>(outlets.filter(page => !page.off).map(page => page.net))
  const useDefaults = channels.size === 0
  let all = 0
  for (const item of done) {
    if (item.day > span.until) continue
    const index = starts.findLastIndex(start => start <= item.day)
    if (index < 0) continue
    if (index === WEEKS - 1) all++
    const person = 'who:' + item.by
    people.add(person)
    const keys = [person, 'did:' + item.did]
    if (item.on && ['web', 'post', 'again'].includes(item.did)) {
      keys.push('on:' + item.on)
      channels.add(item.on)
    }
    for (const key of keys) {
      const series = counts.get(key) ?? Array<number>(WEEKS).fill(0)
      series[index] = series[index]! + 1
      counts.set(key, series)
    }
  }
  function line(key: string): Line {
    const fallback = key.startsWith('who:') ? 'who:*' : key
    const aim = aims[key] ?? aims[fallback] ?? defaults[fallback]
    const weeks = starts.map((from, index) => ({ from, done: counts.get(key)?.[index] ?? 0 }))
    const done = weeks.at(-1)!.done, percent = percentOf(done, aim)
    return { key, weeks, done, usual: aims[key] === undefined, ...(aim !== undefined && { aim }), ...(percent !== undefined && { percent }) }
  }
  const visible = NETS.filter(net => channels.has(net) || aims['on:' + net] !== undefined || (useDefaults && defaults['on:' + net] !== undefined))
  const who = Array.from(people, line).sort((a, b) => b.done - a.done || (a.key > b.key ? 1 : -1))
  return { span, all, who, on: ['web', ...visible, 'others'].map(net => line('on:' + net)), did: DIDS.map(kind => line('did:' + kind)) }
}
