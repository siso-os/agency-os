// origin: siso build. Pure engine for live shows: time zones, repeating occurrences, run-sheet clock math,
// truthful floor alerts, host readiness/break/SOS state, after-show recap comparisons, asks, and server validation.
import { minorDigits, nextRepeats } from '@siso-blocks/bos'
import type { Lang, Show, ShowCue, ShowEntry, ShowFigure, ShowPlace, ShowPlaceState, ShowRecap, ShowState, Tone } from '../base/model.ts'

export const STALE_MS = 120_000
export const QUIET_MS = 360_000
export const WPM = 150
export const BREAK_SECONDS = 120
export const HOLD_MS = 900
export const ASK_STAFF_MS = 48 * 3_600_000
export const ASK_CHECK_MS = 15 * 60_000
export const ASK_LATE_MS = 5 * 60_000
const DAY_MS = 86_400_000

const cleanZone = (zone?: string): string => {
  if (!zone) return 'UTC'
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: zone })
    return zone
  } catch {
    return 'UTC'
  }
}

export const dayInZone = (at: number, zone: string): string => {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: cleanZone(zone), year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(at))
  const get = (type: string) => parts.find((one) => one.type === type)?.value ?? '00'
  return `${get('year')}-${get('month')}-${get('day')}`
}

export const clockInZone = (at: number, zone: string, lang: Lang = 'en'): string =>
  new Intl.DateTimeFormat(lang === 'vi' ? 'vi-VN' : 'en-GB', { timeZone: cleanZone(zone), hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(at))

export const zoneShort = (at: number, zone: string): string => {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: cleanZone(zone), timeZoneName: 'short' }).formatToParts(new Date(at))
  return parts.find((one) => one.type === 'timeZoneName')?.value ?? zone
}

export const dayLabelInZone = (at: number, zone: string, lang: Lang = 'en'): string =>
  new Intl.DateTimeFormat(lang === 'vi' ? 'vi-VN' : 'en-GB', { timeZone: cleanZone(zone), weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(at))

export const formatDuration = (seconds: number): string => {
  const whole = Math.max(0, Math.floor(seconds)), h = Math.floor(whole / 3600), m = Math.floor((whole % 3600) / 60), s = whole % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`
}

export const formatDelta = (deltaMs: number): string => {
  const sign = deltaMs > 0 ? '+' : deltaMs < 0 ? '-' : ''
  const sec = Math.round(Math.abs(deltaMs) / 1000)
  return `${sign}${formatDuration(sec)}`
}

export const formatWhole = (value: number | null | undefined, lang: Lang = 'en'): string => {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  return new Intl.NumberFormat(lang === 'vi' ? 'vi-VN' : 'en-GB').format(Math.round(value))
}

export const formatGoalValue = (value: number | null | undefined, goal: Show['goal'], lang: Lang = 'en'): string => {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  if (goal?.currency) return formatMoney(value, goal.currency, lang)
  return formatWhole(value, lang)
}

export const formatMoney = (cents: number | null | undefined, currency = 'USD', lang: Lang = 'en'): string => {
  if (cents === null || cents === undefined || !Number.isFinite(cents)) return '—'
  const digits = minorDigits(currency), scale = 10 ** digits, whole = Math.round(cents)
  return new Intl.NumberFormat(lang === 'vi' ? 'vi-VN' : 'en-GB', { style: 'currency', currency, maximumFractionDigits: digits && whole % scale !== 0 ? digits : 0 }).format(whole / scale)
}

/** Word count and speaking runtime estimate at 150 words per minute. */
export const wordCount = (text?: string): number => (text ? text.trim().split(/\s+/).filter(Boolean).length : 0)
export const secondsFromScript = (text?: string): number => {
  const words = wordCount(text)
  if (!words) return 0
  return Math.max(10, Math.round((words / WPM) * 60))
}

/** Repeating occurrences across a window, reusing the calendar repeat engine. */
export interface ShowOccurrence { show: Show; id: string; start: number; end: number; day: string; repeated: boolean }
const shiftByDays = (day: string, delta: number): string => {
  const base = Date.parse(`${day}T12:00:00Z`)
  return new Date(base + delta * DAY_MS).toISOString().slice(0, 10)
}
export function showOccurrencesIn(shows: Show[], from: number, until: number, defaultZone = 'UTC'): ShowOccurrence[] {
  const out: ShowOccurrence[] = []
  for (const show of shows) {
    if (show.state === 'off') continue
    const lengthMs = Math.max(60_000, show.minutes * 60_000)
    const end = show.start + lengthMs
    if (!show.repeat || show.repeat.every === 'never') {
      if (show.start < until && end > from) out.push({ show, id: show.id, start: show.start, end, day: dayInZone(show.start, show.houseZone || defaultZone), repeated: false })
      continue
    }
    const zone = cleanZone(show.houseZone || defaultZone)
    const firstDay = dayInZone(show.start, zone), fromDay = dayInZone(from, zone), lastDay = dayInZone(until, zone)
    const stop = show.repeat.until && show.repeat.until < lastDay ? show.repeat.until : lastDay
    const maxCount = Math.max(1, Math.ceil((until - from) / DAY_MS) + 3)
    const hits = nextRepeats({ ...show.repeat, until: stop }, firstDay, fromDay < firstDay ? firstDay : fromDay, maxCount)
    for (const day of hits) {
      if (show.skip?.[day]) continue
      const diff = Math.round((Date.parse(`${day}T12:00:00Z`) - Date.parse(`${firstDay}T12:00:00Z`)) / DAY_MS)
      const start = show.start + diff * DAY_MS
      if (start < until && start + lengthMs > from) {
        out.push({ show, id: day === firstDay ? show.id : `${show.id}~${day}`, start, end: start + lengthMs, day, repeated: day !== firstDay })
      }
    }
  }
  return out.sort((a, z) => a.start - z.start)
}

export const next24Hours = (shows: Show[], now: number, zone = 'UTC'): ShowOccurrence[] =>
  showOccurrencesIn(shows, now, now + DAY_MS, zone).filter((one) => one.show.state !== 'on' && one.show.state !== 'ending' && one.show.state !== 'over')

export interface TimelineBlock {
  occ: ShowOccurrence
  leftPct: number
  widthPct: number
  missingCover: boolean
  problem: ShowProblem | null
}
export function timelineOf24Hours(shows: Show[], now: number, zone = 'UTC'): { from: number; until: number; ticks: { hour: number; label: string; pct: number }[]; blocks: TimelineBlock[] } {
  const from = Math.floor(now / 3_600_000) * 3_600_000 - 3_600_000
  const until = from + 24 * 3_600_000
  const span = until - from
  const ticks: { hour: number; label: string; pct: number }[] = []
  for (let h = 0; h <= 24; h += 4) {
    const at = from + h * 3_600_000
    ticks.push({ hour: h, label: clockInZone(at, zone), pct: (h / 24) * 100 })
  }
  const occs = showOccurrencesIn(shows, from, until, zone).filter((one) => one.show.state !== 'over' && one.show.state !== 'off')
  const blocks: TimelineBlock[] = occs.map((occ) => {
    const startClamped = Math.max(from, occ.start)
    const endClamped = Math.min(until, occ.end)
    const leftPct = ((startClamped - from) / span) * 100
    const widthPct = Math.max(2.5, ((endClamped - startClamped) / span) * 100)
    const missingCover = !occ.show.on.length || occ.show.checks.some((one) => !one.done && !one.warnOnly)
    return { occ, leftPct, widthPct, missingCover, problem: worstProblem(occ.show, now) }
  })
  return { from, until, ticks, blocks }
}

export interface ViewerCurve {
  points: { xPct: number; yPct: number; viewers: number; at: number }[]
  cues: { id: string; title: string; xPct: number; at: number }[]
  maxViewers: number
  start: number
  end: number
}
export function viewerCurveOf(show: Show): ViewerCurve | null {
  const start = startedAtOf(show) ?? show.start
  const end = Math.max(start + 60_000, endedAtOf(show) ?? show.figures.at(-1)?.at ?? start + show.minutes * 60_000)
  const span = Math.max(1, end - start)
  const byMin = new Map<number, number>()
  for (const fig of show.figures) {
    if (fig.viewers === null || fig.viewers === undefined) continue
    const bucket = Math.floor(fig.at / 60_000) * 60_000
    const prev = byMin.get(bucket) ?? 0
    byMin.set(bucket, fig.place ? prev + fig.viewers : Math.max(prev, fig.viewers))
  }
  const entries = [...byMin.entries()].sort((a, z) => a[0] - z[0])
  if (entries.length < 2) return null
  const maxViewers = Math.max(1, ...entries.map(([, v]) => v))
  const points = entries.map(([at, viewers]) => ({
    xPct: Math.max(0, Math.min(100, ((at - start) / span) * 100)),
    yPct: Math.max(0, Math.min(100, (viewers / maxViewers) * 100)),
    viewers,
    at,
  }))
  const cues = show.cues.map((cue) => {
    const at = cue.startedAt ?? start
    return { id: cue.id, title: cue.title, xPct: Math.max(0, Math.min(100, ((at - start) / span) * 100)), at }
  })
  return { points, cues, maxViewers, start, end }
}

export const nextWeek = (shows: Show[], now: number, zone = 'UTC'): ShowOccurrence[] =>
  showOccurrencesIn(shows, now, now + 7 * DAY_MS, zone).filter((one) => one.show.state !== 'over')

export const isLiveShow = (show: Show): boolean => show.state === 'on' || show.state === 'ending'

export const startedAtOf = (show: Show): number | undefined => {
  const fromLog = show.log.find((one) => one.kind === 'state' && one.text === 'on')
  if (fromLog) return fromLog.at
  const fromCue = show.cues.find((one) => one.startedAt !== undefined)?.startedAt
  return fromCue ?? (isLiveShow(show) || show.state === 'over' ? show.start : undefined)
}

export const endedAtOf = (show: Show): number | undefined => {
  const fromLog = [...show.log].reverse().find((one) => one.kind === 'state' && one.text === 'over')
  return fromLog?.at
}

/** Latest figure reading (aggregate if no place passed, or specific place). */
export const latestFigure = (show: Show, place?: string): ShowFigure | undefined => {
  if (place) return [...show.figures].reverse().find((one) => one.place === place)
  const overall = [...show.figures].reverse().find((one) => !one.place)
  return overall ?? show.figures.at(-1)
}

/** Aggregate current viewers across places if no aggregate entry is newer; null if unreadable. */
export function currentViewers(show: Show): { value: number | null; at: number | null } {
  if (!show.figures.length) return { value: null, at: null }
  const overall = [...show.figures].reverse().find((one) => !one.place)
  const latestByPlace = new Map<string, ShowFigure>()
  for (const fig of show.figures) if (fig.place) latestByPlace.set(fig.place, fig)
  const latestPlaceAt = latestByPlace.size ? Math.max(...[...latestByPlace.values()].map((one) => one.at)) : 0
  if (overall && overall.at >= latestPlaceAt) {
    return { value: overall.viewers ?? null, at: overall.at }
  }
  if (latestByPlace.size) {
    const vals = [...latestByPlace.values()].map((one) => one.viewers)
    if (vals.every((one) => one === null || one === undefined)) return { value: null, at: latestPlaceAt }
    const sum = vals.reduce<number>((acc, one) => acc + (one ?? 0), 0)
    return { value: sum, at: latestPlaceAt }
  }
  return { value: null, at: show.figures.at(-1)?.at ?? null }
}

export function currentGoalProgress(show: Show): { current: number | null; target: number; share: number | null; at: number | null } {
  const target = show.goal?.target ?? 0
  if (!show.figures.length) return { current: null, target, share: null, at: null }
  const overall = [...show.figures].reverse().find((one) => !one.place && one.goal !== undefined)
  if (overall) {
    const current = overall.goal ?? null
    const share = current !== null && target > 0 ? Math.min(999, Math.round((current / target) * 100)) : null
    return { current, target, share, at: overall.at }
  }
  const latestByPlace = new Map<string, ShowFigure>()
  for (const fig of show.figures) if (fig.place && fig.goal !== undefined) latestByPlace.set(fig.place, fig)
  if (latestByPlace.size) {
    const vals = [...latestByPlace.values()].map((one) => one.goal)
    const at = Math.max(...[...latestByPlace.values()].map((one) => one.at))
    if (vals.every((one) => one === null || one === undefined)) return { current: null, target, share: null, at }
    const current = vals.reduce<number>((acc, one) => acc + (one ?? 0), 0)
    const share = target > 0 ? Math.min(999, Math.round((current / target) * 100)) : null
    return { current, target, share, at }
  }
  return { current: null, target, share: null, at: null }
}

/** Aggregate tips/money in whole cents from figures; null when no amount has been logged. */
export function currentTips(show: Show): { value: number | null; at: number | null } {
  const withAmount = show.figures.filter((one) => one.amount !== undefined && one.amount !== null)
  if (!withAmount.length) return { value: null, at: null }
  const overall = [...withAmount].reverse().find((one) => !one.place)
  const latestByPlace = new Map<string, ShowFigure>()
  for (const fig of withAmount) if (fig.place) latestByPlace.set(fig.place, fig)
  const latestPlaceAt = latestByPlace.size ? Math.max(...[...latestByPlace.values()].map((one) => one.at)) : 0
  if (overall && overall.at >= latestPlaceAt) {
    return { value: overall.amount ?? null, at: overall.at }
  }
  if (latestByPlace.size) {
    const sum = [...latestByPlace.values()].reduce<number>((acc, one) => acc + (one.amount ?? 0), 0)
    return { value: sum, at: latestPlaceAt }
  }
  return { value: null, at: null }
}

/** True when the newest figure is older than 2 minutes while the show is live. */
export const isFigureStale = (show: Show, now: number): boolean => {
  const lastAt = show.figures.at(-1)?.at
  if (lastAt === undefined) return false
  return now - lastAt > STALE_MS
}

export const figureAgeMinutes = (show: Show, now: number): number | null => {
  const lastAt = show.figures.at(-1)?.at
  if (lastAt === undefined) return null
  return Math.max(0, Math.floor((now - lastAt) / 60_000))
}

/** Quiet timer requires at least 1 prior event (figure with data or cue/note activity). Returns null if no prior event. */
export const quietMinutes = (show: Show, now: number): number | null => {
  const events = [
    ...show.figures.filter((one) => (one.viewers ?? 0) > 0 || (one.goal ?? 0) > 0 || (one.amount ?? 0) > 0).map((one) => one.at),
    ...show.log.filter((one) => one.kind === 'figure' || one.kind === 'cue' || one.kind === 'note').map((one) => one.at),
  ]
  if (!events.length) return null
  const last = Math.max(...events)
  const diff = now - last
  return diff >= QUIET_MS ? Math.floor(diff / 60_000) : null
}

/** Viewer/goal sparkline points from the last hour. Nulls stay null so gaps are honest. */
export const lastHourSeries = (show: Show, now: number): { at: number; value: number | null }[] => {
  const cutoff = now - 3_600_000
  const recent = show.figures.filter((one) => one.at >= cutoff && !one.place).sort((a, z) => a.at - z.at)
  const source = recent.length ? recent : show.figures.filter((one) => one.at >= cutoff).sort((a, z) => a.at - z.at)
  return source.map((one) => ({ at: one.at, value: one.viewers ?? null }))
}

/** Derived host & crew state from the append-only log. */
export const latestCrewNote = (show: Show): ShowEntry | undefined =>
  [...show.log].reverse().find((one) => one.kind === 'note')

export const latestHandover = (show: Show): ShowEntry | undefined =>
  [...show.log].reverse().find((one) => one.kind === 'handover')

export interface OpenHandover { activeCue: string | null; openChecks: Show['checks']; openPlaces: Show['places']; helpOpen: boolean; latestNote: string | null }
export function openForHandover(show: Show): OpenHandover {
  const activeCue = show.cues.find((one) => one.startedAt !== undefined && one.doneAt === undefined)?.title ?? null
  const openChecks = show.checks.filter((one) => !one.done)
  const openPlaces = show.places.filter((one) => one.state !== 'closed')
  const helpOpen = !!activeHelp(show)
  const latestNote = latestCrewNote(show)?.text ?? null
  return { activeCue, openChecks, openPlaces, helpOpen, latestNote }
}

export const activeHelp = (show: Show): ShowEntry | undefined => {
  const lastHelp = [...show.log].reverse().find((one) => one.kind === 'help')
  if (!lastHelp) return undefined
  const cleared = show.log.some((one) => one.kind === 'help-clear' && one.at >= lastHelp.at)
  return cleared ? undefined : lastHelp
}

export interface BreakState { startedAt: number; targetEnd: number; remainingSec: number; overSec: number; waiting: boolean }
export const activeBreak = (show: Show, now: number): BreakState | undefined => {
  const lastBreak = [...show.log].reverse().find((one) => one.kind === 'break')
  if (!lastBreak) return undefined
  const ended = show.log.some((one) => one.kind === 'break-end' && one.at >= lastBreak.at)
  if (ended) return undefined
  const targetEnd = lastBreak.at + BREAK_SECONDS * 1000
  const diffSec = Math.round((targetEnd - now) / 1000)
  return {
    startedAt: lastBreak.at,
    targetEnd,
    remainingSec: Math.max(0, diffSec),
    overSec: Math.max(0, -diffSec),
    waiting: diffSec <= 0,
  }
}

export const allPlacesClosed = (show: Show): boolean => {
  if (show.places.length > 0) return show.places.every((one) => one.state === 'closed')
  return show.log.some((one) => one.kind === 'closed')
}

export const placeStateTruth = (place: ShowPlace): ShowPlaceState => place.state ?? 'unknown'

/** Single worst problem for a tile (red beats amber beats stale beats quiet). At most one returned. */
export type ProblemKind = 'help' | 'place-down' | 'late-start' | 'check-late' | 'stale-figure' | 'quiet' | 'no-host'
export interface ShowProblem { kind: ProblemKind; tone: Tone; minutes?: number; placeName?: string; checkLabel?: string; go: 'host' | 'checks' | 'run' | 'log' }
export function worstProblem(show: Show, now: number): ShowProblem | null {
  const help = activeHelp(show)
  if (help) return { kind: 'help', tone: 'crit', minutes: Math.max(0, Math.floor((now - help.at) / 60_000)), go: 'run' }

  const downPlace = show.places.find((one) => one.state === 'down')
  if (downPlace) return { kind: 'place-down', tone: 'crit', placeName: downPlace.name, go: 'run' }

  if ((show.state === 'planned' || show.state === 'ready') && now >= show.start + ASK_LATE_MS) {
    return { kind: 'late-start', tone: 'crit', minutes: Math.floor((now - show.start) / 60_000), go: 'run' }
  }

  if ((show.state === 'planned' || show.state === 'ready') && !show.on.length && show.start - now <= ASK_STAFF_MS && show.start >= now - DAY_MS) {
    return { kind: 'no-host', tone: 'warn', go: 'checks' }
  }

  if ((show.state === 'planned' || show.state === 'ready') && show.start - now <= ASK_CHECK_MS) {
    const missing = show.checks.find((one) => !one.done && !one.warnOnly)
    if (missing) return { kind: 'check-late', tone: 'warn', checkLabel: missing.label, go: 'checks' }
  }

  if (show.state === 'on') {
    const quiet = quietMinutes(show, now)
    if (quiet !== null && quiet >= 6) return { kind: 'quiet', tone: 'warn', minutes: quiet, go: 'log' }
    if (isFigureStale(show, now)) return { kind: 'stale-figure', tone: 'warn', minutes: figureAgeMinutes(show, now) ?? 2, go: 'log' }
  }

  return null
}

/** One thing in the way for the host's before screen (null = all clear, silence). */
export type Blocker = { kind: 'no-place' | 'place-down' | 'check' | 'crew-note'; text: string; warnOnly?: boolean; checkId?: string; placeId?: string }
export function oneThingInWay(show: Show): Blocker | null {
  const down = show.places.find((one) => one.state === 'down')
  if (down) return { kind: 'place-down', text: down.name, placeId: down.id }
  const required = show.checks.find((one) => !one.done && !one.warnOnly)
  if (required) return { kind: 'check', text: required.label, checkId: required.id }
  const warning = show.checks.find((one) => !one.done && one.warnOnly)
  if (warning) return { kind: 'check', text: warning.label, warnOnly: true, checkId: warning.id }
  return null
}

/** Run-sheet clock & cascading overrun projection. */
export interface CueTiming {
  cue: ShowCue
  index: number
  status: 'done' | 'on' | 'next' | 'later'
  plannedStart: number
  plannedEnd: number
  projectedStart: number
  projectedEnd: number
  elapsedSec: number
  remainingSec: number
  overrunSec: number
  fill: number
}
export interface RunSheet {
  cues: CueTiming[]
  activeCueIndex: number
  nextCueIndex: number
  plannedStart: number
  plannedEnd: number
  projectedEnd: number
  deltaMs: number
  elapsedMs: number
}
export function runSheetOf(show: Show, now: number): RunSheet {
  const baseStart = show.start
  const plannedCueTotal = show.cues.reduce((sum, one) => sum + Math.max(0, one.seconds * 1000), 0)
  const plannedEnd = baseStart + Math.max(show.minutes * 60_000, plannedCueTotal)
  const activeCueIndex = show.cues.findIndex((one) => one.startedAt !== undefined && one.doneAt === undefined)
  const firstPending = show.cues.findIndex((one) => one.doneAt === undefined)
  const nextCueIndex = activeCueIndex >= 0 ? show.cues.findIndex((one, i) => i > activeCueIndex && one.doneAt === undefined) : firstPending

  const actualShowStart = startedAtOf(show)
  let plannedCursor = baseStart
  let projectedCursor = actualShowStart ?? baseStart
  const cues: CueTiming[] = []

  for (let i = 0; i < show.cues.length; i += 1) {
    const cue = show.cues[i]!
    const lengthMs = Math.max(10_000, cue.seconds * 1000)
    const plannedStart = plannedCursor
    const plannedCueEnd = plannedStart + lengthMs
    plannedCursor = plannedCueEnd

    if (cue.doneAt !== undefined) {
      const start = cue.startedAt ?? projectedCursor
      const end = Math.max(start, cue.doneAt)
      projectedCursor = end
      cues.push({ cue, index: i, status: 'done', plannedStart, plannedEnd: plannedCueEnd, projectedStart: start, projectedEnd: end, elapsedSec: Math.floor((end - start) / 1000), remainingSec: 0, overrunSec: Math.max(0, Math.floor((end - start - lengthMs) / 1000)), fill: 1 })
      continue
    }

    if (i === activeCueIndex && cue.startedAt !== undefined) {
      const elapsedMs = Math.max(0, now - cue.startedAt)
      const projectedEnd = Math.max(cue.startedAt + lengthMs, now)
      projectedCursor = projectedEnd
      const overrunSec = Math.max(0, Math.floor((elapsedMs - lengthMs) / 1000))
      cues.push({ cue, index: i, status: 'on', plannedStart, plannedEnd: plannedCueEnd, projectedStart: cue.startedAt, projectedEnd, elapsedSec: Math.floor(elapsedMs / 1000), remainingSec: Math.max(0, Math.ceil((lengthMs - elapsedMs) / 1000)), overrunSec, fill: Math.min(1, elapsedMs / lengthMs) })
      continue
    }

    const start = projectedCursor
    const end = start + lengthMs
    projectedCursor = end
    cues.push({ cue, index: i, status: i === nextCueIndex ? 'next' : 'later', plannedStart, plannedEnd: plannedCueEnd, projectedStart: start, projectedEnd: end, elapsedSec: 0, remainingSec: cue.seconds, overrunSec: 0, fill: 0 })
  }

  const projectedEnd = Math.max(projectedCursor, show.cues.length ? projectedCursor : (actualShowStart ?? baseStart) + show.minutes * 60_000)
  const deltaMs = projectedEnd - plannedEnd
  const elapsedMs = actualShowStart ? Math.max(0, (endedAtOf(show) ?? now) - actualShowStart) : 0
  return { cues, activeCueIndex, nextCueIndex, plannedStart: baseStart, plannedEnd, projectedEnd, deltaMs, elapsedMs }
}

export function reorderCues(cues: ShowCue[], fromIndex: number, toIndex: number): ShowCue[] {
  if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0 || fromIndex >= cues.length || toIndex >= cues.length) return cues
  const copy = [...cues]
  const [moved] = copy.splice(fromIndex, 1)
  copy.splice(toIndex, 0, moved!)
  return copy
}

/** Recap analytics & comparison with last 5 completed shows of the same host. */
export interface PlaceTotal { id: string; name: string; viewers: number | null; goal: number | null; amount: number | null; returning: number | null }
export interface RecapSummary {
  lengthMin: number
  plannedMin: number
  bestMinute: { at: number; viewers: number } | null
  goalCurrent: number | null
  goalTarget: number
  goalShare: number | null
  perPlace: PlaceTotal[]
  returning: number | null
  latestRecap?: ShowRecap
}
export function recapOf(show: Show): RecapSummary {
  const start = startedAtOf(show) ?? show.start
  const end = endedAtOf(show) ?? show.figures.at(-1)?.at ?? start + show.minutes * 60_000
  const lengthMin = Math.max(0, Math.round((end - start) / 60_000))

  // Peak minute across aggregate or summed per-minute viewer readings.
  const byMin = new Map<number, number>()
  for (const fig of show.figures) {
    if (fig.viewers === null || fig.viewers === undefined) continue
    const minBucket = Math.floor(fig.at / 60_000) * 60_000
    const prev = byMin.get(minBucket) ?? 0
    byMin.set(minBucket, fig.place ? prev + fig.viewers : Math.max(prev, fig.viewers))
  }
  let bestMinute: { at: number; viewers: number } | null = null
  for (const [at, viewers] of byMin) if (!bestMinute || viewers > bestMinute.viewers) bestMinute = { at, viewers }

  const goalInfo = currentGoalProgress(show)
  const perPlace: PlaceTotal[] = show.places.map((place) => {
    const mine = show.figures.filter((one) => one.place === place.id)
    const last = mine.at(-1)
    const peak = mine.map((one) => one.viewers).filter((v): v is number => v !== null && v !== undefined)
    const goalVals = mine.map((one) => one.goal).filter((v): v is number => v !== null && v !== undefined)
    const amountVals = mine.map((one) => one.amount).filter((v): v is number => v !== null && v !== undefined)
    const retVals = mine.map((one) => one.returning).filter((v): v is number => v !== null && v !== undefined)
    return {
      id: place.id,
      name: place.name,
      viewers: peak.length ? Math.max(...peak) : null,
      goal: goalVals.length ? Math.max(...goalVals) : last?.goal ?? null,
      amount: amountVals.length ? Math.max(...amountVals) : null,
      returning: retVals.length ? Math.max(...retVals) : null,
    }
  })

  const retOverall = [...show.figures].reverse().find((one) => !one.place && one.returning !== null && one.returning !== undefined)?.returning
  const placeRet = perPlace.map((one) => one.returning).filter((v): v is number => v !== null)
  const returning = retOverall ?? (placeRet.length ? placeRet.reduce((a, b) => a + b, 0) : null)

  return { lengthMin, plannedMin: show.minutes, bestMinute, goalCurrent: goalInfo.current, goalTarget: goalInfo.target, goalShare: goalInfo.share, perPlace, returning, latestRecap: show.recaps?.at(-1) }
}

export interface HostComparison { count: number; avgLengthMin: number; avgPeak: number | null; avgGoalShare: number | null; lengthDeltaMin: number; peakDelta: number | null; goalShareDelta: number | null }
export function compareLastFive(show: Show, allShows: Show[]): HostComparison | null {
  if (!show.on.length) return null
  const current = recapOf(show)
  const prior = allShows
    .filter((one) => one.id !== show.id && one.state === 'over' && one.start <= show.start && one.on.some((id) => show.on.includes(id)))
    .sort((a, z) => z.start - a.start)
    .slice(0, 5)
  if (!prior.length) return null
  const summaries = prior.map(recapOf)
  const avgLengthMin = Math.round(summaries.reduce((sum, one) => sum + one.lengthMin, 0) / summaries.length)
  const peaks = summaries.map((one) => one.bestMinute?.viewers).filter((v): v is number => v !== undefined)
  const shares = summaries.map((one) => one.goalShare).filter((v): v is number => v !== null)
  const avgPeak = peaks.length ? Math.round(peaks.reduce((a, b) => a + b, 0) / peaks.length) : null
  const avgGoalShare = shares.length ? Math.round(shares.reduce((a, b) => a + b, 0) / shares.length) : null
  return {
    count: prior.length,
    avgLengthMin,
    avgPeak,
    avgGoalShare,
    lengthDeltaMin: current.lengthMin - avgLengthMin,
    peakDelta: current.bestMinute && avgPeak !== null ? current.bestMinute.viewers - avgPeak : null,
    goalShareDelta: current.goalShare !== null && avgGoalShare !== null ? current.goalShare - avgGoalShare : null,
  }
}

export function draftRecapSentences(show: Show, summary: RecapSummary, lang: Lang): [string, string, string] {
  const diffMin = summary.lengthMin - summary.plannedMin
  const topPlace = [...summary.perPlace].sort((a, z) => (z.viewers ?? -1) - (a.viewers ?? -1))[0]
  if (lang === 'vi') {
    const s1 = diffMin === 0 ? `Buổi diễn chạy đúng ${summary.lengthMin} phút như kế hoạch.` : diffMin > 0 ? `Buổi diễn dài ${summary.lengthMin} phút, lố ${diffMin} phút so với kế hoạch.` : `Buổi diễn kết thúc sớm ${Math.abs(diffMin)} phút (chạy ${summary.lengthMin} phút).`
    const s2 = summary.bestMinute ? `Phút cao nhất đạt ${formatWhole(summary.bestMinute.viewers, lang)} người xem${topPlace?.name ? `, mạnh nhất ở ${topPlace.name}` : ''}.` : 'Chưa có đủ số liệu người xem theo phút để tìm đỉnh.'
    const s3 = summary.goalShare !== null ? `Đạt ${summary.goalShare}% mục tiêu${summary.returning !== null ? ` với ${formatWhole(summary.returning, lang)} người quay lại` : ''}.` : `Hãy bổ sung số liệu mục tiêu và ghi lại điều cần chỉnh cho ${show.title}.`
    return [s1, s2, s3]
  }
  const s1 = diffMin === 0 ? `The show ran on plan at ${summary.lengthMin} minutes.` : diffMin > 0 ? `The show ran ${summary.lengthMin} minutes, ${diffMin} over the planned ${summary.plannedMin}.` : `The show wrapped ${Math.abs(diffMin)} minutes early at ${summary.lengthMin} minutes.`
  const s2 = summary.bestMinute ? `Best minute peaked at ${formatWhole(summary.bestMinute.viewers, lang)} viewers${topPlace?.name ? `, led by ${topPlace.name}` : ''}.` : 'No viewer readings were logged, so no peak minute was recorded.'
  const s3 = summary.goalShare !== null ? `Goal finished at ${summary.goalShare}%${summary.returning !== null ? ` with ${formatWhole(summary.returning, lang)} returning viewers` : ''}.` : `Log final figures next time so ${show.title} can be compared cleanly.`
  return [s1, s2, s3]
}

export function showMedals(show: Show, allShows: Show[]): ('first-show' | 'longest-show')[] {
  if (show.state !== 'over' || !show.on.length) return []
  const earned: ('first-show' | 'longest-show')[] = []
  const prior = allShows.filter((one) => one.id !== show.id && one.state === 'over' && one.start < show.start && one.on.some((id) => show.on.includes(id)))
  if (!prior.length) {
    earned.push('first-show')
    return earned
  }
  const myLen = recapOf(show).lengthMin
  const maxPrior = Math.max(...prior.map((one) => recapOf(one).lengthMin))
  if (myLen > maxPrior && myLen > 0) earned.push('longest-show')
  return earned
}

/** Asks derived from shows: nobody on within 48h, check not done 15m before, late start 5m past, or open SOS help. */
export interface ShowAsk { id: string; show: Show; kind: 'no-host' | 'check-late' | 'late-start' | 'help-open'; at: number; until?: number; detail?: string }
export function showAsksOf(shows: Show[], now: number): ShowAsk[] {
  const out: ShowAsk[] = []
  for (const show of shows) {
    if (show.state === 'over' || show.state === 'off') continue
    const help = activeHelp(show)
    if (help) out.push({ id: `help:${show.id}:${help.id}`, show, kind: 'help-open', at: help.at, detail: help.text })
    if (show.state === 'planned' || show.state === 'ready') {
      if (!show.on.length && show.start - now <= ASK_STAFF_MS && show.start >= now - DAY_MS) {
        out.push({ id: `no-host:${show.id}`, show, kind: 'no-host', at: show.start - ASK_STAFF_MS, until: show.start })
      }
      if (show.start - now <= ASK_CHECK_MS && show.start >= now - DAY_MS) {
        const missing = show.checks.find((one) => !one.done && !one.warnOnly)
        if (missing) out.push({ id: `check:${show.id}:${missing.id}`, show, kind: 'check-late', at: show.start - ASK_CHECK_MS, until: show.start, detail: missing.label })
      }
      if (now >= show.start + ASK_LATE_MS) {
        out.push({ id: `late:${show.id}`, show, kind: 'late-start', at: show.start + ASK_LATE_MS, until: show.start })
      }
    }
  }
  return out.sort((a, z) => a.at - z.at)
}

/** Server validation: immutable append-only log/figures, valid state and integer goal/figure counts. */
const VALID_STATES = new Set<ShowState>(['planned', 'ready', 'on', 'ending', 'over', 'off'])
const isIntOrNull = (v: unknown) => v === undefined || v === null || (typeof v === 'number' && Number.isInteger(v) && v >= 0)
const entrySame = (a: ShowEntry, b: ShowEntry | undefined) => !!b && a.id === b.id && a.at === b.at && a.by === b.by && a.kind === b.kind && a.text === b.text && a.cue === b.cue && a.place === b.place && a.to === b.to
export function wrongShow(was: Show | null, now: Show | null): true | 'fixed' {
  if (!now) return !was || (was.log.length === 0 && was.figures.length === 0) ? true : 'fixed'
  if (!VALID_STATES.has(now.state)) return 'fixed'
  if (!Number.isFinite(now.start) || !Number.isInteger(now.minutes) || now.minutes < 1 || now.minutes > 1440) return 'fixed'
  if (now.goal && (!Number.isInteger(now.goal.target) || now.goal.target < 0)) return 'fixed'
  if (now.figures.some((one) => !isIntOrNull(one.viewers) || !isIntOrNull(one.goal) || !isIntOrNull(one.amount) || !isIntOrNull(one.returning))) return 'fixed'
  if (was) {
    if (was.by !== now.by || was.at !== now.at) return 'fixed'
    if (now.log.length < was.log.length || !was.log.every((entry, i) => entrySame(entry, now.log[i]))) return 'fixed'
    if (now.figures.length < was.figures.length || !was.figures.every((fig, i) => {
      const next = now.figures[i]
      return !!next && fig.at === next.at && fig.place === next.place && fig.viewers === next.viewers && fig.goal === next.goal && fig.amount === next.amount && fig.returning === next.returning
    })) return 'fixed'
  }
  return true
}

export { shiftByDays }
