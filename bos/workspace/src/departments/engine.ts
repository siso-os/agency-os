// origin: siso build. Pure engine rules for departments: membership, lens ordering, presets, home cards, room state, figures, and company pulse.
import { fold } from '../base/fold.ts'
import type { Card, Department, DeptCard, Duty, Goal, Lang, Person, Row, Spot, Table, Thanks } from '../base/model.ts'
import { isOwner } from '../base/line.ts'
import { isDone, list as listOf } from '../fields/values.ts'

export const SHARED_MODULES = new Set(['home', 'talk', 'files', 'docs', 'calendar'])
export const DEPT_CARDS: readonly DeptCard[] = ['figure', 'on', 'asks', 'late', 'goals', 'wins']
export const DEPT_ROOM_IDS = [
  'sales', 'shop-floor', 'warehouse', 'workshop', 'bookkeeping',
  'support-desk', 'call-floor', 'streaming-studio', 'outreach',
  'marketing', 'editing-suite', 'training-room', 'people-office', 'owners-room',
] as const
export type DeptRoomId = (typeof DEPT_ROOM_IDS)[number]

/** Drawn marks available in `@siso-blocks/bos/marks` suitable for departments. */
export const DEPT_MARKS = [
  'story', 'calls', 'talk', 'posts', 'people', 'money', 'orders', 'shop', 'stock', 'buying',
  'deliver', 'after', 'inbox', 'marketing', 'adverts', 'numbers', 'rota', 'ways', 'checks', 'flow', 'agents', 'home',
] as const

export const CARD_MODULE: Partial<Record<DeptCard, string>> = {
  figure: 'numbers',
  on: 'rota',
  goals: 'numbers',
  wins: 'wins',
}

const sameName = (a: string, b: string) => fold(a.trim()) === fold(b.trim())

export const sortedDepts = (depts: readonly Department[]): Department[] =>
  [...depts].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name))

/** Moves one element in a list cleanly without mutating the input. */
export function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
  if (from < 0 || from >= items.length || to < 0 || to >= items.length || from === to) return [...items]
  const next = [...items]
  const [moved] = next.splice(from, 1)
  next.splice(to, 0, moved!)
  return next
}

/** Resolves a person's (or agent's) department: explicit `person.dept`, then `dept.people`, then `dept.teams`, then an agent's boss. */
export function deptOfPerson(depts: readonly Department[], person: Person | undefined, allPeople: readonly Person[] = []): Department | undefined {
  if (!person || person.left || !depts.length) return undefined
  const ordered = sortedDepts(depts)
  if (person.dept) {
    const direct = ordered.find((d) => d.id === person.dept)
    if (direct) return direct
  }
  const byPeople = ordered.find((d) => d.people.includes(person.id))
  if (byPeople) return byPeople
  if (person.team.trim()) {
    const byTeam = ordered.find((d) => d.teams.some((team) => sameName(team, person.team)))
    if (byTeam) return byTeam
  }
  if (person.agent && person.boss) {
    const boss = allPeople.find((one) => one.id === person.boss && !one.agent)
    if (boss) return deptOfPerson(ordered, boss, allPeople)
  }
  return undefined
}

/** All departments a person belongs to (used for visibility in the switcher; owners see every department). */
export function deptsForPerson(depts: readonly Department[], person: Person | undefined, allPeople: readonly Person[] = []): Department[] {
  const ordered = sortedDepts(depts)
  if (!person || !ordered.length) return []
  if (isOwner(person)) return ordered
  const direct = deptOfPerson(ordered, person, allPeople)
  const mine = new Set<string>()
  if (direct) mine.add(direct.id)
  for (const d of ordered) {
    if (d.head === person.id || d.people.includes(person.id)) mine.add(d.id)
    if (person.team.trim() && d.teams.some((team) => sameName(team, person.team))) mine.add(d.id)
  }
  return ordered.filter((d) => mine.has(d.id))
}

/** If a non-owner belongs to exactly one department, they land straight in it and see no switcher. */
export function singleDept(depts: readonly Department[], person: Person | undefined, allPeople: readonly Person[] = []): Department | undefined {
  if (!person || isOwner(person)) return undefined
  const mine = deptsForPerson(depts, person, allPeople)
  return mine.length === 1 ? mine[0] : undefined
}

/** Active people and agents in a department, head first, then people before agents, then by name. */
export function membersOfDept(dept: Department, allPeople: readonly Person[], allDepts: readonly Department[] = [dept]): Person[] {
  return allPeople
    .filter((one) => !one.left && deptOfPerson(allDepts, one, allPeople)?.id === dept.id)
    .sort((a, b) =>
      Number(b.id === dept.head) - Number(a.id === dept.head)
      || Number(!!a.agent) - Number(!!b.agent)
      || a.name.localeCompare(b.name),
    )
}

/** Reorders and optionally renames menu items for a department lens: own first, shared next, rest behind More. Never drops allowed pages. */
export function menuForDept<T extends { id: string; label: string; aside?: boolean; part?: string }>(
  items: readonly T[],
  dept: Department | undefined,
  labels: { shared: string; more: string } = { shared: 'Shared', more: 'More' },
): T[] {
  if (!dept) return [...items]
  const byId = new Map(items.map((item) => [item.id, item]))
  const aside = items.filter((item) => item.aside)
  const main = items.filter((item) => !item.aside)
  const used = new Set<string>()
  const own: T[] = []
  for (const entry of dept.menu) {
    const found = byId.get(entry.id)
    if (!found || found.aside || used.has(found.id)) continue
    used.add(found.id)
    own.push({ ...found, label: entry.label?.trim() || found.label, part: dept.name })
  }
  const shared: T[] = []
  for (const item of main) {
    if (used.has(item.id)) continue
    if (SHARED_MODULES.has(item.id)) {
      used.add(item.id)
      shared.push({ ...item, part: labels.shared })
    }
  }
  const rest = main
    .filter((item) => !used.has(item.id))
    .map((item) => ({ ...item, part: labels.more }))
  return [...own, ...shared, ...rest, ...aside]
}

/** Returns only the department home cards whose backing module is on and allowed; leaves no empty holes. */
export function activeHomeCards(dept: Department, allowedModules: ReadonlySet<string>, hasLive = false): DeptCard[] {
  const wanted = dept.home.length ? dept.home : DEPT_CARDS
  return wanted.filter((card) => {
    const mod = CARD_MODULE[card]
    if (!mod) return true
    if (card === 'on') return allowedModules.has('rota') || hasLive
    return allowedModules.has(mod)
  })
}

export interface OnNowEntry {
  person: Person
  kind: 'shift' | 'live' | 'both'
  place?: string
}

/** People currently on shift (rota) or live in the app right now. */
export function onNowInDept(
  members: readonly Person[],
  duties: readonly Duty[],
  spots: readonly Spot[],
  now: number,
): OnNowEntry[] {
  const byId = new Set(members.filter((m) => !m.agent).map((m) => m.id))
  const shiftNow = new Set(duties.filter((d) => d.who && byId.has(d.who) && d.start <= now && d.end > now).map((d) => d.who))
  const liveNow = new Map<string, string>()
  for (const spot of spots) {
    if (byId.has(spot.who)) liveNow.set(spot.who, spot.path)
  }
  return members
    .filter((m) => !m.agent && (shiftNow.has(m.id) || liveNow.has(m.id)))
    .map((person) => {
      const onShift = shiftNow.has(person.id)
      const isLive = liveNow.has(person.id)
      const kind: OnNowEntry['kind'] = onShift && isLive ? 'both' : onShift ? 'shift' : 'live'
      return { person, kind, place: liveNow.get(person.id) }
    })
}

export interface ComingNextEntry {
  duty: Duty
  person: Person
  start: number
  end: number
  place?: string
}

/** Upcoming scheduled shifts in this department over the next 48 hours. */
export function comingNextInDept(
  members: readonly Person[],
  duties: readonly Duty[],
  now: number,
  limit = 4,
): ComingNextEntry[] {
  const byId = new Map(members.filter((m) => !m.agent).map((m) => [m.id, m]))
  const horizon = now + 48 * 3_600_000
  return duties
    .filter((d) => !d.off && d.who && byId.has(d.who) && d.start > now && d.start <= horizon)
    .sort((a, b) => a.start - b.start)
    .slice(0, limit)
    .map((duty) => ({ duty, person: byId.get(duty.who!)!, start: duty.start, end: duty.end, place: duty.place }))
}

/** Falls back to presence count when no live spots or scheduled duties are active yet (e.g. demo/offline). */
export function presentCount(members: readonly Person[], duties: readonly Duty[], spots: readonly Spot[], now: number): { count: number; entries: OnNowEntry[] } {
  const live = onNowInDept(members, duties, spots, now)
  if (live.length) return { count: live.length, entries: live }
  const here = members.filter((m) => !m.agent && (m.presence === 'here' || m.presence === 'busy'))
  return { count: here.length, entries: here.map((person) => ({ person, kind: 'live' })) }
}

/** Overdue tasks assigned to members of this department. */
export function lateInDept(
  tables: readonly Table[],
  rows: readonly Row[],
  members: readonly Person[],
  now: number,
): { table: Table; row: Row; due: string; daysLate: number }[] {
  const memberIds = new Set(members.map((m) => m.id))
  const todayStr = new Date(now).toISOString().slice(0, 10)
  const out: { table: Table; row: Row; due: string; daysLate: number }[] = []
  for (const table of tables) {
    const dueField = table.fields.find((f) => f.type === 'date' && f.due)
      ?? (table.use === 'tasks' ? table.fields.find((f) => f.type === 'date') : undefined)
    const whoField = table.fields.find((f) => f.type === 'person')
    if (!dueField || !whoField) continue
    for (const row of rows) {
      if (row.table !== table.id || row.bin || isDone(table, row)) continue
      const owners = listOf(row.values[whoField.id])
      if (!owners.some((id) => memberIds.has(id))) continue
      const raw = row.values[dueField.id]
      if (typeof raw !== 'string' || !raw) continue
      const day = raw.slice(0, 10)
      if (day >= todayStr) continue
      const daysLate = Math.max(1, Math.round((Date.parse(todayStr) - Date.parse(day)) / 86_400_000))
      out.push({ table, row, due: day, daysLate })
    }
  }
  return out.sort((a, b) => b.daysLate - a.daysLate)
}

/** Asks belonging to this department: scoped by `ask.by` when known, falling back to the department's menu modules. */
export function asksForDept<T extends { of: string; by?: string }>(
  dept: Department,
  asks: readonly T[],
  members?: readonly Person[],
  allDeptsPeople?: ReadonlySet<string>,
): T[] {
  const mods = new Set(dept.menu.map((m) => m.id))
  if (!members) return asks.filter((ask) => mods.has(ask.of))
  const memberIds = new Set(members.map((m) => m.id))
  return asks.filter((ask) => {
    if (ask.by) {
      if (memberIds.has(ask.by)) return true
      if (!allDeptsPeople || allDeptsPeople.has(ask.by)) return false
    }
    return mods.has(ask.of)
  })
}

/** Active goals owned by a member of this department. */
export function goalsForDept(goals: readonly Goal[], members: readonly Person[]): Goal[] {
  const memberIds = new Set(members.map((m) => m.id))
  return goals.filter((g) => !g.won && (memberIds.has(g.who ?? '') || memberIds.has(g.by)))
}

/** Latest wins / thanks given to members of this department. */
export function winsForDept(thanks: readonly Thanks[], members: readonly Person[], limit = 5): Thanks[] {
  const memberIds = new Set(members.map((m) => m.id))
  return [...thanks]
    .filter((one) => one.to.some((id) => memberIds.has(id)))
    .sort((a, b) => b.at - a.at)
    .slice(0, limit)
}

export interface DeptFigure {
  label: string
  value: string
  /** Optional delta vs last week (percentage or formatted text). Never invented. */
  delta?: string
  /** Raw numeric direction for styling only. */
  trend?: 'up' | 'down' | 'flat'
  href: string
}

/** Picks the figure configured for a department (or returns `null` when missing — never fake zero). */
export function pickFigureRef(dept: Department, cards: readonly Card[], goals: readonly Goal[], members: readonly Person[]): { kind: 'goal'; goal: Goal } | { kind: 'card'; card: Card } | null {
  if (dept.figure) {
    if (dept.figure.startsWith('goal:')) {
      const g = goals.find((one) => one.id === dept.figure!.slice(5))
      if (g) return { kind: 'goal', goal: g }
    }
    if (dept.figure.startsWith('card:')) {
      const c = cards.find((one) => one.id === dept.figure!.slice(5))
      if (c) return { kind: 'card', card: c }
    }
  }
  const memberIds = new Set(members.map((m) => m.id))
  const ownGoal = goals.find((g) => !g.won && memberIds.has(g.who ?? ''))
  if (ownGoal) return { kind: 'goal', goal: ownGoal }
  const firstCard = cards.find((c) => !c.goal && memberIds.has(c.by))
  if (firstCard) return { kind: 'card', card: firstCard }
  return null
}

/** Progress delta sentence from a table/goal figure, returning `null` if unavailable. `less`: the smaller the better, as with waiting; `trend` says whether it got better. */
export function formatDelta(current: number | null, previous: number | null, less = false): { text: string; trend: 'up' | 'down' | 'flat' } | undefined {
  if (current === null || previous === null || !Number.isFinite(current) || !Number.isFinite(previous) || previous === 0) return undefined
  const pct = Math.round(((current - previous) / Math.abs(previous)) * 100)
  if (pct === 0) return { text: '0%', trend: 'flat' }
  return { text: `${pct > 0 ? '+' : ''}${pct}%`, trend: pct > 0 !== less ? 'up' : 'down' }
}

/** Counts open tasks owned by members of a department. */
export function openTasksCount(tables: readonly Table[], rows: readonly Row[], members: readonly Person[]): number | null {
  const memberIds = new Set(members.map((m) => m.id))
  let sawTaskTable = false
  let count = 0
  for (const table of tables) {
    const isTaskTable = table.use === 'tasks' || table.fields.some((f) => f.type === 'date' && f.due)
    const whoField = table.fields.find((f) => f.type === 'person')
    if (!isTaskTable || !whoField) continue
    sawTaskTable = true
    for (const row of rows) {
      if (row.table !== table.id || row.bin || isDone(table, row)) continue
      const owners = listOf(row.values[whoField.id])
      if (owners.some((id) => memberIds.has(id))) count += 1
    }
  }
  return sawTaskTable ? count : null
}

export type DeptRoomState = 'busy' | 'quiet' | 'closed' | 'needs'
export interface DeptStats {
  dept: Department
  members: number
  onNow: number
  waiting: number
  late: number
  openTasks: number | null
  hasHead: boolean
  figure: string
  figureDelta?: { text: string; trend: 'up' | 'down' | 'flat' }
  figureLabel?: string
  issue?: string
  state: DeptRoomState
}

/** Maps a department's live counts into its isometric building room state. */
export function roomStateOf(input: { onNow: number; waiting: number; late: number; members: number }): DeptRoomState {
  if (input.late > 0 || input.waiting >= 3) return 'needs'
  if (input.members === 0) return 'closed'
  if (input.onNow > 0 || input.waiting > 0) return 'busy'
  return 'quiet'
}

/** Summarises the whole company for the owner's Monday morning look. */
export function companyPulse(stats: readonly DeptStats[]): {
  totalDepts: number
  totalOnNow: number
  totalWaiting: number
  totalLate: number
  issueCount: number
} {
  return {
    totalDepts: stats.length,
    totalOnNow: stats.reduce((sum, s) => sum + s.onNow, 0),
    totalWaiting: stats.reduce((sum, s) => sum + s.waiting, 0),
    totalLate: stats.reduce((sum, s) => sum + s.late, 0),
    issueCount: stats.filter((s) => s.state === 'needs' || !s.hasHead || s.members === 0).length,
  }
}

/** Safe localStorage key remembering the selected department lens per house and person. */
export const deptPrefKey = (houseName: string, personId: string) => `ws-dept:${fold(houseName || 'ws')}:${personId}`

export type PresetId = 'agency' | 'shop' | 'workshop'
export interface DeptPresetDraft {
  id: string
  name: string
  line: string
  mark: string
  tone: Department['tone']
  room: DeptRoomId
  teams: string[]
  menu: { id: string }[]
  home: DeptCard[]
}

export function presetDrafts(preset: PresetId, lang: Lang): DeptPresetDraft[] {
  const t = (en: string, vi: string) => (lang === 'vi' ? vi : en)
  const baseHome: DeptCard[] = ['figure', 'on', 'asks', 'late', 'goals', 'wins']
  const m = (...ids: string[]) => ids.map((id) => ({ id }))
  if (preset === 'agency') {
    return [
      { id: 'shows', name: t('Shows', 'Buổi diễn'), line: t('Live schedules, studios and show crews', 'Lịch diễn, phòng quay và ê-kíp'), mark: 'story', tone: 'action', room: 'streaming-studio', teams: [t('Shows', 'Buổi diễn')], menu: m('rota', 'checks', 'tables', 'story', 'agents'), home: baseHome },
      { id: 'outreach', name: t('Outreach', 'Tìm người mới'), line: t('New talent leads, calls and brand partners', 'Tìm nghệ sĩ mới, cuộc gọi và đối tác'), mark: 'calls', tone: 'info', room: 'outreach', teams: [t('Outreach', 'Tìm người mới')], menu: m('calls', 'customers', 'inbox', 'tables', 'agents'), home: baseHome },
      { id: 'desk', name: t('Chat desk', 'Bàn trả lời'), line: t('Answers, night shifts and handovers', 'Trả lời khách, ca đêm và bàn giao'), mark: 'talk', tone: 'ok', room: 'support-desk', teams: [t('Chat desk', 'Bàn trả lời')], menu: m('inbox', 'rota', 'daily', 'ways', 'checks'), home: baseHome },
      { id: 'content', name: t('Content', 'Nội dung'), line: t('Clips, captions and publishing week', 'Clip, lời đăng và lịch xuất bản'), mark: 'posts', tone: 'warn', room: 'editing-suite', teams: [t('Content', 'Nội dung')], menu: m('posts', 'marketing', 'boards', 'files', 'adverts'), home: baseHome },
      { id: 'care', name: t('Talent care', 'Chăm sóc nghệ sĩ'), line: t('Check-ins, wellbeing and contracts', 'Theo dõi, sức khoẻ và hợp đồng'), mark: 'people', tone: 'info', room: 'people-office', teams: [t('Talent care', 'Chăm sóc nghệ sĩ')], menu: m('people', 'ways', 'checks', 'wins', 'docs'), home: baseHome },
      { id: 'office', name: t('Money and people', 'Tiền và nhân sự'), line: t('Bills, payroll, hiring and approvals', 'Hoá đơn, lương, tuyển dụng và duyệt'), mark: 'money', tone: 'neutral', room: 'bookkeeping', teams: [t('Office', 'Văn phòng')], menu: m('money', 'pay', 'yes', 'numbers', 'people', 'profit'), home: baseHome },
    ]
  }
  if (preset === 'shop') {
    return [
      { id: 'shop-floor', name: t('Shop floor', 'Bán hàng'), line: t('Counter sales and daily floor roster', 'Bán tại quầy và lịch ca hằng ngày'), mark: 'shop', tone: 'action', room: 'shop-floor', teams: [t('Shop floor', 'Bán hàng')], menu: m('till', 'orders', 'rota', 'daily'), home: baseHome },
      { id: 'warehouse', name: t('Warehouse', 'Kho'), line: t('Stock counts, buying and deliveries', 'Tồn kho, nhập hàng và giao hàng'), mark: 'stock', tone: 'info', room: 'warehouse', teams: [t('Warehouse', 'Kho')], menu: m('stock', 'deliver', 'buying', 'supply', 'goods'), home: baseHome },
      { id: 'desk', name: t('Customer desk', 'Bàn khách hàng'), line: t('Messages, calls and after-sale care', 'Tin nhắn, cuộc gọi và sau bán hàng'), mark: 'inbox', tone: 'ok', room: 'support-desk', teams: [t('Support', 'Hỗ trợ')], menu: m('inbox', 'calls', 'after', 'customers'), home: baseHome },
      { id: 'marketing', name: t('Marketing', 'Tiếp thị'), line: t('Posts, adverts and product words', 'Bài đăng, quảng cáo và mô tả'), mark: 'marketing', tone: 'warn', room: 'marketing', teams: [t('Marketing', 'Tiếp thị')], menu: m('marketing', 'posts', 'adverts', 'words', 'found'), home: baseHome },
      { id: 'office', name: t('Office', 'Văn phòng'), line: t('Money, pay, hiring and approvals', 'Tiền, lương, nhân sự và duyệt'), mark: 'money', tone: 'neutral', room: 'bookkeeping', teams: [t('Office', 'Văn phòng')], menu: m('money', 'pay', 'profit', 'yes', 'people'), home: baseHome },
    ]
  }
  return [
    { id: 'workshop', name: t('Workshop', 'Xưởng'), line: t('Active jobs, quality checks and tools', 'Công việc đang làm, kiểm tra và dụng cụ'), mark: 'flow', tone: 'action', room: 'workshop', teams: [t('Workshop', 'Xưởng')], menu: m('flow', 'checks', 'tables', 'ways'), home: baseHome },
    { id: 'bookings', name: t('Bookings', 'Đặt lịch'), line: t('Customers, calls and daily schedule', 'Khách hàng, cuộc gọi và lịch hẹn'), mark: 'calls', tone: 'info', room: 'sales', teams: [t('Bookings', 'Đặt lịch')], menu: m('inbox', 'calls', 'customers', 'orders', 'outside'), home: baseHome },
    { id: 'stock', name: t('Stock and buying', 'Kho và mua hàng'), line: t('Parts, suppliers and deliveries', 'Linh kiện, nhà cung cấp và giao hàng'), mark: 'buying', tone: 'ok', room: 'warehouse', teams: [t('Stock', 'Kho')], menu: m('stock', 'buying', 'supply', 'goods'), home: baseHome },
    { id: 'office', name: t('Office', 'Văn phòng'), line: t('Invoices, pay, approvals and numbers', 'Hoá đơn, lương, duyệt và số liệu'), mark: 'money', tone: 'neutral', room: 'bookkeeping', teams: [t('Office', 'Văn phòng')], menu: m('money', 'pay', 'yes', 'numbers', 'people'), home: baseHome },
  ]
}

/** Keeps only valid numeric figures when formatting simple table counts. */
export const formatCount = (n: number | null): string => (n === null || !Number.isFinite(n) ? '—' : String(n))
