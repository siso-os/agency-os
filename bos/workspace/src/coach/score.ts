// origin: siso build. One look at one piece of somebody's work: what it comes to, which of several looks stands, and where two people read the same line
// differently. No page here: a key, a button, a tool and the server ask the same.
import type { Rubric, RubricLine, Score, ScoreLine, ScoredOf, Turn } from '../base/model.ts'
import type { World } from '../base/line.ts'

export type On = Score['on']
/** The address of one piece of work of one person. No id of a person has a full stop in it, one of a thing may. */
export const keyOf = (on: Pick<On, 'of' | 'id'>, who: string) => `${on.of}.${on.id}.${who}`
export const idOf = (key: string, judge: string) => `${key}.${judge}`
export const keyIn = (score: Pick<Score, 'on' | 'who'>) => keyOf(score.on, score.who)
const OFS: ScoredOf[] = ['thread', 'call', 'practice', 'file', 'seen']
export function readKey(key: string | undefined): { of: ScoredOf; id: string; who: string } | undefined {
  const parts = (key ?? '').split('.'), of = parts[0] as ScoredOf, who = parts.at(-1)!
  return parts.length >= 3 && OFS.includes(of) && who ? { of, id: parts.slice(1, -1).join('.'), who } : undefined
}

/** The lines as they were in that version: an old look keeps the words it was made with. */
export const linesAt = (rubric: Rubric | undefined, version: number): RubricLine[] => (!rubric ? [] : rubric.version === version ? rubric.lines : rubric.before?.find((one) => one.version === version)?.lines ?? [])
export type Is = 'good' | 'near' | 'again'
export interface Result { /** Lines that were right, of those that came up. */ right: number; of: number; /** What they are worth together, from 0 to 1. */ share: number; missed: RubricLine[]; /** Missed, and it alone fails the whole. */ failed?: RubricLine; is: Is }
export function resultOf(lines: RubricLine[], marks: Record<string, ScoreLine>): Result {
  const up = lines.filter((one) => marks[one.id]?.ok !== undefined), missed = up.filter((one) => !marks[one.id]!.ok), all = up.reduce((n, one) => n + one.worth, 0), got = all - missed.reduce((n, one) => n + one.worth, 0), share = all ? got / all : 0, failed = missed.find((one) => one.fails)
  return { right: up.length - missed.length, of: up.length, share, missed, ...(failed ? { failed } : {}), is: failed || share < .6 ? 'again' : share < .85 ? 'near' : 'good' }
}
export const resultIn = (box: World, score: Score) => resultOf(linesAt(box.one('rubric', score.rubric), score.version), score.lines)

/** What still has to be said before it can be finished: no answer at all, or missed and no word why. */
export const openLines = (lines: RubricLine[], marks: Record<string, ScoreLine>) => lines.filter((one) => { const mark = marks[one.id]; return !mark || (mark.ok === false && !mark.why?.trim()) })
/** Is it whole? At least one line has to have come up. */
export const isWhole = (lines: RubricLine[], marks: Record<string, ScoreLine>) => lines.length > 0 && !openLines(lines, marks).length && lines.some((one) => marks[one.id]!.ok !== undefined)

const byPerson = (box: World, one: Score) => !box.one('person', one.judge)?.agent
export const looksAt = (box: World, key: string): Score[] => box.all('score').filter((one) => keyIn(one) === key)
/** The one that counts: a person's, finished. Asked for again, the newer one stands; one that only measures the lines never does. */
export const standsOf = (box: World, looks: Score[]): Score | undefined => { const all = looks.filter((one) => one.done && one.how !== 'twice' && byPerson(box, one)); return all.find((one) => one.how === 'again') ?? all[0] }
export const standing = (box: World, key: string) => standsOf(box, looksAt(box, key))
/** Everything that counts, newest first, of one person or of all that can be seen. */
export function allStanding(box: World, who?: string): Score[] {
  const heaps = new Map<string, Score[]>()
  for (const one of box.all('score')) if (!who || one.who === who) { const key = keyIn(one), heap = heaps.get(key); if (heap) heap.push(one); else heaps.set(key, [one]) }
  return [...heaps.values()].flatMap((heap) => standsOf(box, heap) ?? []).sort((a, z) => z.done! - a.done!)
}
/** What an agent thought of it, for whoever decides. */
export const agentLook = (box: World, key: string) => looksAt(box, key).find((one) => one.done && box.one('person', one.judge)?.agent)

/** The lines two people answered differently: one says right, the other missed. */
export const differ = (a: Score, z: Score): string[] => Object.keys(a.lines).filter((id) => { const one = a.lines[id]?.ok, other = z.lines[id]?.ok; return one !== undefined && other !== undefined && one !== other })
export interface Unclear { line: RubricLine; differs: number; of: number }
/** Lines that two people keep reading in two ways: then the line is unclear, and nobody did anything wrong. Only looks at the lines as they stand now. */
export function unclearIn(box: World, rubric: Rubric): Unclear[] {
  const now = box.all('score').filter((one) => one.rubric === rubric.id && one.version === rubric.version && one.done && byPerson(box, one)), pairs = now.filter((one) => one.how === 'twice').flatMap((one) => { const first = now.find((each) => each.how !== 'twice' && keyIn(each) === keyIn(one)); return first ? [[first, one] as const] : [] })
  return rubric.lines.flatMap((line) => { const both = pairs.filter(([a, z]) => a.lines[line.id]?.ok !== undefined && z.lines[line.id]?.ok !== undefined), differs = both.filter(([a, z]) => a.lines[line.id]!.ok !== z.lines[line.id]!.ok).length; return differs && differs * 3 >= both.length ? [{ line, differs, of: both.length }] : [] }).sort((a, z) => z.differs / z.of - a.differs / a.of)
}

/** The first rubric in use that fits this kind of work, else any. */
export const FITS: Record<ScoredOf, Rubric['fit'][]> = { thread: ['talk', 'sale'], call: ['call', 'talk'], practice: ['show', 'guest', 'talk'], file: ['show', 'call', 'guest'], seen: ['sale', 'guest'] }
export function rubricFor(box: World, on: Pick<On, 'of' | 'id'>): Rubric | undefined {
  const all = box.all('rubric').filter((one) => !one.off), own = on.of === 'practice' ? box.one('rubric', box.one('practice', on.id)?.rubric) : undefined
  return own ?? FITS[on.of].flatMap((fit) => all.find((one) => one.fit === fit) ?? [])[0] ?? all[0]
}
/** The talk as it was, oldest first, without our own notes. */
export const turnsIn = (box: World, thread: string): Turn[] => box.all('turn').filter((one) => one.thread === thread && one.way !== 'note').sort((a, z) => a.at - z.at)
/** Can this be pointed at in it? A turn that is in the talk, or a moment inside the film. */
export function isPlace(box: World, on: Pick<On, 'of' | 'id'>, at: string): boolean {
  if (on.of === 'thread') return box.one('turn', at)?.thread === on.id
  const practice = on.of === 'practice' ? box.one('practice', on.id) : undefined
  if (practice?.how === 'talk') return !!practice.said?.some((one) => one.id === at)
  return (on.of === 'practice' || on.of === 'file') && /^\d{1,9}$/.test(at) && (!practice || Number(at) <= practice.long)
}
