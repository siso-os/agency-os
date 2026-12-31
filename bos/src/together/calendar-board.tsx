// uihub: siso:bos-calendar-board
// Month, week, day and agenda calendar over people and things (vans, rooms, staff). Drag to move or resize by pointer,
// or nudge start time, lane and length with keyboard arrows and touch controls. Clashes are hatched and counted, with
// an all-day band, today's line, and live time-zone switching. Phone defaults to the agenda.
import { useCallback, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { useSized } from '../hooks/page.ts'
import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Clock,
  Globe,
  Minus,
  Move,
  Plus,
  TriangleAlert,
  Truck,
  Building2,
  X,
} from 'lucide-react'
import { Button, StatusBadge, getLocale, intlLocale } from '@siso-blocks/ui'
import { BosFrame, MoreRow, Trunc, useWindow } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import {
  ActorMark,
  addDaysKey,
  dayKeyInZone,
  formatClock,
  formatDayShort,
  formatMinutes,
  joinCls,
  monthGridDays,
  startOfWeekKey,
} from './shared.tsx'
import './together.css'

export type CalendarView = 'month' | 'week' | 'day' | 'agenda'

export interface CalendarResource {
  id: string
  name: string
  kind?: 'person' | 'vehicle' | 'room' | 'equipment'
  role?: string
  avatar?: string
}

export interface CalendarEvent {
  id: string
  title: string
  /** ISO start timestamp. */
  start: string
  /** ISO end timestamp. */
  end: string
  resourceId: string
  allDay?: boolean
  tone?: 'action' | 'ok' | 'warn' | 'crit' | 'info'
  location?: string
  refCode?: string
}

export interface CalendarMoveEvent {
  eventId: string
  start: string
  end: string
  resourceId: string
}

export interface CalendarBoardProps extends BosCommon {
  resources: CalendarResource[]
  events: CalendarEvent[]
  /** Initial focused day key, e.g. "2026-12-23". */
  anchorDay?: string
  /** Reference ISO timestamp for "today's line" (default current time). */
  nowIso?: string
  initialView?: CalendarView
  timeZones?: string[]
  defaultTimeZone?: string
  /** Hour range shown in timed grids (default 7..20). */
  startHour?: number
  endHour?: number
  onEventMove?: (move: CalendarMoveEvent) => void
  onEventSelect?: (event: CalendarEvent | null) => void
  /** Over the calendar. '' where the page already has its name. */
  title?: string
}

const DEFAULT_ZONES = ['UTC', 'Asia/Ho_Chi_Minh', 'Europe/London', 'America/New_York']
const HOUR_PX = 48
const SNAP_MIN = 30
const MONTH_CELL_CAP = 3
const LANE_RENDER_CAP = 120

function minutesInZone(iso: string, timeZone: string): number {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 0
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone,
    }).formatToParts(date)
    const h = Number(parts.find((p) => p.type === 'hour')?.value ?? '0')
    const m = Number(parts.find((p) => p.type === 'minute')?.value ?? '0')
    return (h === 24 ? 0 : h) * 60 + m
  } catch {
    return date.getUTCHours() * 60 + date.getUTCMinutes()
  }
}

function shiftIso(iso: string, deltaMin: number): string {
  const ms = new Date(iso).getTime()
  return new Date(ms + deltaMin * 60_000).toISOString()
}

/** Half-open [start, end) overlap detection so back-to-back events report zero clashes. (#461) */
export function findClashes(events: CalendarEvent[]): Set<string> {
  const byResource = new Map<string, { id: string; s: number; e: number }[]>()
  for (const ev of events) {
    if (ev.allDay) continue
    const s = new Date(ev.start).getTime()
    const e = new Date(ev.end).getTime()
    if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) continue
    const list = byResource.get(ev.resourceId) ?? []
    list.push({ id: ev.id, s, e })
    byResource.set(ev.resourceId, list)
  }
  const clash = new Set<string>()
  for (const list of byResource.values()) {
    list.sort((a, b) => a.s - b.s)
    for (let i = 0; i < list.length; i++) {
      const a = list[i]!
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j]!
        if (b.s >= a.e) break
        clash.add(a.id)
        clash.add(b.id)
      }
    }
  }
  return clash
}

/** Half-open [start, end) day check so an event ending at 00:00 never draws on the next day. (#461) */
export function eventTouchesDay(ev: CalendarEvent, dayKey: string, timeZone = 'UTC'): boolean {
  const startKey = dayKeyInZone(ev.start, timeZone)
  if (!startKey) return false
  if (startKey === dayKey) return true
  const sMs = new Date(ev.start).getTime()
  const eMs = new Date(ev.end).getTime()
  if (!Number.isFinite(sMs) || !Number.isFinite(eMs) || eMs <= sMs) return false
  // Step forward day by day using the zone's day key; subtract 1ms from end for half-open [start, end)
  const lastMs = eMs - 1
  const lastKey = dayKeyInZone(new Date(lastMs), timeZone)
  return dayKey >= startKey && dayKey <= lastKey
}

/** Pack overlapping event clusters into minimal reusable lanes. (#461) */
export function layoutLaneEvents(events: CalendarEvent[]): Map<string, { col: number; cols: number }> {
  const sorted = [...events].sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime() || new Date(b.end).getTime() - new Date(a.end).getTime())
  const result = new Map<string, { col: number; cols: number }>()
  let cluster: CalendarEvent[] = []
  let clusterEnd = -Infinity
  const flush = () => {
    if (!cluster.length) return
    const colEnds: number[] = []
    const assigned: { id: string; col: number }[] = []
    for (const ev of cluster) {
      const s = new Date(ev.start).getTime()
      const e = new Date(ev.end).getTime()
      let col = colEnds.findIndex((end) => end <= s)
      if (col === -1) {
        col = colEnds.length
        colEnds.push(e)
      } else {
        colEnds[col] = e
      }
      assigned.push({ id: ev.id, col })
    }
    const cols = Math.max(1, colEnds.length)
    for (const item of assigned) result.set(item.id, { col: item.col, cols })
    cluster = []
    clusterEnd = -Infinity
  }
  for (const ev of sorted) {
    const s = new Date(ev.start).getTime()
    const e = new Date(ev.end).getTime()
    if (cluster.length && s >= clusterEnd) flush()
    cluster.push(ev)
    clusterEnd = Math.max(clusterEnd, e)
  }
  flush()
  return result
}

function ResourceGlyph({ resource }: { resource: CalendarResource }) {
  if (resource.kind === 'vehicle') {
    return (
      <span className="bos-cal-res-icon" aria-hidden="true">
        <Truck size={14} strokeWidth={1.75} />
      </span>
    )
  }
  if (resource.kind === 'room' || resource.kind === 'equipment') {
    return (
      <span className="bos-cal-res-icon" aria-hidden="true">
        <Building2 size={14} strokeWidth={1.75} />
      </span>
    )
  }
  return <ActorMark actor={{ id: resource.id, name: resource.name, avatar: resource.avatar, kind: 'person' }} size={24} />
}

function useCompactCalendar(ref: React.RefObject<HTMLDivElement | null>): boolean {
  const [compact, setCompact] = useState(false)
  useSized(ref, (el) => setCompact((el.clientWidth || window.innerWidth) < 640))
  return compact
}

interface DragState {
  eventId: string
  mode: 'move' | 'resize'
  startY: number
  originStart: string
  originEnd: string
  originResourceId: string
  deltaMin: number
}

export function CalendarBoard({
  resources,
  events,
  anchorDay = '2026-12-23',
  nowIso = '2026-12-23T10:30:00Z',
  initialView = 'day',
  timeZones = DEFAULT_ZONES,
  defaultTimeZone = 'UTC',
  startHour = 7,
  endHour = 20,
  onEventMove,
  onEventSelect,
  title,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: CalendarBoardProps) {
  const t = useBosT()
  const rootRef = useRef<HTMLDivElement>(null)
  const isCompact = useCompactCalendar(rootRef)
  const [chosenView, setChosenView] = useState<CalendarView | null>(null)
  const view: CalendarView = chosenView ?? (isCompact ? 'agenda' : initialView)
  const [dayKey, setDayKey] = useState(anchorDay)
  const [zone, setZone] = useState(defaultTimeZone)
  const [edits, setEdits] = useState<Record<string, { start: string; end: string; resourceId: string }>>({})
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [drag, setDrag] = useState<DragState | null>(null)
  const [showClashesOnly, setShowClashesOnly] = useState(false)

  const liveEvents = useMemo(() => {
    const mapped = events.map((ev) => {
      const patch = edits[ev.id]
      return patch ? { ...ev, ...patch } : ev
    })
    return mapped
  }, [events, edits])

  const clashIds = useMemo(() => findClashes(liveEvents), [liveEvents])

  const visibleEvents = useMemo(
    () => (showClashesOnly ? liveEvents.filter((ev) => clashIds.has(ev.id)) : liveEvents),
    [liveEvents, showClashesOnly, clashIds],
  )

  const resourceMap = useMemo(() => {
    const map = new Map<string, CalendarResource>()
    for (const r of resources) map.set(r.id, r)
    return map
  }, [resources])

  const byDay = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>()
    for (const ev of visibleEvents) {
      const k = dayKeyInZone(ev.start, zone)
      const list = map.get(k) ?? []
      list.push(ev)
      map.set(k, list)
    }
    return map
  }, [visibleEvents, zone])

  const todayKey = useMemo(() => dayKeyInZone(nowIso, zone), [nowIso, zone])
  const nowMinutes = useMemo(() => minutesInZone(nowIso, zone), [nowIso, zone])
  const hours = useMemo(
    () => Array.from({ length: Math.max(1, endHour - startHour) }, (_, i) => startHour + i),
    [startHour, endHour],
  )
  const gridHeight = hours.length * HOUR_PX
  const nowTop = ((nowMinutes - startHour * 60) / 60) * HOUR_PX
  const showNowLine = nowMinutes >= startHour * 60 && nowMinutes <= endHour * 60

  const selectedEvent = useMemo(
    () => liveEvents.find((ev) => ev.id === selectedId) ?? null,
    [liveEvents, selectedId],
  )

  const applyMove = useCallback((ev: CalendarEvent, nextStart: string, nextEnd: string, nextResourceId: string) => {
    if (readOnly) return
    if (new Date(nextEnd).getTime() <= new Date(nextStart).getTime()) return
    setEdits((prev) => ({
      ...prev,
      [ev.id]: { start: nextStart, end: nextEnd, resourceId: nextResourceId },
    }))
    onEventMove?.({ eventId: ev.id, start: nextStart, end: nextEnd, resourceId: nextResourceId })
  }, [readOnly, onEventMove])

  const nudgeEvent = useCallback((ev: CalendarEvent, deltaMin: number, extendMin = 0, laneStep = 0) => {
    if (readOnly) return
    const nextStart = deltaMin ? shiftIso(ev.start, deltaMin) : ev.start
    const rawEnd = deltaMin || extendMin ? shiftIso(ev.end, deltaMin + extendMin) : ev.end
    const minEnd = shiftIso(nextStart, SNAP_MIN)
    const nextEnd = new Date(rawEnd).getTime() < new Date(minEnd).getTime() ? minEnd : rawEnd
    let nextRes = ev.resourceId
    if (laneStep && resources.length > 1) {
      const idx = resources.findIndex((r) => r.id === ev.resourceId)
      const nextIdx = Math.max(0, Math.min(resources.length - 1, idx + laneStep))
      nextRes = resources[nextIdx]!.id
    }
    applyMove(ev, nextStart, nextEnd, nextRes)
  }, [readOnly, resources, applyMove])

  const beginDrag = (e: ReactPointerEvent, ev: CalendarEvent, mode: 'move' | 'resize') => {
    if (readOnly || ev.allDay) return
    e.stopPropagation()
    ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
    setSelectedId(ev.id)
    onEventSelect?.(ev)
    setDrag({
      eventId: ev.id,
      mode,
      startY: e.clientY,
      originStart: ev.start,
      originEnd: ev.end,
      originResourceId: ev.resourceId,
      deltaMin: 0,
    })
  }

  const moveDrag = (e: ReactPointerEvent) => {
    if (!drag) return
    const rawMin = ((e.clientY - drag.startY) / HOUR_PX) * 60
    const snapped = Math.round(rawMin / SNAP_MIN) * SNAP_MIN
    if (snapped !== drag.deltaMin) {
      setDrag({ ...drag, deltaMin: snapped })
    }
  }

  const endDrag = () => {
    if (!drag) return
    const ev = liveEvents.find((x) => x.id === drag.eventId)
    if (ev && drag.deltaMin !== 0) {
      if (drag.mode === 'move') {
        applyMove(ev, shiftIso(drag.originStart, drag.deltaMin), shiftIso(drag.originEnd, drag.deltaMin), drag.originResourceId)
      } else {
        const candidate = shiftIso(drag.originEnd, drag.deltaMin)
        const minEnd = shiftIso(drag.originStart, SNAP_MIN)
        const finalEnd = new Date(candidate).getTime() < new Date(minEnd).getTime() ? minEnd : candidate
        applyMove(ev, drag.originStart, finalEnd, drag.originResourceId)
      }
    }
    setDrag(null)
  }

  const onEventKeyDown = (e: KeyboardEvent<HTMLElement>, ev: CalendarEvent) => {
    if (readOnly || ev.allDay) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      nudgeEvent(ev, e.shiftKey ? 0 : SNAP_MIN, e.shiftKey ? SNAP_MIN : 0)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      nudgeEvent(ev, e.shiftKey ? 0 : -SNAP_MIN, e.shiftKey ? -SNAP_MIN : 0)
    } else if (e.key === 'ArrowRight') {
      e.preventDefault()
      if (view === 'day') nudgeEvent(ev, 0, 0, 1)
      else nudgeEvent(ev, 24 * 60)
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      if (view === 'day') nudgeEvent(ev, 0, 0, -1)
      else nudgeEvent(ev, -24 * 60)
    } else if (e.key === 'Escape') {
      setSelectedId(null)
      onEventSelect?.(null)
    }
  }

  const shiftPeriod = (dir: -1 | 1) => {
    if (view === 'month') {
      const [y, m] = dayKey.split('-').map(Number)
      const next = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1 + dir, 1))
      setDayKey(next.toISOString().slice(0, 10))
    } else if (view === 'week') {
      setDayKey(addDaysKey(dayKey, dir * 7))
    } else {
      setDayKey(addDaysKey(dayKey, dir))
    }
  }

  const locale = intlLocale(getLocale())
  const periodHeading = useMemo(() => {
    const [y, m, d] = dayKey.split('-').map(Number)
    const dt = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1, 12))
    if (view === 'month') return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(dt)
    if (view === 'week') {
      const ws = startOfWeekKey(dayKey)
      const we = addDaysKey(ws, 6)
      return `${formatDayShort(`${ws}T12:00:00Z`, 'UTC')} – ${formatDayShort(`${we}T12:00:00Z`, 'UTC')}`
    }
    return new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(dt)
  }, [dayKey, view, locale])

  const dayEvents = useMemo(() => byDay.get(dayKey) ?? [], [byDay, dayKey])
  const weekDays = useMemo(() => {
    const start = startOfWeekKey(dayKey)
    return Array.from({ length: 7 }, (_, i) => addDaysKey(start, i))
  }, [dayKey])
  const monthDays = useMemo(() => {
    const [y, m] = dayKey.split('-').map(Number)
    return monthGridDays(y ?? 2026, (m ?? 1) - 1)
  }, [dayKey])
  const currentMonth = Number(dayKey.slice(5, 7))

  const agendaSorted = useMemo(() => {
    const list = [...visibleEvents].sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime())
    return list
  }, [visibleEvents])
  const agendaWin = useWindow(agendaSorted, 40)

  const renderTimedEvent = (ev: CalendarEvent, layout?: { col: number; cols: number }) => {
    const isDragging = drag?.eventId === ev.id
    const effStart = isDragging && drag.mode === 'move' ? shiftIso(drag.originStart, drag.deltaMin) : ev.start
    const effEnd = isDragging
      ? drag.mode === 'move'
        ? shiftIso(drag.originEnd, drag.deltaMin)
        : (() => {
            const c = shiftIso(drag.originEnd, drag.deltaMin)
            const minE = shiftIso(drag.originStart, SNAP_MIN)
            return new Date(c).getTime() < new Date(minE).getTime() ? minE : c
          })()
      : ev.end
    const sMin = minutesInZone(effStart, zone)
    const eMin = minutesInZone(effEnd, zone)
    const clampedStart = Math.max(startHour * 60, sMin)
    const clampedEnd = Math.min(endHour * 60, Math.max(clampedStart + 25, eMin <= sMin ? endHour * 60 : eMin))
    const top = ((clampedStart - startHour * 60) / 60) * HOUR_PX
    const height = Math.max(24, ((clampedEnd - clampedStart) / 60) * HOUR_PX)
    const clash = clashIds.has(ev.id)
    const selected = selectedId === ev.id
    const col = layout?.col ?? 0
    const cols = layout?.cols ?? 1
    const widthPct = 100 / cols
    const leftPct = col * widthPct
    return (
      <div
        key={ev.id}
        role="button"
        tabIndex={0}
        aria-label={`${ev.title}, ${formatClock(effStart, zone)}–${formatClock(effEnd, zone)}${clash ? `, ${t('cal.clash')}` : ''}`}
        className="bos-cal-event"
        data-tone={ev.tone ?? 'action'}
        data-clash={clash || undefined}
        data-selected={selected || undefined}
        data-dragging={isDragging || undefined}
        style={{
          insetBlockStart: `${top}px`,
          blockSize: `${height}px`,
          insetInlineStart: `calc(${leftPct}% + 3px)`,
          inlineSize: `calc(${widthPct}% - 6px)`,
        }}
        onClick={(e) => { e.stopPropagation(); setSelectedId(ev.id); onEventSelect?.(ev) }}
        onPointerDown={(e) => beginDrag(e, ev, 'move')}
        onKeyDown={(e) => onEventKeyDown(e, ev)}
      >
        <div className="bos-cal-event-head">
          <b className="bos-trunc" dir="auto">{ev.title}</b>
          {clash ? <TriangleAlert size={12} aria-hidden="true" className="bos-cal-clash-icon" /> : null}
        </div>
        {height >= 36 ? (
          <span className="bos-cal-event-time bos-num">
            {formatClock(effStart, zone)}–{formatClock(effEnd, zone)}
            {ev.location ? ` · ${ev.location}` : ''}
          </span>
        ) : null}
        {!readOnly ? (
          <span
            className="bos-cal-resize"
            aria-hidden="true"
            onPointerDown={(e) => beginDrag(e, ev, 'resize')}
          />
        ) : null}
      </div>
    )
  }

  const allDayDay = dayEvents.filter((ev) => ev.allDay)

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('cal.label')} height={560}>
      {() => (
        <div
          ref={rootRef}
          className={joinCls('bos bos-cal', className)}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          aria-label={title ?? t('cal.label')}
        >
          <header className="bos-cal-head">
            <div className="bos-cal-head-left">
              {title === '' ? null : <h1>{title ?? t('cal.label')}</h1>}
              <div className="bos-cal-nav">
                <Button size="sm" variant="outline" onClick={() => setDayKey(todayKey)}>{t('cal.today')}</Button>
                <button type="button" className="bos-cal-icon-btn" aria-label={t('cal.prev')} onClick={() => shiftPeriod(-1)}>
                  <ChevronLeft size={16} aria-hidden="true" />
                </button>
                <button type="button" className="bos-cal-icon-btn" aria-label={t('cal.next')} onClick={() => shiftPeriod(1)}>
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
                <span className="bos-cal-period">{periodHeading}</span>
              </div>
            </div>

            <div className="bos-cal-head-right">
              {clashIds.size > 0 ? (
                <button
                  type="button"
                  className="bos-cal-clash-pill"
                  aria-pressed={showClashesOnly}
                  onClick={() => setShowClashesOnly((v) => !v)}
                >
                  <TriangleAlert size={13} aria-hidden="true" />
                  <span className="bos-num">{t('cal.clashes', { count: clashIds.size })}</span>
                </button>
              ) : null}

              <label className="bos-cal-tz">
                <Globe size={14} aria-hidden="true" />
                <select aria-label={t('cal.timeZone')} value={zone} onChange={(e) => setZone(e.target.value)}>
                  {timeZones.map((z) => <option key={z} value={z}>{z.replaceAll('_', ' ')}</option>)}
                </select>
              </label>

              <div className="bos-cal-views" role="tablist" aria-label={t('cal.viewLabel')}>
                {(['day', 'week', 'month', 'agenda'] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    role="tab"
                    aria-selected={view === v}
                    onClick={() => setChosenView(v)}
                  >
                    {t(`cal.view.${v}`)}
                  </button>
                ))}
              </div>
            </div>
          </header>

          {selectedEvent ? (
            <div className="bos-cal-selected-bar" role="region" aria-label={t('cal.selectedEvent')}>
              <div className="bos-cal-sel-info">
                <b className="bos-trunc" dir="auto">{selectedEvent.title}</b>
                <span className="bos-num bos-muted">
                  {formatClock(selectedEvent.start, zone)}–{formatClock(selectedEvent.end, zone)} · {resourceMap.get(selectedEvent.resourceId)?.name ?? '—'}
                </span>
                {clashIds.has(selectedEvent.id) ? <StatusBadge tone="crit">{t('cal.clash')}</StatusBadge> : null}
              </div>
              {!readOnly && !selectedEvent.allDay ? (
                <div className="bos-cal-sel-controls">
                  <Button size="sm" variant="outline" onClick={() => nudgeEvent(selectedEvent, -SNAP_MIN)}>
                    <ArrowLeft size={13} aria-hidden="true" />{t('cal.earlier')}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => nudgeEvent(selectedEvent, SNAP_MIN)}>
                    {t('cal.later')}<ArrowRight size={13} aria-hidden="true" />
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => nudgeEvent(selectedEvent, 0, -SNAP_MIN)}>
                    <Minus size={13} aria-hidden="true" />30m
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => nudgeEvent(selectedEvent, 0, SNAP_MIN)}>
                    <Plus size={13} aria-hidden="true" />30m
                  </Button>
                  {resources.length > 1 ? (
                    <Button size="sm" variant="outline" onClick={() => nudgeEvent(selectedEvent, 0, 0, 1)}>
                      <Move size={13} aria-hidden="true" />{t('cal.nextLane')}
                    </Button>
                  ) : null}
                </div>
              ) : null}
              <button type="button" className="bos-cal-icon-btn" aria-label={t('cal.close')} onClick={() => { setSelectedId(null); onEventSelect?.(null) }}>
                <X size={15} aria-hidden="true" />
              </button>
            </div>
          ) : null}

          {view === 'day' ? (
            <div className="bos-cal-day-wrap">
              <div className="bos-cal-lane-heads" style={{ gridTemplateColumns: `64px repeat(${Math.max(1, resources.length)}, minmax(170px, 1fr))` }}>
                <div className="bos-cal-corner">{t('cal.allDay')}</div>
                {resources.map((res) => {
                  const resAllDay = allDayDay.filter((ev) => ev.resourceId === res.id)
                  return (
                    <div key={res.id} className="bos-cal-lane-head">
                      <div className="bos-cal-res-label">
                        <ResourceGlyph resource={res} />
                        <span className="bos-trunc">{res.name}</span>
                        {res.role ? <small className="bos-muted">{res.role}</small> : null}
                      </div>
                      {resAllDay.length > 0 ? (
                        <div className="bos-cal-allday-pills">
                          {resAllDay.map((ev) => (
                            <button
                              key={ev.id}
                              type="button"
                              className="bos-cal-allday-pill"
                              data-tone={ev.tone ?? 'info'}
                              onClick={() => { setSelectedId(ev.id); onEventSelect?.(ev) }}
                            >
                              <Trunc>{ev.title}</Trunc>
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  )
                })}
              </div>

              <div className="bos-cal-grid-scroll">
                <div className="bos-cal-grid" style={{ gridTemplateColumns: `64px repeat(${Math.max(1, resources.length)}, minmax(170px, 1fr))`, blockSize: `${gridHeight}px` }}>
                  <div className="bos-cal-hours">
                    {hours.map((h) => (
                      <div key={h} className="bos-cal-hour bos-num" style={{ blockSize: `${HOUR_PX}px` }}>
                        {formatMinutes(h * 60)}
                      </div>
                    ))}
                  </div>
                  {resources.map((res) => {
                    const timed = dayEvents.filter((ev) => !ev.allDay && ev.resourceId === res.id)
                    const drawn = timed.slice(0, LANE_RENDER_CAP)
                    const laneLayout = layoutLaneEvents(drawn)
                    return (
                      <div key={res.id} className="bos-cal-lane">
                        {hours.map((h) => <div key={h} className="bos-cal-slot" style={{ blockSize: `${HOUR_PX}px` }} />)}
                        {drawn.map((ev) => renderTimedEvent(ev, laneLayout.get(ev.id)))}
                        {timed.length > LANE_RENDER_CAP ? (
                          <span className="bos-cal-overflow-note">+{timed.length - LANE_RENDER_CAP}</span>
                        ) : null}
                      </div>
                    )
                  })}
                  {dayKey === todayKey && showNowLine ? (
                    <div className="bos-cal-now" style={{ insetBlockStart: `${nowTop}px` }} aria-hidden="true">
                      <span />
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}

          {view === 'week' ? (
            <div className="bos-cal-week-wrap">
              <div className="bos-cal-week-heads" style={{ gridTemplateColumns: `160px repeat(7, minmax(120px, 1fr))` }}>
                <div className="bos-cal-corner">{t('cal.resources')}</div>
                {weekDays.map((dk) => {
                  const dt = new Date(`${dk}T12:00:00Z`)
                  const label = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(dt)
                  const num = dt.getUTCDate()
                  const isToday = dk === todayKey
                  return (
                    <button
                      key={dk}
                      type="button"
                      className="bos-cal-week-day"
                      data-today={isToday || undefined}
                      onClick={() => { setDayKey(dk); setChosenView('day') }}
                    >
                      <span>{label}</span>
                      <b className="bos-num">{num}</b>
                    </button>
                  )
                })}
              </div>

              <div className="bos-cal-week-body">
                {resources.map((res) => (
                  <div key={res.id} className="bos-cal-week-row" style={{ gridTemplateColumns: `160px repeat(7, minmax(120px, 1fr))` }}>
                    <div className="bos-cal-res-cell">
                      <ResourceGlyph resource={res} />
                      <div className="bos-cal-res-meta">
                        <b className="bos-trunc">{res.name}</b>
                        {res.role ? <small className="bos-muted">{res.role}</small> : null}
                      </div>
                    </div>
                    {weekDays.map((dk) => {
                      const items = (byDay.get(dk) ?? []).filter((ev) => ev.resourceId === res.id)
                      const shown = items.slice(0, MONTH_CELL_CAP)
                      const more = items.length - shown.length
                      return (
                        <div key={dk} className="bos-cal-week-cell" data-today={dk === todayKey || undefined}>
                          {shown.map((ev) => (
                            <button
                              key={ev.id}
                              type="button"
                              className="bos-cal-chip"
                              data-tone={ev.tone ?? 'action'}
                              data-clash={clashIds.has(ev.id) || undefined}
                              data-allday={ev.allDay || undefined}
                              onClick={() => { setSelectedId(ev.id); onEventSelect?.(ev) }}
                            >
                              {!ev.allDay ? <span className="bos-num bos-cal-chip-t">{formatClock(ev.start, zone)}</span> : null}
                              <Trunc>{ev.title}</Trunc>
                              {clashIds.has(ev.id) ? <TriangleAlert size={11} aria-hidden="true" /> : null}
                            </button>
                          ))}
                          {more > 0 ? (
                            <button type="button" className="bos-cal-more" onClick={() => { setDayKey(dk); setChosenView('day') }}>
                              +{more}
                            </button>
                          ) : null}
                        </div>
                      )
                    })}
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {view === 'month' ? (
            <div className="bos-cal-month-wrap">
              <div className="bos-cal-month-dow">
                {weekDays.map((dk) => (
                  <span key={dk}>{new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${dk}T12:00:00Z`))}</span>
                ))}
              </div>
              <div className="bos-cal-month-grid">
                {monthDays.map((dk) => {
                  const dt = new Date(`${dk}T12:00:00Z`)
                  const inMonth = dt.getUTCMonth() + 1 === currentMonth
                  const isToday = dk === todayKey
                  const items = byDay.get(dk) ?? []
                  const shown = items.slice(0, MONTH_CELL_CAP)
                  const more = items.length - shown.length
                  return (
                    <div key={dk} className="bos-cal-month-cell" data-outside={!inMonth || undefined} data-today={isToday || undefined}>
                      <button type="button" className="bos-cal-day-num bos-num" onClick={() => { setDayKey(dk); setChosenView('day') }}>
                        {dt.getUTCDate()}
                      </button>
                      <div className="bos-cal-month-items">
                        {shown.map((ev) => (
                          <button
                            key={ev.id}
                            type="button"
                            className="bos-cal-chip"
                            data-tone={ev.tone ?? 'action'}
                            data-clash={clashIds.has(ev.id) || undefined}
                            data-allday={ev.allDay || undefined}
                            onClick={() => { setSelectedId(ev.id); onEventSelect?.(ev) }}
                          >
                            <Trunc>{ev.title}</Trunc>
                          </button>
                        ))}
                        {more > 0 ? (
                          <button type="button" className="bos-cal-more" onClick={() => { setDayKey(dk); setChosenView('day') }}>
                            +{more}
                          </button>
                        ) : null}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          ) : null}

          {view === 'agenda' ? (
            <div className="bos-cal-agenda">
              {!agendaSorted.length ? (
                <div className="bos-cal-empty">
                  <CalendarClock size={22} aria-hidden="true" />
                  <p>{t('cal.empty')}</p>
                </div>
              ) : (
                <>
                  <ul>
                    {agendaWin.shown.map((ev) => {
                      const res = resourceMap.get(ev.resourceId)
                      const clash = clashIds.has(ev.id)
                      return (
                        <li key={ev.id}>
                          <button
                            type="button"
                            className="bos-cal-agenda-row"
                            data-clash={clash || undefined}
                            data-selected={selectedId === ev.id || undefined}
                            onClick={() => { setSelectedId(ev.id); onEventSelect?.(ev) }}
                          >
                            <span className="bos-cal-agenda-when">
                              <b className="bos-num">{formatDayShort(ev.start, zone)}</b>
                              <small className="bos-num">
                                {ev.allDay ? t('cal.allDay') : `${formatClock(ev.start, zone)}–${formatClock(ev.end, zone)}`}
                              </small>
                            </span>
                            <span className="bos-cal-agenda-main">
                              <b className="bos-trunc" dir="auto">{ev.title}</b>
                              <small>
                                {res ? res.name : '—'}
                                {ev.location ? ` · ${ev.location}` : ''}
                              </small>
                            </span>
                            {clash ? <StatusBadge tone="crit">{t('cal.clash')}</StatusBadge> : (
                              <Clock size={14} aria-hidden="true" className="bos-muted" />
                            )}
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                  {agendaWin.hasMore ? (
                    <MoreRow shown={agendaWin.shown.length} total={agendaWin.total} step={agendaWin.step} onMore={agendaWin.showMore} />
                  ) : null}
                </>
              )}
            </div>
          ) : null}
        </div>
      )}
    </BosFrame>
  )
}
