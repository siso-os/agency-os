// origin: siso build. All workspace mutations for shows: every event appends to `log` (immutable), never editing past entries.
import type { Box } from '../base/box.ts'
import { newId, type Lang, type PictureHealth, type Show, type ShowCheck, type ShowClip, type ShowCrew, type ShowCue, type ShowEntry, type ShowEntryKind, type ShowFigure, type ShowOverlay, type ShowPlace, type ShowPlaceState, type ShowRecap, type ShowState, type ShowTalkItem } from '../base/model.ts'
import { createOverlayConfig } from './goals.ts'
import { activeBreak, activeHelp, allPlacesClosed, draftRecapSentences, recapOf, reorderCues } from './shows.ts'

const makeEntry = (by: string, kind: ShowEntryKind, more: Partial<Omit<ShowEntry, 'id' | 'at' | 'by' | 'kind'>> = {}, at = Date.now()): ShowEntry => ({
  id: newId(),
  at,
  by,
  kind,
  ...more,
})

const patchWithEntry = (box: Box, show: Show, patch: Partial<Show>, kind: ShowEntryKind, more: Partial<Omit<ShowEntry, 'id' | 'at' | 'by' | 'kind'>> = {}, at = Date.now()) => {
  box.patch('show', show.id, {
    ...patch,
    log: [...show.log, makeEntry(box.me, kind, more, at)],
  })
}

export interface NewShowInput {
  title: string
  on: string[]
  places: ShowPlace[]
  start: number
  minutes: number
  hostZone: string
  houseZone: string
  crew?: ShowCrew[]
  goalLabel?: string
  goalTarget?: number
  goalCurrency?: string
  cues?: ShowCue[]
  checks?: ShowCheck[]
}

export function addShow(box: Box, input: NewShowInput): Show {
  const now = Date.now()
  const goal = input.goalTarget && input.goalTarget > 0
    ? { label: input.goalLabel?.trim() || 'Goal', target: Math.round(input.goalTarget), unit: input.goalCurrency ? 'cents' : 'count', ...(input.goalCurrency ? { currency: input.goalCurrency } : {}) }
    : undefined
  const show: Show = {
    id: newId(),
    title: input.title.trim(),
    on: input.on,
    places: input.places.map((one) => ({ ...one, state: one.state ?? 'unknown' })),
    start: input.start,
    minutes: Math.max(1, Math.round(input.minutes)),
    hostZone: input.hostZone || box.one('house', 'house')?.zone || 'UTC',
    houseZone: input.houseZone || box.one('house', 'house')?.zone || 'UTC',
    crew: input.crew ?? [],
    ...(goal ? { goal } : {}),
    cues: input.cues ?? [],
    checks: input.checks ?? [],
    state: 'planned',
    log: [makeEntry(box.me, 'state', { text: 'planned', level: 'info' }, now)],
    figures: [],
    by: box.me,
    at: now,
  }
  return box.put('show', show)
}

export function setShowState(box: Box, showId: string, state: ShowState, note?: string): boolean {
  const show = box.one('show', showId)
  if (!show || show.state === state) return false
  const now = Date.now()
  const patch: Partial<Show> = { state }
  if (state === 'on') {
    patch.places = show.places.map((one) => (one.state === 'unknown' || one.state === 'ready' ? { ...one, state: 'on', at: now } : one))
    const hasActive = show.cues.some((one) => one.startedAt !== undefined && one.doneAt === undefined)
    const firstPending = show.cues.findIndex((one) => one.doneAt === undefined)
    if (!hasActive && firstPending >= 0) {
      patch.cues = show.cues.map((one, i) => (i === firstPending ? { ...one, startedAt: now } : one))
    }
  }
  if (state === 'over' && show.cues.some((one) => one.startedAt !== undefined && one.doneAt === undefined)) {
    patch.cues = show.cues.map((one) => (one.startedAt !== undefined && one.doneAt === undefined ? { ...one, doneAt: now } : one))
  }
  patchWithEntry(box, show, patch, 'state', { text: note || state, level: state === 'off' ? 'warn' : 'info' }, now)
  return true
}

export function goOnAir(box: Box, showId: string): boolean {
  return setShowState(box, showId, 'on', 'on')
}

export function beginEnding(box: Box, showId: string): boolean {
  return setShowState(box, showId, 'ending', 'ending')
}

export function setPlaceState(box: Box, showId: string, placeId: string, state: ShowPlaceState): boolean {
  const show = box.one('show', showId)
  if (!show) return false
  const now = Date.now()
  const places = show.places.map((one) => (one.id === placeId ? { ...one, state, at: now } : one))
  const name = show.places.find((one) => one.id === placeId)?.name ?? placeId
  patchWithEntry(box, show, { places }, 'place', { place: placeId, text: `${name}: ${state}`, level: state === 'down' ? 'crit' : state === 'quiet' ? 'warn' : 'info' }, now)
  return true
}

export function confirmAllPlacesClosed(box: Box, showId: string): boolean {
  const show = box.one('show', showId)
  if (!show) return false
  const now = Date.now()
  const places = show.places.map((one) => ({ ...one, state: 'closed' as const, at: now }))
  const cues = show.cues.map((one) => (one.startedAt !== undefined && one.doneAt === undefined ? { ...one, doneAt: now } : one))
  box.together(() => {
    box.patch('show', show.id, {
      state: 'over',
      places,
      cues,
      log: [
        ...show.log,
        makeEntry(box.me, 'closed', { text: 'all-closed', level: 'info' }, now),
        makeEntry(box.me, 'state', { text: 'over', level: 'info' }, now),
      ],
    })
  })
  return true
}

export function finishShow(box: Box, showId: string): boolean {
  const show = box.one('show', showId)
  if (!show) return false
  if (!allPlacesClosed(show)) return false
  return setShowState(box, showId, 'over', 'over')
}

export function advanceCue(box: Box, showId: string): boolean {
  const show = box.one('show', showId)
  if (!show || !show.cues.length) return false
  const now = Date.now()
  const activeIdx = show.cues.findIndex((one) => one.startedAt !== undefined && one.doneAt === undefined)
  const nextIdx = activeIdx >= 0
    ? show.cues.findIndex((one, i) => i > activeIdx && one.doneAt === undefined)
    : show.cues.findIndex((one) => one.doneAt === undefined)
  if (activeIdx < 0 && nextIdx < 0) return false
  const cues = show.cues.map((one, i) => {
    if (i === activeIdx) return { ...one, doneAt: now }
    if (i === nextIdx) return { ...one, startedAt: now }
    return one
  })
  const patch: Partial<Show> = { cues }
  if (show.state === 'planned' || show.state === 'ready') patch.state = 'on'
  const label = nextIdx >= 0 ? show.cues[nextIdx]!.title : (show.cues[activeIdx]?.title ?? 'done')
  patchWithEntry(box, show, patch, 'cue', { cue: nextIdx >= 0 ? show.cues[nextIdx]!.id : show.cues[activeIdx]?.id, text: label, level: 'info' }, now)
  return true
}

export function reorderShowCues(box: Box, showId: string, fromIndex: number, toIndex: number): void {
  const show = box.one('show', showId)
  if (!show) return
  const next = reorderCues(show.cues, fromIndex, toIndex)
  if (next === show.cues) return
  box.patch('show', show.id, { cues: next })
}

export function addCue(box: Box, showId: string, cue: Omit<ShowCue, 'id'>): ShowCue | undefined {
  const show = box.one('show', showId)
  if (!show) return undefined
  const made: ShowCue = { id: newId(), title: cue.title.trim(), seconds: Math.max(10, Math.round(cue.seconds)), ...(cue.words ? { words: cue.words } : {}), ...(cue.who ? { who: cue.who } : {}) }
  box.patch('show', show.id, { cues: [...show.cues, made] })
  return made
}

export function updateCue(box: Box, showId: string, cueId: string, part: Partial<Omit<ShowCue, 'id'>>): void {
  const show = box.one('show', showId)
  if (!show) return
  const cues = show.cues.map((one) => (one.id === cueId ? { ...one, ...part, ...(part.seconds !== undefined ? { seconds: Math.max(10, Math.round(part.seconds)) } : {}) } : one))
  box.patch('show', show.id, { cues })
}

export function dropCue(box: Box, showId: string, cueId: string): void {
  const show = box.one('show', showId)
  if (!show) return
  box.patch('show', show.id, { cues: show.cues.filter((one) => one.id !== cueId) })
}

export function toggleCheck(box: Box, showId: string, checkId: string): void {
  const show = box.one('show', showId)
  if (!show) return
  const now = Date.now()
  const target = show.checks.find((one) => one.id === checkId)
  if (!target) return
  const nextDone = target.done ? undefined : { by: box.me, at: now }
  const checks = show.checks.map((one) => (one.id === checkId ? { ...one, done: nextDone } : one))
  patchWithEntry(box, show, { checks }, 'check', { text: `${target.label}: ${nextDone ? 'done' : 'open'}`, level: 'info' }, now)
}

export function addCheck(box: Box, showId: string, label: string, who?: string, warnOnly?: boolean): void {
  const show = box.one('show', showId)
  if (!show || !label.trim()) return
  const made: ShowCheck = { id: newId(), label: label.trim(), ...(who ? { who } : {}), ...(warnOnly ? { warnOnly: true } : {}) }
  box.patch('show', show.id, { checks: [...show.checks, made] })
}

export function sendCrewNote(box: Box, showId: string, text: string): boolean {
  const show = box.one('show', showId)
  const clean = text.trim()
  if (!show || !clean) return false
  patchWithEntry(box, show, {}, 'note', { text: clean, level: 'info' })
  return true
}

export function startBreak(box: Box, showId: string): boolean {
  const show = box.one('show', showId)
  const now = Date.now()
  if (!show || activeBreak(show, now)) return false
  patchWithEntry(box, show, {}, 'break', { text: 'break', level: 'info' }, now)
  return true
}

export function endBreak(box: Box, showId: string): boolean {
  const show = box.one('show', showId)
  const now = Date.now()
  if (!show || !activeBreak(show, now)) return false
  patchWithEntry(box, show, {}, 'break-end', { text: 'resume', level: 'info' }, now)
  return true
}

/** Deduplicated SOS: pressing repeatedly never writes a second open help request. */
export function callForHelp(box: Box, showId: string, text = 'help'): boolean {
  const show = box.one('show', showId)
  if (!show) return false
  if (activeHelp(show)) return false
  patchWithEntry(box, show, {}, 'help', { text, level: 'crit', dedupe: 'active-help' })
  return true
}

export function clearHelp(box: Box, showId: string): boolean {
  const show = box.one('show', showId)
  if (!show || !activeHelp(show)) return false
  patchWithEntry(box, show, {}, 'help-clear', { text: 'cleared', level: 'info' })
  return true
}

export function logFigure(box: Box, showId: string, input: { place?: string; viewers?: number | null; goal?: number | null; amount?: number | null; returning?: number | null; note?: string }): boolean {
  const show = box.one('show', showId)
  if (!show) return false
  const now = Date.now()
  const clean = (v?: number | null) => (v === undefined ? undefined : v === null ? null : Math.max(0, Math.round(v)))
  const figure: ShowFigure = {
    at: now,
    ...(input.place ? { place: input.place } : {}),
    ...(input.viewers !== undefined ? { viewers: clean(input.viewers) } : {}),
    ...(input.goal !== undefined ? { goal: clean(input.goal) } : {}),
    ...(input.amount !== undefined ? { amount: clean(input.amount) } : {}),
    ...(input.returning !== undefined ? { returning: clean(input.returning) } : {}),
    ...(input.note?.trim() ? { note: input.note.trim() } : {}),
  }
  const places = input.place
    ? show.places.map((one) => (one.id === input.place ? { ...one, state: one.state === 'unknown' || one.state === 'quiet' ? ('on' as const) : one.state, at: now } : one))
    : show.places
  patchWithEntry(box, show, { figures: [...show.figures, figure], places }, 'figure', { place: input.place, text: input.note?.trim() || `${figure.viewers ?? '—'} viewers`, level: 'info' }, now)
  return true
}

export function saveRecap(box: Box, showId: string, learned: [string, string, string], agent = false, by?: string): void {
  const show = box.one('show', showId)
  if (!show) return
  const now = Date.now()
  const recap: ShowRecap = { id: newId(), learned: [learned[0].trim(), learned[1].trim(), learned[2].trim()], by: by ?? box.me, at: now, ...(agent ? { agent: true } : {}) }
  box.patch('show', show.id, {
    recaps: [...(show.recaps ?? []), recap],
    log: [...show.log, makeEntry(recap.by, 'recap', { text: agent ? 'agent-draft' : 'edited', level: 'info' }, now)],
  })
}

export function draftAgentRecap(box: Box, showId: string, lang: Lang): [string, string, string] | null {
  const show = box.one('show', showId)
  if (!show) return null
  const summary = recapOf(show)
  const lines = draftRecapSentences(show, summary, lang)
  const agent = box.all('person').find((one) => one.agent && one.id === 'cue')?.id ?? box.me
  saveRecap(box, showId, lines, true, agent)
  return lines
}

export function addCrew(box: Box, showId: string, person: string, role?: string, cover?: string): void {
  const show = box.one('show', showId)
  if (!show || !person || show.crew.some((one) => one.person === person)) return
  box.patch('show', show.id, { crew: [...show.crew, { person, ...(role ? { role } : {}), ...(cover ? { cover } : {}) }] })
}

export function handOverShift(box: Box, showId: string, toPersonId: string, note?: string): boolean {
  const show = box.one('show', showId)
  if (!show || !toPersonId) return false
  const now = Date.now()
  const openChecks = show.checks.filter((one) => !one.done).length
  const openPlaces = show.places.filter((one) => one.state !== 'closed').length
  const summary = note?.trim() || `${openChecks} open · ${openPlaces} live`
  const hasCrew = show.crew.some((one) => one.person === toPersonId)
  const crew = hasCrew ? show.crew : [...show.crew, { person: toPersonId, role: 'Cover' }]
  patchWithEntry(box, show, { crew }, 'handover', { to: toPersonId, text: summary, level: activeHelp(show) ? 'crit' : 'info' }, now)
  return true
}

export function addTalkItem(box: Box, showId: string, item: Omit<ShowTalkItem, 'id' | 'at'> & { at?: number }): ShowTalkItem | undefined {
  const show = box.one('show', showId)
  if (!show) return undefined
  const now = item.at ?? Date.now()
  const made: ShowTalkItem = { ...item, id: newId(), at: now, who: item.who.trim() || 'Guest' }
  const talk = [...(show.talk ?? []), made]
  patchWithEntry(box, show, { talk }, 'talk', { text: `${made.who}${made.amount ? ` · +${made.amount}` : ''}`, place: made.place, level: 'info' }, now)
  return made
}

export function addClip(box: Box, showId: string, title: string, seconds = 60, cue?: string, at?: number): ShowClip | undefined {
  const show = box.one('show', showId)
  if (!show || !title.trim()) return undefined
  const now = at ?? Date.now()
  const made: ShowClip = { id: newId(), title: title.trim(), at: now, seconds: Math.max(5, Math.round(seconds)), ...(cue ? { cue } : {}), by: box.me }
  patchWithEntry(box, show, { clips: [...(show.clips ?? []), made] }, 'clip', { text: made.title, cue, level: 'info' }, now)
  return made
}

export function attachFilm(box: Box, showId: string, fileId: string | undefined): void {
  const show = box.one('show', showId)
  if (!show) return
  box.patch('show', show.id, { film: fileId || undefined })
}

export function ensureOverlay(box: Box, showId: string): ShowOverlay | undefined {
  const show = box.one('show', showId)
  if (!show) return undefined
  if (show.overlay && !show.overlay.revoked) return show.overlay
  const next = createOverlayConfig(show, Date.now(), show.overlay)
  patchWithEntry(box, show, { overlay: next }, 'overlay', { text: 'created', level: 'info' })
  return next
}

export function rotateOverlay(box: Box, showId: string): ShowOverlay | undefined {
  const show = box.one('show', showId)
  if (!show) return undefined
  const next = createOverlayConfig(show, Date.now(), show.overlay)
  patchWithEntry(box, show, { overlay: next }, 'overlay', { text: 'rotated', level: 'info' })
  return next
}

export function revokeOverlay(box: Box, showId: string): void {
  const show = box.one('show', showId)
  if (!show || !show.overlay) return
  patchWithEntry(box, show, { overlay: { ...show.overlay, revoked: true } }, 'overlay', { text: 'revoked', level: 'warn' })
}

export function updateOverlay(box: Box, showId: string, part: Partial<Pick<ShowOverlay, 'showGoal' | 'showGiver' | 'showCountdown' | 'backSoon'>>): void {
  const show = box.one('show', showId)
  if (!show) return
  const base = show.overlay ?? createOverlayConfig(show, Date.now())
  box.patch('show', show.id, { overlay: { ...base, ...part } })
}

export function recordPictureHealth(box: Box, showId: string, health: PictureHealth): void {
  const show = box.one('show', showId)
  if (!show) return
  patchWithEntry(box, show, { health }, 'health', { text: health.state, level: health.state === 'healthy' ? 'info' : health.state === 'silent' ? 'warn' : 'crit' }, health.at)
}
