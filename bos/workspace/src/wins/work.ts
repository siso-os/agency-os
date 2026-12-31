// origin: siso build. The work that counts, out of what is here already: rows finished, lists finished, customers answered, shifts
// taken over, a thank-you said. Only what everybody who works here may see, so a board says the same to all of them. Nothing of it is
// kept but the badges somebody was told of; the points, the weeks and the levels are worked out (`@siso-blocks/bos`, game/engine.ts).
import { board, dayGap, ledger, linesOf, nextBadge, ownRhythm, pointsOf, standing, starterPlan, weekStart, addDays, type BadgeRule, type BoardRow, type GameLine, type GamePlan, type OwnRhythm, type Standing, type WorkEvent } from '@siso-blocks/bos'
import type { Box } from '../base/box.ts'
import type { Lang, Person, Table } from '../base/model.ts'
import { zoneOf } from '../calendar/times.ts'
import { isDone, list } from '../fields/values.ts'
import { MARKS } from './marks.ts'
import { todayOf } from './road.ts'

type Here = Pick<Box, 'one' | 'all'>
/** Whoever plays: people who work here and have not said they would rather not. */
export const plays = (one: Person | undefined) => !!one && !one.agent && !one.left && !one.plain && one.access !== 'guest'
const lasting = new WeakMap<object, { of: unknown[]; is: unknown }>()
/** Worked out again only when one of the lists it is made of is another one. */
function kept<T>(key: object, of: unknown[], run: () => T): T { const had = lasting.get(key); if (had && had.of.every((one, n) => one === of[n])) return had.is as T; const is = run(); lasting.set(key, { of, is }); return is }

/** What was finished, whoever plays. A quest is made of these and is no work of its own: it comes on top (`eventsOf`). */
export function workOf(box: Here): WorkEvent[] {
  const rows = box.all('row'), rounds = box.all('round'), turns = box.all('turn'), duties = box.all('duty'), thanks = box.all('thanks'), tables = box.all('table')
  return kept(box, [rows, rounds, turns, duties, thanks, tables], () => {
    const at = (ms: number) => new Date(ms).toISOString(), byTable = new Map<string, Table>(tables.map((one) => [one.id, one])), out: WorkEvent[] = []
    for (const row of rows) {
      // Only what somebody finished here: a row that was finished before it came, in an example or a sheet, is nobody's work today.
      const table = byTable.get(row.table); if (!table || row.bin || !row.done || !isDone(table, row)) continue
      const field = table.fields.find((one) => one.type === 'person'), who = field ? list(row.values[field.id]) : [row.by]
      for (const id of who) out.push({ id: `${row.id} ${id}`, who: id, at: at(row.done), rule: 'finish' })
    }
    for (const one of rounds) if (one.done && one.by && box.one('list', one.list)?.only === undefined) out.push({ id: one.id, who: one.by, at: at(one.done), rule: 'list' })
    // An answer to a customer: the first of ours after something of theirs. Ten lines in a row are one answer.
    const last = new Map<string, string>()
    for (const one of [...turns].sort((a, z) => a.at - z.at)) { if (one.way === 'note') continue; if (one.way === 'out' && one.by && last.get(one.thread) === 'in') out.push({ id: one.id, who: one.by, at: at(one.at), rule: 'answer' }); last.set(one.thread, one.way) }
    for (const one of duties) if (one.for && one.who && one.for !== one.who && one.end < Date.now()) out.push({ id: one.id, who: one.who, at: at(one.end), rule: 'cover' })
    for (const one of thanks) out.push({ id: one.id, who: one.by, at: at(one.at), rule: 'thanks' }, ...one.to.map((id) => ({ id: `${one.id} ${id}`, who: id, at: at(one.at), rule: 'thanked' })))
    return out
  })
}
const both = new WeakMap<object, { work: WorkEvent[]; done: unknown[]; is: WorkEvent[] }>()
/** The work, and the quests that came of it: each gives the points that stand on it. */
export function eventsOf(box: Here): WorkEvent[] {
  const work = workOf(box), done = box.all('questdone'), had = both.get(box); if (!done.length) return work
  if (had?.work === work && had.done === done) return had.is
  const is = [...work, ...done.flatMap((one): WorkEvent[] => (one.state === 'counted' || one.state === 'yes' ? [{ id: `quest ${one.id}`, who: one.who, at: new Date(one.at).toISOString(), rule: 'quest', units: one.points, note: one.name }] : []))]
  both.set(box, { work, done, is }); return is
}
const plans = new Map<string, GamePlan>()
export function planOf(box: Pick<Box, 'one'>): GamePlan {
  const house = box.one('house', 'house'), lang: Lang = house?.lang ?? 'en', zone = zoneOf(box) || 'UTC', days = house?.work?.days ?? [1, 2, 3, 4, 5], key = [lang, zone, ...days].join(' '), had = plans.get(key); if (had) return had
  const t = (en: string, vi: string) => (lang === 'vi' ? vi : en), usual = starterPlan({ locale: lang, zone, workDays: days })
  const badge = (id: string, name: string, why: string, rules: string[], need: number, look: Pick<BadgeRule, 'shape' | 'mark' | 'tone' | 'tier'>): BadgeRule => ({ id, name, why, counts: { rules }, need, ...look }), own = new Set(['clear', 'steady-hand', 'kind'])
  const plan: GamePlan = {
    ...usual, ladder: [],
    rules: [
      { id: 'finish', name: t('Work finished', 'Xong một việc'), points: 10, dayCap: 100 }, { id: 'list', name: t('A checklist finished', 'Xong một danh sách'), points: 6, dayCap: 30 }, { id: 'answer', name: t('A customer answered', 'Trả lời khách'), points: 5, dayCap: 60 },
      { id: 'cover', name: t('Stepped in for somebody', 'Làm thay đồng nghiệp'), points: 25 }, { id: 'thanks', name: t('Said thank you', 'Nói lời cảm ơn'), points: 4, dayCap: 8 }, { id: 'thanked', name: t('Was thanked', 'Được cảm ơn'), points: 12, dayCap: 36 }, { id: 'quest', name: t('Quests done', 'Nhiệm vụ đã xong'), points: 1 },
    ],
    quests: usual.quests.filter((one) => one.id !== 'day-3'),
    badges: [
      ...usual.badges.filter((one) => !own.has(one.id)),
      badge('quick', t('Always answers', 'Luôn trả lời'), t('Answer 25 customers', 'Trả lời 25 khách'), ['answer'], 25, { shape: 'diamond', mark: 'chat', tone: 'info' }),
      badge('voice', t('The voice of the house', 'Tiếng nói của nhà'), t('Answer 200 customers', 'Trả lời 200 khách'), ['answer'], 200, { shape: 'diamond', mark: 'chat', tone: 'violet', tier: 3 }),
      badge('cover', t('There when it counted', 'Có mặt đúng lúc'), t('Step in for somebody', 'Làm thay một người'), ['cover'], 1, { shape: 'shield', mark: 'sun', tone: 'warn' }),
      badge('kind', t('Good colleague', 'Người tử tế'), t('Say thank you five times', 'Nói cảm ơn năm lần'), ['thanks'], 5, { shape: 'seal', mark: 'heart', tone: 'ruby' }),
      badge('loved', t('Well loved', 'Được quý mến'), t('Be thanked ten times', 'Được cảm ơn mười lần'), ['thanked'], 10, { shape: 'crest', mark: 'heart', tone: 'gold', tier: 3 }),
      { id: 'back', name: t('Good to have you back', 'Mừng bạn trở lại'), why: t('Begin again after a week or more away', 'Bắt đầu lại sau một tuần nghỉ trở lên'), counts: { rules: [] }, need: 1, shape: 'seal', mark: 'sun', tone: 'info' },
    ],
  }
  plans.set(key, plan); return plan
}
const books = new WeakMap<object, { events: WorkEvent[]; plan: GamePlan; is: GameLine[] }>()
/** Every point there is, and where it came from. */
export function bookOf(box: Here): GameLine[] {
  const events = eventsOf(box), plan = planOf(box), had = books.get(box); if (had?.events === events && had.plan === plan) return had.is
  const is = ledger(events, plan); books.set(box, { events, plan, is }); return is
}
/** How steadily somebody works, by a target of their own: learned from their last weeks, or the days a week the house said. */
export function rhythmOf(box: Here, who: string, now = Date.now()): OwnRhythm {
  const house = box.one('house', 'house'), away = box.all('leave').filter((one) => one.who === who && one.state === 'yes' && !one.half).flatMap((one) => { const days: string[] = []; for (let day = one.from; day <= one.until && days.length < 400; day = addDays(day, 1)) days.push(day); return days })
  return ownRhythm(linesFor(box, who).map((one) => one.day), todayOf(box, now), { workDays: house?.work?.days ?? [1, 2, 3, 4, 5], away, ...(house?.game?.days ? { set: house.game.days } : {}) })
}
/** So many days without anything, and the next one is a coming back. */
const AWAY = 7
/** The medals for steady weeks go by the same weeks as the rhythm on the page. */
export function standingOf(box: Here, who: string, now = Date.now()): Standing {
  const told = box.one('person', who)?.wins, is = standing(bookOf(box), planOf(box), who, new Date(now).toISOString(), told), { weeks, best } = rhythmOf(box, who, now)
  const reached = (need: number) => { let run = 0; for (const one of weeks) { run = one.state === 'kept' ? run + 1 : one.state === 'fresh' ? 0 : run; if (one.state === 'kept' && run >= need) return one.days.at(-1) ?? one.start } return null }
  // Coming back is worth a medal; having been away takes none.
  const days = [...new Set(linesFor(box, who).map((one) => one.day))].sort(), back = days.find((day, n) => n > 0 && dayGap(days[n - 1]!, day) > AWAY) ?? null
  const badges = is.badges.map((one) => (one.id === 'back' ? { ...one, have: back ? 1 : 0, at: told?.back ?? back } : one.counts === 'weeks' ? { ...one, have: Math.min(best, one.need), at: told?.[one.id] ?? reached(one.need) } : one))
  return { ...is, badges, next: nextBadge(badges) }
}
export const linesFor = (box: Here, who: string) => linesOf(bookOf(box), who)
/** What everybody sees of everybody. Quests have a table of their own, which may keep names to itself, so they are not told here. */
const shared = (box: Here) => bookOf(box).filter((one) => one.rule !== 'quest')
/** This week's board, from its first day to its last. */
export function weekBoard(box: Here, now = Date.now()): { rows: BoardRow[]; from: string; to: string; all: number } {
  const from = weekStart(todayOf(box, now)), to = addDays(from, 6), who = box.all('person').filter(plays).map((one) => one.id), lines = shared(box)
  return { rows: board(lines, who, from, to), from, to, all: pointsOf(lines.filter((one) => one.day >= from && one.day <= to && who.includes(one.who))) }
}
/** This month's board, from the first of the month to today. */
export function monthBoard(box: Here, now = Date.now()): { rows: BoardRow[]; from: string; to: string; all: number } {
  const to = todayOf(box, now), from = `${to.slice(0, 7)}-01`, who = box.all('person').filter(plays).map((one) => one.id), lines = shared(box)
  return { rows: board(lines, who, from, to), from, to, all: pointsOf(lines.filter((one) => one.day >= from && one.day <= to && who.includes(one.who))) }
}
/** What they have been thanked for, the most often first. */
export function thankedFor(box: Here, who: string): { mark: string; many: number }[] {
  const some = box.all('thanks').filter((one) => one.to.includes(who))
  return MARKS.map(({ mark }) => ({ mark: mark as string, many: some.filter((one) => one.mark === mark).length })).filter((one) => one.many).sort((a, z) => z.many - a.many)
}
