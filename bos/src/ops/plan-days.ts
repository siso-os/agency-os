// origin: siso build. Work in civil days so moving a bar through a clock change keeps its length.
export const DAY_MS = 86_400_000
export const dayNumber = (value: unknown) => {
  const day = String(value ?? '').slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return undefined
  const stamp = Date.parse(day + 'T00:00:00Z')
  return Number.isFinite(stamp) && new Date(stamp).toISOString().startsWith(day) ? stamp / DAY_MS : undefined
}
export const dayString = (n: number) => new Date(n * DAY_MS).toISOString().slice(0, 10)
export interface PlanSpan { from: number; until: number }
export interface PlanNode { id: string; waitsFor?: readonly string[] }
export type DateAction = 'move' | 'start' | 'end'

export function spanOf(first: unknown, last?: unknown): PlanSpan | undefined {
  const a = dayNumber(first), b = dayNumber(last)
  const from = a ?? b
  return from === undefined ? undefined : { from, until: Math.max(from, b ?? from) }
}
export function shiftSpan({ from, until }: PlanSpan, action: DateAction, days: number): PlanSpan {
  if (action === 'start') return { from: Math.min(until, from + days), until }
  if (action === 'end') return { from, until: Math.max(from, until + days) }
  return { from: from + days, until: until + days }
}
/** The source must finish before the dependent can start. End dates are inclusive. */
export function delayFor(span: PlanSpan, sources: Array<{ name: string; span?: PlanSpan }>) {
  let last: { name: string; days: number } | undefined
  for (const source of sources) {
    if (!source.span) continue
    const days = source.span.until - span.from + 1
    if (days > (last?.days ?? 0)) last = { name: source.name, days }
  }
  return last
}
/** Look through all predecessors, including the ones hidden by the current view. */
export function wouldLoop(dependent: string, source: string, read: (id: string) => PlanNode | undefined) {
  const pending = [source], seen = new Set<string>()
  while (pending.length) {
    const id = pending.pop()!
    if (id === dependent) return true
    if (seen.has(id)) continue
    seen.add(id)
    for (const before of read(id)?.waitsFor ?? []) pending.push(before)
  }
  return false
}

export interface PlanMilestone { id: string; name: string; day: string }
export type PlanZoom = 'weeks' | 'months' | 'quarters'

/** A move carries this project's checkpoints. Resizing either end leaves their dates alone. */
export function travel(before: PlanSpan | undefined, after: PlanSpan) {
  return before && after.from - before.from === after.until - before.until ? after.from - before.from : 0
}
export function moveMilestones(points: readonly PlanMilestone[], days: number) {
  return points.map(point => ({ ...point, day: dayString(dayNumber(point.day)! + days) }))
}
export function milestoneGroups(points: readonly PlanMilestone[], scale: number) {
  const groups: { day: number; points: PlanMilestone[] }[] = []
  const ordered = points.flatMap(point => {
    const day = dayNumber(point.day)
    return day === undefined ? [] : [{ day, point }]
  }).sort((a, b) => a.day - b.day)
  for (const { day, point } of ordered) {
    const last = groups.at(-1)
    if (last && (day - last.day) * scale < 40) last.points.push(point)
    else groups.push({ day, points: [point] })
  }
  return groups
}

/** Keep the same fraction of a civil day under the pointer. */
export const zoomScroll = (scroll: number, pointer: number, from: number, to: number) =>
  (scroll + pointer) / from * to - pointer

export function ticks(zoom: PlanZoom, start: number, end: number) {
  const days: number[] = []
  if (zoom === 'weeks') {
    for (let at = start - ((start + 3) % 7 + 7) % 7; at <= end; at += 7) days.push(at)
  } else {
    const month = new Date(start * DAY_MS), step = zoom === 'quarters' ? 3 : 1
    month.setUTCDate(1)
    month.setUTCMonth(Math.floor(month.getUTCMonth() / step) * step)
    for (; month.getTime() / DAY_MS <= end; month.setUTCMonth(month.getUTCMonth() + step)) days.push(month.getTime() / DAY_MS)
  }
  return days
}
