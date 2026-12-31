// origin: workspace. Per-user timezone quiet-hours evaluation and notification digest grouping for the bell.
import type { House, Notice, Person } from '../base/model.ts'

export interface QuietWindow {
  /** Start of quiet hours in 24h HH:MM (e.g. "22:00"). Same value as `until` disables quiet hours. */
  from: string
  /** End of quiet hours in 24h HH:MM (e.g. "07:00"). */
  until: string
  /** Optional IANA timezone overriding both `person.zone` and `house.zone`. */
  zone?: string
  /** When true, non-urgent alerts during quiet hours are held for digest delivery instead of immediate alerting. */
  digest?: boolean
}

export interface QuietEvaluation {
  quiet: boolean
  zone: string
  window: { from: string; until: string }
  /** Epoch ms when the current quiet window ends, or 0 if not in quiet hours. */
  endsAt: number
  action: 'deliver' | 'silent' | 'digest'
}

export interface DigestEntry {
  id: string
  title: string
  body?: string
  at: number
}

export const DEFAULT_QUIET: Readonly<{ from: string; until: string }> = { from: '22:00', until: '07:00' }
const DAY = 86_400_000, HOUR = 3_600_000, MINUTE = 60_000
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/
const zoneFormats = new Map<string, Intl.DateTimeFormat | null>()

function formatOf(zone: string): Intl.DateTimeFormat | null {
  const cached = zoneFormats.get(zone)
  if (cached !== undefined) return cached
  try {
    const fmt = new Intl.DateTimeFormat('en-US', { year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23', timeZone: zone })
    if (zoneFormats.size >= 128) zoneFormats.clear()
    zoneFormats.set(zone, fmt)
    return fmt
  } catch {
    if (zoneFormats.size >= 128) zoneFormats.clear()
    zoneFormats.set(zone, null)
    return null
  }
}

/** Return `zone` when it is a valid IANA timezone string, otherwise `undefined`. */
export function validZone(zone: unknown): string | undefined {
  if (typeof zone !== 'string') return undefined
  const trimmed = zone.trim()
  return trimmed && formatOf(trimmed) ? trimmed : undefined
}

function wallIn(at: number, zone: string): number {
  const fmt = formatOf(zone) ?? formatOf('UTC')!
  const parts: Record<string, number> = {}
  for (const { type, value } of fmt.formatToParts(at)) parts[type] = Number(value)
  return Date.UTC(parts.year!, parts.month! - 1, parts.day, parts.hour, parts.minute) + (((at % MINUTE) + MINUTE) % MINUTE)
}

function fromWallIn(shown: number, zone: string): number {
  const first = shown - (wallIn(shown, zone) - shown), at = shown - (wallIn(first, zone) - first), before = at - HOUR
  if (new Date(shown).getUTCHours() >= 4) return at
  return wallIn(before, zone) === shown ? before : wallIn(at, zone) < shown ? Math.max(first, at) : at
}

/** Resolve the effective timezone for a user: explicit quiet zone -> person.zone -> house.zone -> UTC. */
export function resolveUserZone(opts: { userZone?: string; person?: Pick<Person, 'zone'>; house?: Pick<House, 'zone'>; houseZone?: string }): string {
  return validZone(opts.userZone) ?? validZone(opts.person?.zone) ?? validZone(opts.houseZone ?? opts.house?.zone) ?? 'UTC'
}

const toMinutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3))

/** Evaluate quiet hours in the user's effective timezone, overriding the house default timezone when set. */
export function evaluateQuietHours(now: number, opts: {
  userQuiet?: Partial<QuietWindow>
  person?: Pick<Person, 'zone'>
  personZone?: string
  house?: Pick<House, 'zone'>
  houseZone?: string
  houseQuiet?: { from: string; until: string }
  urgent?: boolean
  override?: boolean
}): QuietEvaluation {
  const zone = resolveUserZone({ userZone: opts.userQuiet?.zone, person: opts.person ?? (opts.personZone ? { zone: opts.personZone } : undefined), house: opts.house, houseZone: opts.houseZone })
  const from = typeof opts.userQuiet?.from === 'string' && HHMM.test(opts.userQuiet.from) ? opts.userQuiet.from : (typeof opts.houseQuiet?.from === 'string' && HHMM.test(opts.houseQuiet.from) ? opts.houseQuiet.from : DEFAULT_QUIET.from)
  const until = typeof opts.userQuiet?.until === 'string' && HHMM.test(opts.userQuiet.until) ? opts.userQuiet.until : (typeof opts.houseQuiet?.until === 'string' && HHMM.test(opts.houseQuiet.until) ? opts.houseQuiet.until : DEFAULT_QUIET.until)
  const a = toMinutes(from), z = toMinutes(until)
  let quiet = false, endsAt = 0
  if (a !== z) {
    const shown = wallIn(now, zone), at = Math.floor((shown % DAY) / MINUTE)
    quiet = a < z ? (at >= a && at < z) : (at >= a || at < z)
    if (quiet) {
      const dayMidnight = Math.floor(shown / DAY) * DAY
      const endWall = (a < z || at < z ? dayMidnight : dayMidnight + DAY) + z * MINUTE
      endsAt = fromWallIn(endWall, zone)
    }
  }
  const action: QuietEvaluation['action'] = !quiet || opts.urgent || opts.override ? 'deliver' : opts.userQuiet?.digest ? 'digest' : 'silent'
  return { quiet, zone, window: { from, until }, endsAt, action }
}

/** Whether a notice is urgent and must always bypass quiet hours. */
export const isUrgentNotice = (notice: Pick<Notice, 'alarm'>): boolean => notice.alarm === 'now'

/** Partition unread notices into immediate alerts vs non-urgent items held for digest during quiet hours. */
export function partitionForBell(
  notices: readonly Notice[],
  now: number,
  opts: { userQuiet?: Partial<QuietWindow>; person?: Pick<Person, 'zone'>; house?: Pick<House, 'zone'>; override?: boolean },
): { immediate: Notice[]; held: Notice[]; evaluation: QuietEvaluation } {
  const evaluation = evaluateQuietHours(now, opts)
  if (evaluation.action !== 'digest') return { immediate: [...notices], held: [], evaluation }
  const immediate: Notice[] = [], held: Notice[] = []
  for (const one of notices) {
    if (one.read || isUrgentNotice(one)) immediate.push(one)
    else held.push(one)
  }
  return { immediate, held, evaluation }
}

/** Summarize held quiet-hours notifications into a single digest headline and preview line. */
export function summarizeDigest(items: readonly DigestEntry[], lang: 'en' | 'vi' = 'en'): { title: string; body: string; count: number } {
  const count = items.length
  if (count === 0) return { title: '', body: '', count: 0 }
  if (count === 1) return { title: items[0]!.title, body: items[0]!.body ?? '', count: 1 }
  const title = lang === 'vi' ? `${count} thông báo trong giờ yên tĩnh` : `${count} quiet-hours notifications`
  const head = items.slice(0, 5).map((item) => item.title).join(', ')
  const body = count > 5 ? `${head} (+${count - 5})` : head
  return { title, body, count }
}
