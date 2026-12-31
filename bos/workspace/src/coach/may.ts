// origin: siso build. Who sees how somebody did, and what the server lets through. The page asks the same before it offers a button.
import type { Focus, Person, Practice, Rubric, RubricLine, Score } from '../base/model.ts'
import { same } from '../base/merge.ts'
import { isAbove, isOwner, manages, type World } from '../base/line.ts'
import { hand } from '../rota/word.ts'
import { idOf, isPlace, isWhole, keyIn, linesAt, standing } from './score.ts'

const HOUR = 3_600_000, ISO = /^\d{4}-\d\d-\d\d$/
/** Whoever is above somebody, and an agent as far as the person it works for. Nobody says it of themselves. */
export function mayLook(here: World, me: string, who: string): boolean { const by = hand(here, me); return !!by && by !== who && (isOwner(here.one('person', by)) || isAbove(here, by, who)) }
export const leadsHere = (here: World, me: string) => { const by = hand(here, me); return isOwner(here.one('person', by)) || manages(here, by) }

/** A look that is not finished is its own writer's. A finished one is for the person, once a person made it, and for those above them; whoever was asked to look as well sees no other one before their own is done. */
export function seesScore(here: World, me: Person, one: Score): boolean {
  if (one.judge === me.id) return true
  if (!one.done) return one.by === me.id
  const own = here.one('score', idOf(keyIn(one), me.id)); if (own && !own.done && own.how) return false
  if (one.who === me.id) return one.how !== 'twice' && !here.one('person', one.judge)?.agent
  return mayLook(here, me.id, one.who)
}
export const seesFocus = (here: World, me: Person, one: Focus) => one.who === me.id || mayLook(here, me.id, one.who)
export const seesPractice = (here: World, me: Person, one: Practice) => one.who === me.id || mayLook(here, me.id, one.who)

const sound = (lines: RubricLine[]) => lines.length > 0 && lines.length <= 12 && new Set(lines.map((one) => one.id)).size === lines.length && lines.every((one) => !!one.id && !!one.words.trim() && !!one.miss.trim() && [1, 2, 3].includes(one.worth))
export function wrongRubric(here: World, me: Person, was: Rubric | null, now: Rubric | null) {
  if (!leadsHere(here, me.id)) return 'above' as const
  if (!now) return here.all('score').some((one) => one.rubric === was!.id) || here.all('practice').some((one) => one.rubric === was!.id) || here.all('focus').some((one) => one.rubric === was!.id) ? 'fixed' as const : undefined
  if (!now.name.trim() || !sound(now.lines)) return 'unfilled' as const
  if (!was) return now.by !== me.id ? 'name' as const : now.version === 1 && !now.before ? undefined : 'fixed' as const
  if (now.by !== was.by) return 'fixed' as const
  // Other words, or worth something else: that is a new version, and the one before is kept.
  return same(was.lines, now.lines) ? (now.version === was.version && same(was.before, now.before) ? undefined : 'fixed' as const) : now.version === was.version + 1 && same(now.before, [...(was.before ?? []), { version: was.version, lines: was.lines }]) ? undefined : 'fixed' as const
}

const fields = (was: object, now: object) => [...new Set([...Object.keys(was), ...Object.keys(now)])].filter((key) => !same((was as Record<string, unknown>)[key], (now as Record<string, unknown>)[key]))
export function wrongScore(here: World, me: Person, was: Score | null, now: Score | null) {
  if (!now) return !was!.done ? (was!.judge === me.id || was!.by === me.id ? undefined : 'theirs' as const) : was!.judge === me.id && !was!.seen && Date.now() - was!.done < HOUR ? undefined : 'fixed' as const
  const rubric = here.one('rubric', now.rubric), key = keyIn(now)
  if (now.id !== idOf(key, now.judge)) return 'fixed' as const
  if (!was) {
    if (now.by !== me.id) return 'name' as const
    if (!mayLook(here, me.id, now.who) || !mayLook(here, now.judge, now.who)) return 'coach' as const
    if (!rubric || (now.on.of !== 'seen' && !here.one(now.on.of, now.on.id))) return 'gone' as const
    if (now.version !== rubric.version) return 'fixed' as const
    if (now.seen || now.said || now.better || now.asks) return 'name' as const
    if (now.judge !== me.id && (now.how !== 'twice' || now.done || Object.keys(now.lines).length)) return 'name' as const
    const first = standing(here, key), agent = !!here.one('person', now.judge)?.agent
    if (agent ? !!now.how : now.how === 'again' ? !first?.asks || first.how === 'again' : now.how === 'twice' ? !first || first.judge === now.judge : !!first) return 'said' as const
  } else if (was.done) {
    // Finished, it stands. What is added is the word of whoever it is about.
    if (now.who !== me.id || me.agent) return 'theirs' as const
    if (fields(was, now).some((one) => !['seen', 'said', 'better', 'asks'].includes(one))) return 'fixed' as const
    return Object.keys(now.better ?? {}).every((line) => was.lines[line]?.ok === false) ? undefined : 'fixed' as const
  } else {
    if (was.judge !== me.id) return 'theirs' as const
    if (fields(was, now).some((one) => !['lines', 'done'].includes(one))) return 'fixed' as const
  }
  const lines = linesAt(rubric, now.version), agent = !!me.agent
  if (Object.entries(now.lines).some(([id, one]) => !lines.some((line) => line.id === id) || (one.unsure && !agent) || (one.at !== undefined && !isPlace(here, now.on, one.at)))) return 'fixed' as const
  return now.done && !isWhole(lines, now.lines) ? 'show' as const : undefined
}

export const focusOf = (here: World, who: string): Focus | undefined => here.all('focus').find((one) => one.who === who && !one.over)
export function wrongFocus(here: World, me: Person, was: Focus | null, now: Focus | null) {
  const who = (now ?? was)!.who; if (!mayLook(here, me.id, who)) return 'coach' as const
  if (!now) return was!.by === me.id && !was!.over && Date.now() - was!.at < HOUR ? undefined : 'fixed' as const
  if (!was) {
    if (now.by !== me.id) return 'name' as const
    if (now.over) return 'fixed' as const
    if (focusOf(here, who)) return 'onething' as const
    return !now.words.trim() || !ISO.test(now.until) || !here.one('rubric', now.rubric)?.lines.some((one) => one.id === now.line) || (now.lesson && !here.one('doc', now.lesson)) ? 'unfilled' as const : undefined
  }
  if (was.over || fields(was, now).some((one) => !['until', 'over'].includes(one)) || !ISO.test(now.until)) return 'fixed' as const
  return now.over && now.over.by !== me.id ? 'name' as const : undefined
}

export function wrongPractice(here: World, me: Person, was: Practice | null, now: Practice | null) {
  if (was && now) return 'fixed' as const
  if (!now) return was!.who !== me.id ? 'theirs' as const : here.all('score').some((one) => one.on.of === 'practice' && one.on.id === was!.id) ? 'fixed' as const : undefined
  if (now.who !== me.id || now.by !== me.id || me.agent) return 'name' as const
  if (!here.one('rubric', now.rubric)) return 'gone' as const
  return Number.isFinite(now.long) && now.long >= 0 && (now.how === 'film' ? !!now.film && !now.said : !!now.said?.some((one) => one.by === 'me') && now.said.length <= 200 && !now.film) && (now.marks ?? []).every((one) => one.at >= 0 && one.at <= now.long) ? undefined : 'unfilled' as const
}
