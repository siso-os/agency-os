// The game under the work: points, levels, a weekly rhythm, quests, badges, a board, a ladder for time with the business and
// a race to a goal, all worked out from one list of finished work. Pure functions and plain data: the same answers on a
// server, in a browser and in a test, and nothing stored that could drift.
//
// What it holds to (docs/GAME.md has the evidence):
// - Nothing is dropped in silence. Every event becomes a line, and a line that gave nothing says why.
// - Points are never money, and work that is easy to repeat is capped by the day.
// - The rhythm is by the week. Days off do not count against anyone, and a quiet week spends a pass before it ends a run.
// - A badge once earned stays earned: hand back what was kept (`kept`) and it is never taken away.
// - Nobody is ranked last for having no points: no points, no rank.
import { addDays, addMonths, dayGap, dayIn, weekday, weekStart } from './days.ts'
export { addDays, addMonths, dayGap, dayIn, weekday, weekStart } from './days.ts'
export { ladderOf, type Ladder, type LadderState } from './ladder.ts'

/** One piece of finished work. The same `id` twice counts once. */
export interface WorkEvent {
  id: string
  who: string
  /** ISO 8601. */
  at: string
  /** Which rule it falls under. */
  rule: string
  /** How many, when one event stands for several (default 1). */
  units?: number
  /** The id of an earlier event this one takes back. */
  undoes?: string
  note?: string
}
export interface PointRule {
  id: string
  name: string
  points: number
  /** The most one person can get from this rule in a day. */
  dayCap?: number
}
export interface QuestRule {
  id: string
  name: string
  /** Any of these rules moves it on. */
  rules: string[]
  need: number
  per: 'day' | 'week' | 'month'
  points: number
  mark?: string
}
export interface BadgeRule {
  id: string
  name: string
  /** What it is for, in one line. */
  why: string
  /** What it counts: events of some rules, points, kept weeks, or thanks and the like under a rule. */
  counts: { rules: string[] } | 'points' | 'weeks' | 'level'
  need: number
  shape?: string
  mark?: string
  tone?: string
  tier?: 1 | 2 | 3 | 4 | 5
}
export interface LadderStep {
  id: string
  name: string
  /** Time with the business when it is reached. */
  after: { days?: number; months?: number }
  /** What the person gets, in the owner's words. */
  gives: string
  shape?: string
  mark?: string
  tone?: string
  tier?: 1 | 2 | 3 | 4 | 5
}
export interface GamePlan {
  /** The business's own time zone: a day is a day there. */
  zone: string
  /** 1 Monday to 7 Sunday. */
  workDays: number[]
  rules: PointRule[]
  /** Points from level 1 to 2, and how much further each next one is. */
  level: { first: number; grow: number }
  /** How many days a week with something finished keep the rhythm. */
  rhythm: number
  quests: QuestRule[]
  badges: BadgeRule[]
  ladder: LadderStep[]
}

export type LineWhy = 'cap' | 'same' | 'undone' | 'undo' | 'unknown'
/** One line of the book: what was asked for, what was given, and why not all of it. */
export interface GameLine {
  id: string
  who: string
  at: string
  day: string
  rule: string
  asked: number
  given: number
  units: number
  why?: LineWhy
  /** The quest whose end gave these points. */
  quest?: string
  note?: string
}

// Rounds -------------------------------------------------------------------------------------------------------
const periodOf = (per: QuestRule['per'], day: string) => (per === 'day' ? day : per === 'week' ? weekStart(day) : `${day.slice(0, 7)}-01`)
const periodEnd = (per: QuestRule['per'], start: string) => (per === 'day' ? start : per === 'week' ? addDays(start, 6) : addDays(addMonths(start, 1), -1))

// The book -----------------------------------------------------------------------------------------------------
const counted = (line: GameLine) => !line.quest && (line.why === undefined || line.why === 'cap')

/** Every event as a line, oldest first, then a line for each quest somebody finished. Order in, order out: shuffled or
 *  repeated events give the same book. */
export function ledger(events: readonly WorkEvent[], plan: GamePlan): GameLine[] {
  const rules = new Map(plan.rules.map((r) => [r.id, r])), first = new Map<string, WorkEvent>(), undone = new Set<string>()
  const sorted = [...events].sort((a, b) => Date.parse(a.at) - Date.parse(b.at) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  for (const e of sorted) if (e.undoes) undone.add(e.undoes)
  const used = new Map<string, number>(), have = new Map<string, number>(), lines: GameLine[] = []
  for (const e of sorted) {
    const day = dayIn(plan.zone, e.at), rule = rules.get(e.rule), units = Math.max(0, e.units ?? 1), asked = rule ? rule.points * units : 0
    const line: GameLine = { id: e.id, who: e.who, at: e.at, day, rule: e.rule, asked, given: 0, units, ...(e.note ? { note: e.note } : {}) }
    lines.push(line)
    if (e.undoes) { line.why = 'undo'; line.asked = 0; continue }
    if (first.has(e.id)) { line.why = 'same'; continue }
    first.set(e.id, e)
    if (undone.has(e.id)) { line.why = 'undone'; continue }
    if (!rule) { line.why = 'unknown'; continue }
    const key = `${e.who}|${e.rule}|${day}`, before = used.get(key) ?? 0
    line.given = rule.dayCap === undefined ? asked : Math.max(0, Math.min(asked, rule.dayCap - before))
    if (line.given < asked) line.why = 'cap'
    used.set(key, before + line.given)
    for (const quest of plan.quests) {
      if (!quest.rules.includes(e.rule)) continue
      const start = periodOf(quest.per, day), q = `${quest.id}|${start}|${e.who}`, was = have.get(q) ?? 0
      have.set(q, was + units)
      if (was < quest.need && was + units >= quest.need) lines.push({ id: `quest:${q}`, who: e.who, at: e.at, day, rule: quest.rules[0]!, asked: quest.points, given: quest.points, units: 0, quest: quest.id })
    }
  }
  return lines
}
export const linesOf = (lines: readonly GameLine[], who: string) => lines.filter((l) => l.who === who)
export const pointsOf = (lines: readonly GameLine[]) => lines.reduce((n, l) => n + l.given, 0)

// Levels -------------------------------------------------------------------------------------------------------
/** The points level `n` starts at. */
export function levelStart(level: number, plan: Pick<GamePlan, 'level'>): number {
  let at = 0
  for (let i = 1; i < level; i++) at += Math.round((plan.level.first * plan.level.grow ** (i - 1)) / 5) * 5
  return at
}
export interface LevelState { level: number; points: number; from: number; to: number; into: number; left: number; share: number }
export function levelAt(points: number, plan: Pick<GamePlan, 'level'>): LevelState {
  const have = Math.max(0, points)
  let level = 1
  while (level < 500 && levelStart(level + 1, plan) <= have) level++
  const from = levelStart(level, plan), to = levelStart(level + 1, plan)
  return { level, points: have, from, to, into: have - from, left: to - have, share: to > from ? (have - from) / (to - from) : 0 }
}

// The rhythm ---------------------------------------------------------------------------------------------------
/** done: something was finished. open: today, or a day still ahead. quiet: a working day without. off: not a working day. */
export type DayState = 'done' | 'open' | 'quiet' | 'off'
export interface RhythmWeek {
  start: string
  days: { day: string; state: DayState; points: number; today?: true }[]
  done: number
  goal: number
  /** kept: the goal was met. passed: a pass kept the run going. off: a week away. open: still running. quiet: the run ended. */
  state: 'kept' | 'passed' | 'off' | 'open' | 'quiet'
}
export interface Rhythm { weeks: RhythmWeek[]; /** Weeks kept in a row, this one too once it is. */ run: number; best: number; passes: number; now: RhythmWeek }
/** `count` weeks up to today's, oldest first. `away`: this person's days off. A pass is earned by every four kept weeks, two at most. */
export function rhythm(lines: readonly GameLine[], who: string, plan: GamePlan, today: string, { count = 8, away = [] }: { count?: number; away?: readonly string[] } = {}): Rhythm {
  const points = new Map<string, number>(), off = new Set(away)
  let oldest = today
  for (const l of lines) if (l.who === who && counted(l)) { points.set(l.day, (points.get(l.day) ?? 0) + l.given); if (l.day < oldest) oldest = l.day }
  const last = weekStart(today), all: RhythmWeek[] = []
  let run = 0, best = 0, passes = 0, towards = 0
  const start = weekStart(oldest) < addDays(last, -7 * (count - 1)) ? weekStart(oldest) : addDays(last, -7 * (count - 1))
  let begun = false
  for (let at = start; at <= last; at = addDays(at, 7)) {
    const days = Array.from({ length: 7 }, (_, i): RhythmWeek['days'][number] => {
      const day = addDays(at, i), has = points.has(day), working = plan.workDays.includes(i + 1) && !off.has(day)
      return { day, points: points.get(day) ?? 0, state: has ? 'done' : day >= today && working ? 'open' : working ? 'quiet' : 'off', ...(day === today ? { today: true as const } : {}) }
    })
    const done = days.filter((d) => d.state === 'done').length, working = plan.workDays.filter((d) => !off.has(addDays(at, d - 1))).length
    const goal = Math.min(plan.rhythm, working), now = at === last
    if (done) begun = true
    let state: RhythmWeek['state'] = goal === 0 && !done ? 'off' : done >= goal && done > 0 ? 'kept' : now ? 'open' : !begun ? 'off' : 'quiet'
    if (state === 'quiet' && run > 0 && passes > 0) { passes--; state = 'passed' }
    if (state === 'kept') { run++; if (++towards === 4) { towards = 0; passes = Math.min(2, passes + 1) } }
    else if (state === 'quiet') { run = 0; towards = 0 }
    best = Math.max(best, run)
    all.push({ start: at, days, done, goal, state })
  }
  return { weeks: all.slice(-count), run, best, passes, now: all[all.length - 1]! }
}

// Quests -------------------------------------------------------------------------------------------------------
export interface QuestState extends QuestRule { have: number; done: boolean; ends: string; daysLeft: number }
/** This period's quests, the nearest to done first, finished ones last. */
export function questsOf(lines: readonly GameLine[], plan: GamePlan, who: string, today: string): QuestState[] {
  return plan.quests.map((quest) => {
    const start = periodOf(quest.per, today), ends = periodEnd(quest.per, start)
    const have = lines.reduce((n, l) => (l.who === who && counted(l) && l.day >= start && l.day <= ends && quest.rules.includes(l.rule) ? n + l.units : n), 0)
    return { ...quest, have: Math.min(have, quest.need), done: have >= quest.need, ends, daysLeft: dayGap(today, ends) }
  }).sort((a, b) => Number(a.done) - Number(b.done) || b.have / b.need - a.have / a.need)
}

// Badges -------------------------------------------------------------------------------------------------------
export interface BadgeState extends BadgeRule { have: number; /** The day it was earned. */ at: string | null }
/** `kept`: badge id to the day it was earned, as last stored. A badge in it is earned whatever the lines say now. */
export function badgesOf(lines: readonly GameLine[], plan: GamePlan, who: string, today: string, kept: Record<string, string> = {}): BadgeState[] {
  const mine = linesOf(lines, who).filter((l) => l.day <= today), weeks = rhythm(lines, who, plan, today, { count: 520 })
  return plan.badges.map((badge) => {
    let have = 0, at: string | null = null
    if (badge.counts === 'weeks') {
      have = weeks.best
      if (have >= badge.need) { let run = 0; for (const w of weeks.weeks) { run = w.state === 'kept' ? run + 1 : w.state === 'quiet' ? 0 : run; if (run >= badge.need) { at = w.days.filter((d) => d.state === 'done').at(-1)?.day ?? w.start; break } } }
    } else {
      const rules = typeof badge.counts === 'object' ? badge.counts.rules : null
      let points = 0
      for (const l of mine) {
        points += l.given
        have = badge.counts === 'points' ? points : badge.counts === 'level' ? levelAt(points, plan).level : have + (counted(l) && rules!.includes(l.rule) ? l.units : 0)
        if (have >= badge.need && !at) at = l.day
      }
    }
    return { ...badge, have: Math.min(have, badge.need), at: kept[badge.id] ?? at }
  })
}
/** The badge closest to being earned. */
export const nextBadge = (badges: readonly BadgeState[]) => badges.filter((b) => !b.at).sort((a, b) => b.have / b.need - a.have / a.need)[0]

// The board ----------------------------------------------------------------------------------------------------
export interface BoardRow {
  who: string
  points: number
  /** Null with no points: nobody is ranked for not being in it yet. Two with the same points share a rank. */
  rank: number | null
  /** Places gained since the window before (positive is up); null when one of the two has no rank. */
  move: number | null
  /** 0 to 1 of the top row's points. */
  share: number
  /** Points to the row above; null at the top. */
  gap: number | null
}
const ranked = (totals: Map<string, number>) => {
  const values = [...totals.values()].filter((v) => v > 0).sort((a, b) => b - a)
  return (v: number) => (v > 0 ? values.indexOf(v) + 1 : null)
}
/** `from` to `to` are days, both counted; the window before is as long and ends the day before. */
export function board(lines: readonly GameLine[], people: readonly string[], from: string, to: string): BoardRow[] {
  const long = dayGap(from, to) + 1, was = addDays(from, -long)
  const now = new Map(people.map((p) => [p, 0])), before = new Map(now)
  for (const l of lines) {
    if (!now.has(l.who)) continue
    if (l.day >= from && l.day <= to) now.set(l.who, now.get(l.who)! + l.given)
    else if (l.day >= was && l.day < from) before.set(l.who, before.get(l.who)! + l.given)
  }
  const rank = ranked(now), old = ranked(before), top = Math.max(0, ...now.values())
  const rows = people.map((who, i) => ({ who, i, points: now.get(who)!, rank: rank(now.get(who)!), old: old(before.get(who)!) })).sort((a, b) => b.points - a.points || a.i - b.i)
  return rows.map((r) => {
    const above = rows.filter((x) => x.points > r.points).at(-1)
    return { who: r.who, points: r.points, rank: r.rank, move: r.rank && r.old ? r.old - r.rank : null, share: top ? r.points / top : 0, gap: above ? above.points - r.points : null }
  })
}

// A race to a goal ---------------------------------------------------------------------------------------------
export interface Race {
  share: number
  /** Where an even pace would be today, 0 to 1 of the goal, by working days. */
  pace: number
  /** Ahead of that pace (positive) or behind it, in the goal's own unit. */
  ahead: number
  daysLeft: number
  /** What each working day left has to bring; 0 once it is reached, null when no day is left. */
  perDay: number | null
  /** Where today's speed ends up; null before the first working day is over. */
  landing: number | null
}
export function race(have: number, goal: number, from: string, to: string, today: string, workDays: readonly number[]): Race {
  let total = 0, gone = 0
  for (let day = from; day <= to; day = addDays(day, 1)) if (workDays.includes(weekday(day))) { total++; if (day < today) gone++ }
  const left = Math.max(0, total - gone), pace = total ? gone / total : 1
  return {
    share: goal > 0 ? Math.max(0, have / goal) : 0, pace, ahead: have - goal * pace, daysLeft: left,
    perDay: have >= goal ? 0 : left ? (goal - have) / left : null, landing: gone ? (have / gone) * total : null,
  }
}

// Everything about one person at once --------------------------------------------------------------------------
export interface Standing { level: LevelState; rhythm: Rhythm; today: number; week: number; quests: QuestState[]; badges: BadgeState[]; next: BadgeState | undefined }
export function standing(lines: readonly GameLine[], plan: GamePlan, who: string, now: string | Date, kept?: Record<string, string>): Standing {
  const today = dayIn(plan.zone, now), monday = weekStart(today), mine = linesOf(lines, who), badges = badgesOf(lines, plan, who, today, kept)
  return {
    level: levelAt(pointsOf(mine), plan), rhythm: rhythm(lines, who, plan, today), today: pointsOf(mine.filter((l) => l.day === today)), week: pointsOf(mine.filter((l) => l.day >= monday && l.day <= today)),
    quests: questsOf(lines, plan, who, today), badges, next: nextBadge(badges),
  }
}
