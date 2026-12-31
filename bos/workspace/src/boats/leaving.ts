// origin: siso build. Only the published rota and the worker's own recent
// shifts can suggest a finish. Absence of evidence leaves the choice to them.
type Period = { start: number; end?: number; who?: string }
const minute = 60_000
function midnight(at: number) {
  const d = new Date(at)
  return d.setHours(0, 0, 0, 0)
}
export function departure(who: string, at: number, history: readonly Period[], published: readonly Period[]) {
  const today = midnight(at),
    tomorrow = new Date(today)
  tomorrow.setDate(tomorrow.getDate() + 1)
  const plan = published.filter((s) => s.who === who && s.end && s.end > today && s.start < tomorrow.getTime())
  if (plan.length) {
    const last = Math.max(...plan.map((s) => s.end!))
    if (last - at > 30 * minute) return 'break'
    return Math.abs(last - at) <= 30 * minute ? 'home' : 'ask'
  }
  // First collapse split shifts into the last OUT of each day. An isolated
  // closing shift or an old work pattern is not a reliable schedule.
  const recent = new Map<number, number>()
  for (const s of history) {
    if (s.who !== who || !s.end || s.end <= s.start || s.end >= today || at - s.end > 28 * 86400000) continue
    const day = midnight(s.end)
    recent.set(day, Math.max(recent.get(day) ?? 0, s.end))
  }
  const last = [...recent.values()].sort((a, b) => b - a).slice(0, 7)
  if (last.length < 4) return 'ask'
  const time = (stamp: number) => new Date(stamp).getHours() * 60 + new Date(stamp).getMinutes()
  const times = last.map(time).sort((a, b) => a - b),
    middle = times[Math.floor(times.length / 2)]!
  if (times.filter((t) => Math.abs(t - middle) <= 45).length < Math.ceil(times.length * 0.8)) return 'ask'
  if (time(at) < middle - 60) return 'break'
  return Math.abs(time(at) - middle) <= 30 ? 'home' : 'ask'
}

export function overnight(start: number, at: number) {
  return midnight(start) !== midnight(at) || new Date(at).getHours() < 7
}

/** A published personal rota takes priority. A rota worker with no next
 * duty is not promised a day on the ordinary office calendar. */
export function nextIn(
  at: number,
  rota: readonly Period[],
  days: readonly number[] | undefined,
  off: (at: number) => boolean,
  holiday: (at: number) => boolean,
) {
  const today = midnight(at)
  if (rota.length) {
    const next = rota.filter((d) => d.start > at && !off(d.start)).sort((a, b) => a.start - b.start)[0]
    return next ? midnight(next.start) : undefined
  }
  if (!days?.length) return
  const day = new Date(today)
  for (let i = 0; i < 90; i++) {
    day.setDate(day.getDate() + 1)
    if (days.includes(day.getDay() || 7) && !off(+day) && !holiday(+day)) return +day
  }
}
