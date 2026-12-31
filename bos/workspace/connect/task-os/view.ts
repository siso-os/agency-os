// origin: siso build. Pure task sorting, late detection, state grouping, and plain labels for the Task board page.
import type { Choice, Lang, Person, Tone } from '../../src/base/model.ts'
import type { TaskOsItem, TaskOsStatus } from './client.ts'

export type TaskOsPhase = 'loading' | 'unconfigured' | 'connected' | 'unreachable'

export function taskOsPhase(said?: TaskOsStatus, hasWrong = false): TaskOsPhase {
  if (!said) return hasWrong ? 'unreachable' : 'loading'
  if (!said.configured) return 'unconfigured'
  return said.reachable ? 'connected' : 'unreachable'
}

const STATE_ORDER = ['you', 'lost', 'blocked', 'review', 'moving', 'ready', 'triage'] as const

const STATE_META: Record<string, { en: string; vi: string; tone: Tone }> = {
  you: { en: 'Waiting on you', vi: 'Chờ bạn', tone: 'warn' },
  lost: { en: 'Slipped behind', vi: 'Bị trễ nhịp', tone: 'crit' },
  blocked: { en: 'Stuck', vi: 'Đang vướng', tone: 'crit' },
  review: { en: 'Ready to check', vi: 'Cần xem lại', tone: 'action' },
  moving: { en: 'Underway', vi: 'Đang làm', tone: 'info' },
  ready: { en: 'Ready next', vi: 'Sẵn sàng', tone: 'ok' },
  triage: { en: 'To sort', vi: 'Cần phân loại', tone: 'neutral' },
  open: { en: 'Open', vi: 'Đang mở', tone: 'neutral' },
}

export function taskStateChoice(state: string, lang: Lang): Choice {
  const key = state.trim().toLowerCase()
  const hit = STATE_META[key]
  if (hit) return { id: key, label: lang === 'vi' ? hit.vi : hit.en, tone: hit.tone }
  const plain = key ? key[0]!.toUpperCase() + key.slice(1).replace(/[_-]+/g, ' ') : lang === 'vi' ? 'Đang mở' : 'Open'
  return { id: key || 'open', label: plain, tone: 'neutral' }
}

const PRIORITY_RANK: Record<string, number> = { P0: 0, P1: 1, P2: 2, P3: 3 }

export function priorityChoice(priority: string | undefined, lang: Lang): Choice | undefined {
  const key = priority?.trim().toUpperCase()
  if (key === 'P0') return { id: 'p0', label: lang === 'vi' ? 'Khẩn' : 'Urgent', tone: 'crit' }
  if (key === 'P1') return { id: 'p1', label: lang === 'vi' ? 'Cao' : 'High', tone: 'warn' }
  if (key === 'P2') return { id: 'p2', label: lang === 'vi' ? 'Thường' : 'Normal', tone: 'neutral' }
  if (key === 'P3') return { id: 'p3', label: lang === 'vi' ? 'Thấp' : 'Low', tone: 'neutral' }
  return undefined
}

const DAY = 86_400_000

/** Parse a YYYY-MM-DD or ISO due string into a local-midnight day offset from `now`. */
export function dueOffsetDays(due: string | undefined, now = Date.now()): number | null {
  if (!due) return null
  const datePart = due.slice(0, 10)
  const parsed = Date.parse(`${datePart}T12:00:00`)
  if (Number.isNaN(parsed)) return null
  const today = new Date(now)
  today.setHours(12, 0, 0, 0)
  return Math.round((parsed - today.getTime()) / DAY)
}

export function isTaskLate(item: Pick<TaskOsItem, 'due' | 'state'>, now = Date.now()): boolean {
  if (item.state.trim().toLowerCase() === 'lost') return true
  const off = dueOffsetDays(item.due, now)
  return off !== null && off < 0
}

export function isMineTask(item: Pick<TaskOsItem, 'who' | 'state'>, me?: Pick<Person, 'id' | 'name'>): boolean {
  if (item.state.trim().toLowerCase() === 'you') return true
  if (!me || !item.who) return false
  const who = item.who.trim().toLowerCase()
  const full = me.name.trim().toLowerCase()
  const first = full.split(/\s+/)[0] ?? ''
  return who === me.id.toLowerCase() || who === full || (first.length >= 2 && who === first)
}

function compareTasks(a: TaskOsItem, b: TaskOsItem, now: number): number {
  const lateDiff = Number(isTaskLate(b, now)) - Number(isTaskLate(a, now))
  if (lateDiff) return lateDiff
  const aDue = dueOffsetDays(a.due, now)
  const bDue = dueOffsetDays(b.due, now)
  if (aDue !== null && bDue !== null && aDue !== bDue) return aDue - bDue
  if (aDue !== null && bDue === null) return -1
  if (aDue === null && bDue !== null) return 1
  const aPri = PRIORITY_RANK[(a.priority ?? '').toUpperCase()] ?? 9
  const bPri = PRIORITY_RANK[(b.priority ?? '').toUpperCase()] ?? 9
  if (aPri !== bPri) return aPri - bPri
  return (b.score ?? 0) - (a.score ?? 0)
}

export interface TaskGroup {
  state: string
  items: TaskOsItem[]
}

export interface OrganizedTasks {
  late: TaskOsItem[]
  groups: TaskGroup[]
  mineCount: number
  allCount: number
}

/** Order tasks with late work first, then grouped by state in priority order. */
export function organizeTasks(
  items: readonly TaskOsItem[] = [],
  me: Pick<Person, 'id' | 'name'> | undefined,
  scope: 'mine' | 'all',
  now = Date.now(),
): OrganizedTasks {
  const mine = items.filter((one) => isMineTask(one, me))
  const active = scope === 'mine' && mine.length > 0 ? mine : [...items]
  const late = active.filter((one) => isTaskLate(one, now)).sort((a, b) => compareTasks(a, b, now))
  const rest = active.filter((one) => !isTaskLate(one, now))
  const buckets = new Map<string, TaskOsItem[]>()
  for (const one of rest) {
    const key = one.state.trim().toLowerCase() || 'open'
    const list = buckets.get(key)
    if (list) list.push(one)
    else buckets.set(key, [one])
  }
  const orderedKeys = [
    ...STATE_ORDER.filter((key) => buckets.has(key)),
    ...[...buckets.keys()].filter((key) => !(STATE_ORDER as readonly string[]).includes(key)).sort(),
  ]
  const groups: TaskGroup[] = orderedKeys.map((state) => ({
    state,
    items: buckets.get(state)!.sort((a, b) => compareTasks(a, b, now)),
  }))
  return { late, groups, mineCount: mine.length, allCount: items.length }
}
