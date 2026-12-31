// origin: siso build. What comes of it: the one thing somebody should work on now, the page that shows how, whether it got better since, and what a whole
// team is good at and keeps missing. A team's figures never name anybody.
import type { Doc, Focus, Person, Rubric, RubricLine, Score } from '../base/model.ts'
import { seenBy } from '../base/seen.ts'
import { dayAfter, dayIn, zoneOf } from '../base/clock.ts'
import type { World } from '../base/line.ts'
import { answerTo } from '../ways/answer.ts'
import { waysOf } from '../ways/ways.ts'
import { focusOf } from './may.ts'
import { teamOf } from './pick.ts'
import { allStanding, linesAt } from './score.ts'

const DAY = 86_400_000
/** How many of the last looks say what somebody keeps missing. */
const LAST = 8
export interface Missed { rubric: Rubric; line: RubricLine; /** It came up so often, and so often it was missed. */ of: number; n: number; last: Score }
const lineNow = (box: World, one: Score, id: string) => { const rubric = box.one('rubric', one.rubric), line = rubric?.lines.find((each) => each.id === id); return rubric && line ? { rubric, line } : undefined }
/** What somebody misses, what weighs most first. A line that is no longer asked is left out. */
export function missedBy(scores: Score[], box: World): Missed[] {
  const all = new Map<string, Missed>()
  for (const one of scores) for (const [id, mark] of Object.entries(one.lines)) {
    if (mark.ok === undefined) continue
    const at = lineNow(box, one, id); if (!at) continue
    const key = `${one.rubric} ${id}`, had = all.get(key) ?? { ...at, of: 0, n: 0, last: one }
    had.of++; if (!mark.ok) { if (!had.n) had.last = one; had.n++ } all.set(key, had)
  }
  return [...all.values()].filter((one) => one.n).sort((a, z) => weight(z) - weight(a) || z.last.done! - a.last.done!)
}
const weight = ({ line, n, of }: Missed) => n / of * n * line.worth * (line.fails ? 2 : 1)

/** The page of ours that shows how, found by its words. Nothing at all when none surely does. */
export function lessonFor(box: World, who: string, words: string): Doc | undefined {
  const pages = waysOf(box.all('doc')).filter((one) => seenBy((of, id) => box.one(of, id), who, 'doc', one) && !one.guide?.id.startsWith('app-'))
  return answerTo(pages, words)?.doc
}
export type Idea = Pick<Focus, 'who' | 'rubric' | 'line' | 'words' | 'lesson' | 'from' | 'until'>
/** The one thing to give somebody next; nothing while they still work on one, or while nothing was missed. `score`: begin with what was missed in this one. */
export function ideaFor(box: World, who: string, now: number, score?: Score): Idea | undefined {
  if (focusOf(box, who)) return
  const all = missedBy(allStanding(box, who).slice(0, LAST), box), here = score ? all.filter((one) => one.rubric.id === score.rubric && score.lines[one.line.id]?.ok === false) : all, from = here.length ? here : score ? [] : all, first = (score && from.find((one) => one.line.fails)) || from[0]; if (!first) return
  const lesson = lessonFor(box, who, `${first.line.words} ${first.line.miss}`)
  return { who, rubric: first.rubric.id, line: first.line.id, words: first.line.miss, from: (score && here.length ? score : first.last).id, ...(lesson ? { lesson: lesson.id } : {}), until: dayAfter(dayIn(now, zoneOf(box)), 7) }
}
export interface Since { /** The looks made after it was given in which it came up, oldest first: right or missed. */ marks: boolean[]; /** The last two were right. */ better: boolean }
export function sinceOf(box: World, focus: Focus): Since {
  const marks = allStanding(box, focus.who).filter((one) => one.done! > focus.at && one.rubric === focus.rubric && one.lines[focus.line]?.ok !== undefined).reverse().map((one) => !!one.lines[focus.line]!.ok)
  return { marks, better: marks.length >= 2 && marks.slice(-2).every(Boolean) }
}
export const lineOfFocus = (box: World, focus: Pick<Focus, 'rubric' | 'line'>) => box.one('rubric', focus.rubric)?.lines.find((one) => one.id === focus.line)
/** Has its week gone by? */
export const isDue = (box: World, focus: Focus, now: number) => !focus.over && focus.until <= dayIn(now, zoneOf(box))

/** Fewer looks than this say nothing about a line. */
export const LEAST = 3
export interface Share { rubric: Rubric; line: RubricLine; right: number; of: number; share: number; /** The four weeks before, when enough was seen then. */ was?: number }
export interface Team { people: Person[]; looks: number; lines: Share[]; good?: Share; miss?: Share; /** The one that grew most. */ up?: Share }
export function teamNow(box: World, me: string, now: number, long = 28): Team {
  const people = teamOf(box, me), who = new Set(people.map((one) => one.id)), all = allStanding(box).filter((one) => who.has(one.who)), since = now - long * DAY, near = all.filter((one) => one.done! >= since), far = all.filter((one) => one.done! < since && one.done! >= since - long * DAY)
  const count = (some: Score[]) => { const out = new Map<string, { rubric: Rubric; line: RubricLine; right: number; of: number }>(); for (const one of some) for (const line of linesAt(box.one('rubric', one.rubric), one.version)) { const ok = one.lines[line.id]?.ok, at = ok === undefined ? undefined : lineNow(box, one, line.id); if (!at) continue; const key = `${one.rubric} ${line.id}`, had = out.get(key) ?? { ...at, right: 0, of: 0 }; had.of++; if (ok) had.right++; out.set(key, had) } return out }
  const before = count(far), lines = [...count(near)].filter(([, one]) => one.of >= LEAST).map(([key, one]): Share => { const had = before.get(key); return { ...one, share: one.right / one.of, ...(had && had.of >= LEAST ? { was: had.right / had.of } : {}) } }).sort((a, z) => a.share - z.share || z.line.worth - a.line.worth)
  const miss = lines[0] && lines[0].share < .85 ? lines[0] : undefined, good = lines.filter((one) => one.share >= .7 && one !== miss).sort((a, z) => z.share - a.share || z.of - a.of)[0], up = lines.filter((one) => one.was !== undefined && one.share - one.was >= .1 && one !== good).sort((a, z) => (z.share - z.was!) - (a.share - a.was!))[0]
  return { people, looks: near.length, lines, ...(good ? { good } : {}), ...(miss ? { miss } : {}), ...(up ? { up } : {}) }
}
/** The next Monday after today. */
export function monday(box: World, now: number): string { let day = dayIn(now, zoneOf(box)); do day = dayAfter(day); while (new Date(`${day}T12:00:00Z`).getUTCDay() !== 1); return day }
