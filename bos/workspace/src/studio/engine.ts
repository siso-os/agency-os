// origin: siso build. Pure rules for Studio: workflow states, whose turn, exact-version approval,
// shot framings, weekly gaps, 2x median breakouts, links, rights expiry, CSV metrics import,
// and sequential deduplicated upload queue. No React, no DOM.
import type { Clip, ClipApproval, ClipLink, ClipPosted, ClipRatio, ClipShot, ClipState, ClipVersion, ShotFrame } from '../base/model.ts'

export const STATES: readonly ClipState[] = ['idea', 'asked', 'filmed', 'cutting', 'check', 'ready', 'out']
export const SHOT_FRAMES: readonly ShotFrame[] = ['stand', 'close', 'hands', 'shoulder', 'wide', 'medium', 'detail', 'top', 'low', 'walk', 'mirror', 'split']

export const STATE_TONE: Record<ClipState, 'neutral' | 'info' | 'warn' | 'action' | 'ok'> = {
  idea: 'neutral',
  asked: 'warn',
  filmed: 'info',
  cutting: 'action',
  check: 'warn',
  ready: 'ok',
  out: 'ok',
}

/** Real aspect-ratio proportions for thumbnails and stages. */
export const RATIO_CSS: Record<ClipRatio, string> = {
  '9:16': '9 / 16',
  '4:5': '4 / 5',
  '1:1': '1 / 1',
  '16:9': '16 / 9',
}

export const nextState = (state: ClipState): ClipState | null => {
  const i = STATES.indexOf(state)
  return i >= 0 && i < STATES.length - 1 ? STATES[i + 1]! : null
}

/** Who needs to act next on this piece. */
export function whoseTurn(clip: Clip): string | undefined {
  if (clip.state === 'idea') return clip.maker ?? clip.by
  if (clip.state === 'asked') return clip.filmer ?? clip.maker ?? clip.by
  if (clip.state === 'filmed') return clip.cutter ?? clip.maker ?? clip.by
  if (clip.state === 'cutting') return clip.cutter ?? clip.maker ?? clip.by
  if (clip.state === 'check') return clip.checker ?? clip.maker ?? clip.by
  if (clip.state === 'ready') return clip.maker ?? clip.by
  return undefined
}

export const isWaitingOn = (clip: Clip, who: string): boolean => clip.state !== 'out' && whoseTurn(clip) === who

export const latestVersion = (clip: Clip): ClipVersion | undefined =>
  clip.versions.length ? [...clip.versions].sort((a, b) => b.n - a.n || b.at - a.at)[0] : undefined

/** Exact-version approval: only counts for the named version. A newer version always asks again. */
export function approvalFor(clip: Clip, versionId: string | undefined): ClipApproval | undefined {
  if (!versionId) return undefined
  return [...clip.approvals].filter((a) => a.version === versionId).sort((a, b) => b.at - a.at)[0]
}

export function isLatestApproved(clip: Clip): boolean {
  const latest = latestVersion(clip)
  if (!latest) return false
  return approvalFor(clip, latest.id)?.decision === 'yes'
}

export function approvalIsStale(clip: Clip): boolean {
  const latest = latestVersion(clip)
  if (!latest || !clip.approvals.length) return false
  return !approvalFor(clip, latest.id) && clip.approvals.some((a) => a.decision === 'yes')
}

export function shotProgress(shots: readonly ClipShot[]): { kept: number; total: number } {
  const total = shots.length
  const kept = shots.filter((s) => s.kept || !!s.file).length
  return { kept, total }
}

/** ISO day helpers without timezone drift. */
export function shiftDayIso(day: string, days: number): string {
  const [y, m, d] = day.split('-').map(Number)
  const dt = new Date(Date.UTC(y!, (m! - 1), d! + days))
  return dt.toISOString().slice(0, 10)
}

export function mondayOfIso(day: string): string {
  const [y, m, d] = day.split('-').map(Number)
  const dt = new Date(Date.UTC(y!, (m! - 1), d!))
  const wd = dt.getUTCDay()
  const back = wd === 0 ? 6 : wd - 1
  dt.setUTCDate(dt.getUTCDate() - back)
  return dt.toISOString().slice(0, 10)
}

export interface WeekSlot { day: string; clips: Clip[]; gap: boolean }
export function weekPlan(clips: readonly Clip[], mondayIso: string): WeekSlot[] {
  const out: WeekSlot[] = []
  for (let i = 0; i < 7; i++) {
    const day = shiftDayIso(mondayIso, i)
    const here = clips.filter((c) => !c.bin && c.due === day)
    out.push({ day, clips: here, gap: here.length === 0 })
  }
  return out
}

export function medianOf(values: readonly number[]): number {
  const clean = values.filter((v) => Number.isFinite(v) && v >= 0).sort((a, b) => a - b)
  if (!clean.length) return 0
  const mid = clean.length >> 1
  return clean.length % 2 ? clean[mid]! : (clean[mid - 1]! + clean[mid]!) / 2
}

export function totalViews(clip: Clip): number {
  return (clip.posted ?? []).reduce((sum, p) => sum + (p.views ?? 0), 0)
}

export function accountKey(clip: Clip): string {
  return clip.for ? `${clip.for.of}:${clip.for.id}` : 'house'
}

/** Pieces that did at least 2x the median views for that account (with at least 2 posted pieces). */
export function breakoutStats(clips: readonly Clip[]): Map<string, { views: number; median: number; multiple: number; isBreakout: boolean }> {
  const byAcc = new Map<string, number[]>()
  for (const c of clips) {
    if (c.bin || !c.posted?.length) continue
    const v = totalViews(c)
    if (v <= 0) continue
    const k = accountKey(c)
    byAcc.set(k, [...(byAcc.get(k) ?? []), v])
  }
  const out = new Map<string, { views: number; median: number; multiple: number; isBreakout: boolean }>()
  for (const c of clips) {
    if (c.bin || !c.posted?.length) continue
    const views = totalViews(c)
    const peers = byAcc.get(accountKey(c)) ?? []
    const median = medianOf(peers)
    const multiple = median > 0 ? Math.round((views / median) * 10) / 10 : 0
    out.set(c.id, { views, median, multiple, isBreakout: peers.length >= 2 && median > 0 && views >= median * 2 })
  }
  return out
}

export function makeAnotherFrom(src: Clip, id: string, by: string, now: number, due?: string): Clip {
  return {
    id,
    title: `${src.title} (take 2)`,
    kind: src.kind,
    ratio: src.ratio,
    state: 'idea',
    ...(src.for ? { for: { ...src.for } } : {}),
    ...(src.maker ? { maker: src.maker } : {}),
    ...(src.filmer ? { filmer: src.filmer } : {}),
    ...(src.cutter ? { cutter: src.cutter } : {}),
    ...(src.checker ? { checker: src.checker } : {}),
    ...(due ? { due } : {}),
    ...(src.brief ? { brief: src.brief } : {}),
    ...(src.light ? { light: src.light } : {}),
    ...(src.script ? { script: src.script } : {}),
    ...(src.example ? { example: { ...src.example } } : {}),
    shots: src.shots.map((s, i) => ({ id: `${id}-s${i + 1}`, order: i + 1, label: s.label, frame: s.frame, ...(s.line ? { line: s.line } : {}), ...(s.notes ? { notes: s.notes } : {}), ...(s.seconds ? { seconds: s.seconds } : {}) })),
    versions: [],
    remarks: [],
    approvals: [],
    ...(src.rights ? { rights: { where: [...src.rights.where], ...(src.rights.note ? { note: src.rights.note } : {}) } } : {}),
    from: src.id,
    by,
    at: now,
    made: now,
  }
}

export function isLinkOpen(link: ClipLink | undefined, todayIso: string): boolean {
  return !!link && !link.off && link.until >= todayIso
}

export function makeLink(key: string, by: string, now: number, todayIso: string, days: number, folder?: string): ClipLink {
  return { key, until: shiftDayIso(todayIso, days), by, at: now, ...(folder ? { folder, count: 0 } : {}) }
}

export function rightsStatus(clip: Clip, todayIso: string): 'none' | 'ok' | 'soon' | 'expired' {
  const until = clip.rights?.until
  if (!until) return clip.rights?.where.length ? 'ok' : 'none'
  if (until < todayIso) return 'expired'
  if (until <= shiftDayIso(todayIso, 14)) return 'soon'
  return 'ok'
}

export function makeKey(): string {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
  const buf = new Uint8Array(24)
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(buf)
  else for (let i = 0; i < buf.length; i++) buf[i] = (i * 37 + 13) % 256
  return Array.from(buf, (b) => chars[b % chars.length]!).join('')
}

/** Parse CSV rows of posted metrics: outlet,url,date,views,likes,shares,saves,clicks */
export function parseMetricsCsv(text: string): ClipPosted[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  const out: ClipPosted[] = []
  for (let i = 0; i < lines.length; i++) {
    const cols = lines[i]!.split(',').map((c) => c.trim())
    if (i === 0 && /views|outlet|date/i.test(lines[i]!)) continue
    const num = (v: string | undefined) => { const n = Number(v); return v && Number.isFinite(n) && n >= 0 ? Math.round(n) : undefined }
    if (!cols.length) continue
    out.push({
      id: `imp-${i + 1}`,
      ...(cols[0] ? { outlet: cols[0] } : {}),
      ...(cols[1] ? { url: cols[1] } : {}),
      ...(cols[2] ? { at: cols[2] } : {}),
      ...(num(cols[3]) !== undefined ? { views: num(cols[3]) } : {}),
      ...(num(cols[4]) !== undefined ? { likes: num(cols[4]) } : {}),
      ...(num(cols[5]) !== undefined ? { shares: num(cols[5]) } : {}),
      ...(num(cols[6]) !== undefined ? { saves: num(cols[6]) } : {}),
      ...(num(cols[7]) !== undefined ? { clicks: num(cols[7]) } : {}),
    })
  }
  return out
}

export { enqueueUpload, nextUpload, retryFailedUploads, retryOneUpload, type QueueItemState, type UploadJob } from '../base/upload.ts'

/** Check if an image buffer has GPS/EXIF APP1 markers (JPEG) for honest privacy feedback. */
export function hasJpegExif(bytes: Uint8Array): boolean {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return false
  let i = 2
  while (i + 4 < bytes.length && bytes[i] === 0xff) {
    const marker = bytes[i + 1]!
    if (marker === 0xda) break
    if (marker === 0xe1) return true
    const len = (bytes[i + 2]! << 8) + bytes[i + 3]!
    if (len < 2) break
    i += 2 + len
  }
  return false
}

/** A kept file by its id, or an address as it is. */
export const refOf = (file: string | undefined): string | undefined => (!file ? undefined : /[:/]/.test(file) ? file : `kept:${file}`)
export const filmRef = (version: ClipVersion | undefined): string | undefined => version?.url ?? refOf(version?.file)
export const isPicture = (clip: Pick<Clip, 'kind'>): boolean => clip.kind === 'photo' || clip.kind === 'poster'
/** The picture a piece is known by: its newest cut, else what was said it should look like, else the first take. */
export function stillOf(clip: Clip): string | undefined {
  const cuts = [...clip.versions].sort((a, z) => z.n - a.n), shown = cuts.find((one) => one.poster || (isPicture(clip) && filmRef(one)))
  return shown?.poster ?? (shown ? filmRef(shown) : undefined) ?? clip.still ?? clip.shots.find((one) => one.still && one.kept)?.still ?? clip.shots.find((one) => one.still)?.still
}
export const isLate = (clip: Clip, today: string): boolean => clip.state !== 'out' && !!clip.due && clip.due < today

/** The one next thing to do with a piece, by where it stands. */
export type NextAct = 'ask' | 'film' | 'cut' | 'yes' | 'out' | 'another'
export function nextAct(clip: Clip): NextAct {
  if (clip.state === 'idea') return 'ask'
  if (clip.state === 'asked') return 'film'
  if (clip.state === 'filmed' || clip.state === 'cutting') return 'cut'
  if (clip.state === 'check') return clip.versions.length ? 'yes' : 'cut'
  return clip.state === 'ready' ? 'out' : 'another'
}

/** What waits for me first, late ones before the rest, then what did best, then what is on its way by its day, then what is out. */
export function wallOrder(clips: readonly Clip[], me: string, today: string, stood: (id: string) => number): Clip[] {
  const rank = (one: Clip) => (isWaitingOn(one, me) ? 0 : stood(one.id) >= 2 ? 1 : one.state !== 'out' ? 2 : 3)
  return [...clips].sort((a, z) => rank(a) - rank(z) || Number(isLate(z, today)) - Number(isLate(a, today)) || stood(z.id) - stood(a.id) || (a.due ?? '9').localeCompare(z.due ?? '9') || a.made - z.made)
}

export interface Laid { id: string; x: number; y: number; w: number; h: number }
/** Pictures in their true shape, close together: each goes where there is room highest up. `wide` ones take two columns where there are enough. */
export function layWall(all: readonly { id: string; ratio: number; wide?: boolean; words: number }[], width: number, gap: number): { laid: Laid[]; high: number } {
  if (width <= 0) return { laid: [], high: 0 }
  const columns = width < 560 ? 2 : Math.max(3, Math.min(7, Math.round(width / 220))), one = (width - gap * (columns - 1)) / columns, ends = Array.from({ length: columns }, () => 0), laid: Laid[] = []
  for (const each of all) {
    const span = each.wide && (columns > 2 || each.ratio > 1) ? 2 : 1
    let at = 0, top = Infinity
    for (let from = 0; from + span <= columns; from++) { const here = Math.max(...ends.slice(from, from + span)); if (here < top - 0.5) { top = here; at = from } }
    const w = one * span + gap * (span - 1), h = w / each.ratio
    laid.push({ id: each.id, x: Math.round(at * (one + gap)), y: Math.round(top), w: Math.round(w), h: Math.round(h) })
    for (let k = at; k < at + span; k++) ends[k] = top + h + each.words
  }
  return { laid, high: Math.round(Math.max(0, ...ends)) }
}
export const shapeOf = (ratio: ClipRatio): number => { const [w, h] = ratio.split(':').map(Number); return w! / h! }
/** The shape nearest to a file's own. */
export const nearestRatio = (wide: number, high: number): ClipRatio => (['9:16', '4:5', '1:1', '16:9'] as const).reduce((best, one) => (Math.abs(Math.log(shapeOf(one) * high / wide)) < Math.abs(Math.log(shapeOf(best) * high / wide)) ? one : best), '9:16' as ClipRatio)
/** A file's name as somebody would write it. */
export const titleFrom = (name: string): string => { const said = name.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_\-.]+/g, ' ').replace(/\s+/g, ' ').trim(); return said ? said[0]!.toUpperCase() + said.slice(1) : name }
