// origin: siso build. What is done while coaching. Each is one act, so undo takes all of it back. A key, a button and an agent do the same.
import type { Box } from '../base/box.ts'
import { newId, type Day, type Focus, type Person, type Practice, type Rubric, type RubricLine, type Score, type ScoreLine } from '../base/model.ts'
import { same } from '../base/merge.ts'
import { fromWall, wallOf, zoneOf } from '../base/clock.ts'
import { plan } from '../calendar/change.ts'
import { hand } from '../rota/word.ts'
import type { Idea } from './focus.ts'
import { idOf, isWhole, keyIn, keyOf, linesAt, rubricFor, standing, type On } from './score.ts'

const HOUR = 3_600_000
/** My look at this, begun with nothing in it; the one there is already, when there is. */
export function startLook(box: Box, on: On, who: string, rubric = rubricFor(box, on)): Score | undefined {
  const key = keyOf(on, who), id = idOf(key, box.me), had = box.one('score', id); if (had || !rubric) return had
  const first = standing(box, key), how = first?.asks ? 'again' as const : undefined
  return { id, on, who, judge: box.me, rubric: rubric.id, version: rubric.version, lines: {}, ...(how ? { how } : {}), by: box.me, at: Date.now() }
}
export function setLine(box: Box, score: Score, line: string, part: ScoreLine | undefined) {
  const { [line]: _was, ...rest } = score.lines, next = { ...score, lines: part ? { ...rest, [line]: part } : rest }
  box.quietly(() => { if (box.one('score', score.id)) box.patch('score', score.id, { lines: next.lines }); else box.put('score', next) })
}
export function finishLook(box: Box, score: Score): boolean { if (!isWhole(linesAt(box.one('rubric', score.rubric), score.version), score.lines)) return false; box.patch('score', score.id, { done: Date.now() }); return true }
/** Somebody else looks at the same, and is not told what was found. */
export const askSecond = (box: Box, first: Score, judge: string) => { const rubric = box.one('rubric', first.rubric)!; box.put('score', { id: idOf(keyIn(first), judge), on: first.on, who: first.who, judge, rubric: rubric.id, version: rubric.version, lines: {}, how: 'twice', by: box.me, at: Date.now() }) }

export const readIt = (box: Box, score: Score) => { if (!score.seen && score.who === box.me) box.quietly(() => box.patch('score', score.id, { seen: Date.now() })) }
export const sayTo = (box: Box, score: Score, words: string) => box.patch('score', score.id, { said: words.trim() ? { words: words.trim(), at: Date.now() } : undefined })
export const sayBetter = (box: Box, score: Score, line: string, words: string) => { const { [line]: _was, ...rest } = score.better ?? {}; box.patch('score', score.id, { better: words.trim() ? { ...rest, [line]: words.trim() } : rest }) }
export const askAgain = (box: Box, score: Score, why: string) => box.patch('score', score.id, { asks: { why: why.trim(), at: Date.now() } })

export const giveFocus = (box: Box, idea: Idea): Focus => box.put('focus', { ...idea, id: newId(), by: box.me, at: Date.now() })
export const endFocus = (box: Box, one: Focus, better: boolean) => box.patch('focus', one.id, { over: { at: Date.now(), by: box.me, better } })
export const longer = (box: Box, one: Focus, until: string) => box.patch('focus', one.id, { until })

/** The lines as they are now. Other words, or worth something else, are a new version. */
export const keepLines = (box: Box, rubric: Rubric, name: string, lines: RubricLine[]) => box.patch('rubric', rubric.id, { name, ...(same(lines, rubric.lines) ? {} : { lines, version: rubric.version + 1, before: [...(rubric.before ?? []), { version: rubric.version, lines: rubric.lines }] }) })

/** Sent for good: what was practised, and the film of it where there is one. Before this nothing of it was here. */
export async function sendPractice(box: Box, one: Omit<Practice, 'id' | 'who' | 'by' | 'at' | 'film'>, film?: { blob: Blob; name: string }): Promise<Practice> {
  const id = newId(), file = film ? newId() : undefined, at = Date.now()
  if (film) { if (!box.source.keepFile) throw new Error('off'); await box.source.keepFile(file!, film.blob) }
  return box.together(() => {
    const kept = box.put('practice', { ...one, id, who: box.me, by: box.me, at, ...(file ? { film: file } : {}) })
    if (film) box.put('file', { id: file!, name: film.name, folder: null, type: film.blob.type || 'video/webm', size: film.blob.size, by: box.me, at, of: `practice/${id}` })
    return kept
  })
}
/** A quarter of an hour for the team on that morning, with what is taught in it. */
export function teachOn(box: Box, day: string, title: string, notes: string, people: Person[]): Day {
  const start = fromWall(wallOf(day) + 10 * HOUR, zoneOf(box))
  return plan(box, { id: newId(), title, start, end: start + HOUR / 4, people: [...new Set([hand(box, box.me), ...people.map((one) => one.id)])], tone: 'action', by: box.me, about: notes })
}
