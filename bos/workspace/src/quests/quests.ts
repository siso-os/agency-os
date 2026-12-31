// origin: siso build. The rules of the quests: whom one is for, which three stand on somebody's day, how far they are, what it is worth and
// why, and who may write what. The page, the server and an agent all ask here.
import { addDays, addMonths, weekStart } from '@siso-blocks/bos'
import { same } from '../base/merge.ts'
import type { DayPart, Person, Quest, QuestDone, QuestFor, QuestPart, QuestPer, QuestProof, QuestSwap, Treat } from '../base/model.ts'
import { dayIn, HOUR, wall, zoneOf } from '../base/clock.ts'
import { isAbove, isOwner, type World } from '../base/line.ts'
import { teamNamed } from '../base/teams.ts'
import { deptOfPerson } from '../departments/engine.ts'
import { fold } from '../base/fold.ts'
import { plays } from '../wins/work.ts'
import { cutNamed } from '@siso-blocks/bos/papercut/cuts'
import { countFor, doable, WORKS } from './measures.ts'

export const TODAY = 3
export const todayFor = (here: Pick<World, 'one'>, now = Date.now()) => dayIn(now, zoneOf(here) || 'UTC')
export const alike = (a: string | undefined, z: string | undefined) => fold((a ?? '').trim()) === fold((z ?? '').trim())

// Rounds
export const roundOf = (per: QuestPer, day: string) => (per === 'day' ? day : per === 'week' ? weekStart(day) : per === 'month' ? day.slice(0, 7) : 'once')
/** The first and the last day of the round a day is in. */
export function spanOf({ per, from, until }: Pick<Quest, 'per' | 'from' | 'until'>, day: string): { from: string; to: string } {
  const first = per === 'day' ? day : per === 'week' ? weekStart(day) : per === 'month' ? `${day.slice(0, 7)}-01` : from, last = per === 'day' ? day : per === 'week' ? addDays(first, 6) : per === 'month' ? addDays(addMonths(first, 1), -1) : until ?? '9999-12-31'
  return { from: first < from ? from : first, to: until && until < last ? until : last }
}
export const isLive = (one: Quest, day: string) => !one.off && one.from <= day && (!one.until || one.until >= day)

// Whom it is for
export const partAt = (hour: number): DayPart => (hour >= 4 && hour < 12 ? 'morning' : hour >= 12 && hour < 20 ? 'evening' : 'night')
/** Whether somebody works then: a shift everybody was told of that begins at that part of a day. */
export const onPart = (here: World, who: string, part: DayPart, from: string, to: string) => {
  const zone = zoneOf(here) || 'UTC'
  return here.all('duty').some((one) => { const is = one.told; if (!is || is.who !== who) return false; const day = dayIn(is.start, zone); return day >= from && day <= to && partAt(new Date(wall(is.start, zone)).getUTCHours()) === part })
}
/** Of this department, or of this team: a department by its id, so it may be called something else tomorrow; a team by its name. */
export const isOf = (here: World, person: Person, { dept, team }: Pick<QuestFor, 'dept' | 'team'>) =>
  (!dept || here.one('department', dept)?.head === person.id || deptOfPerson(here.all('department'), person, here.all('person'))?.id === dept) && (!team || alike(person.team, team))
export function isFor(here: World, quest: Quest, person: Person | undefined, day: string): boolean {
  if (!person || person.agent || person.left || person.access === 'guest') return false
  const { part, who } = quest.for; if (who?.length && !who.includes(person.id)) return false
  if (!isOf(here, person, quest.for)) return false
  if (!part) return true
  const span = spanOf(quest, day); return onPart(here, person.id, part, span.from, span.to)
}
export const thoseFor = (here: World, quest: Quest, day: string): Person[] => here.all('person').filter((one) => plays(one) && isFor(here, quest, one, day))

// What stands on somebody's day
const spread = (words: string) => { let n = 2166136261; for (let at = 0; at < words.length; at += 1) n = Math.imul(n ^ words.charCodeAt(at), 16777619); return n >>> 0 }
const close = ({ who, part, team, dept }: QuestFor) => (who?.length ? 0 : part ? 1 : team || dept ? 2 : 3)
/** Every one of this rhythm that is for them, in the order they get them: what is meant for them first, then another mix each round. One that
 *  was made today stands behind those that were there in the morning, so that nothing somebody has begun is pushed away. */
export function lineUp(here: World, who: string, per: QuestPer, day: string): Quest[] {
  const person = here.one('person', who), round = roundOf(per, day)
  return here.all('quest').filter((one) => one.per === per && isLive(one, day) && isFor(here, one, person, day)).map((one) => ({ one, key: [per === 'day' && one.from === day ? 1 : 0, close(one.for), spread(`${round} ${who} ${one.id}`)] as const }))
    .sort((a, z) => a.key[0] - z.key[0] || a.key[1] - z.key[1] || a.key[2] - z.key[2]).map(({ one }) => one)
}
export const swapId = (day: string, who: string) => `${day} ${who}`
/** The three of a day, and at most three of a week, a month and those that come once. */
export function picksOf(here: World, who: string, per: QuestPer, day: string): Quest[] {
  const all = lineUp(here, who, per, day).filter((one) => { const done = per === 'once' ? doneBy(here, one.id, who, 'once') : undefined; return !isDone(done) || done!.on >= day }), some = all.slice(0, TODAY), swap = per === 'day' ? here.one('questswap', swapId(day, who)) : undefined, other = swap && all.find((one) => one.id === swap.in)
  return swap && other && !some.includes(other) ? some.map((one) => (one.id === swap.out ? other : one)) : some
}
/** What a quest of today can be changed for. */
export const othersOf = (here: World, who: string, day: string): Quest[] => { const now = new Set(picksOf(here, who, 'day', day).map((one) => one.id)), swap = here.one('questswap', swapId(day, who)); return swap ? [] : lineUp(here, who, 'day', day).filter((one) => !now.has(one.id)).slice(0, 3) }

// How far
export const doneBy = (here: World, quest: string, who: string, round: string): QuestDone | undefined => here.all('questdone').find((one) => one.quest === quest && one.who === who && one.round === round)
export const isDone = (one: QuestDone | undefined) => one?.state === 'counted' || one?.state === 'yes'
export interface Stand { quest: Quest; round: string; ends: string; /** Nothing: it cannot be read. */ have: number | null; done?: QuestDone; /** done: it stands. looked: somebody has to look. again: not yet. open: go on. unknown: it cannot be read. */ is: 'done' | 'looked' | 'again' | 'open' | 'unknown'; /** The moment the last one was reached. */ at?: number }
export function standOf(here: World, quest: Quest, who: string, day: string): Stand {
  const round = roundOf(quest.per, day), span = spanOf(quest, day), done = doneBy(here, quest.id, who, round), base = { quest, round, ends: span.to, ...(done ? { done } : {}) }
  if (isDone(done)) return { ...base, have: quest.need, is: 'done' }
  if (quest.counts.by === 'eye') return { ...base, have: done?.state === 'shown' ? quest.need : 0, is: done?.state === 'shown' ? 'looked' : done ? 'again' : 'open' }
  const some = countFor(here, quest, who, span.from, span.to); if (!some) return { ...base, have: null, is: 'unknown' }
  const last = some[quest.need - 1]; return { ...base, have: Math.min(some.length, quest.need), is: 'open', ...(last ? { at: last.at } : {}) }
}
export interface Mine { day: Stand[]; week: Stand[]; month: Stand[]; once: Stand[]; /** Every one of today stands. */ whole: boolean; /** The one to go for now: the nearest to done of today, then of the week, that can be done here. */ next?: Stand }
export function mineOf(here: World, who: string, now = Date.now()): Mine {
  const day = todayFor(here, now), of = (per: QuestPer) => picksOf(here, who, per, day).map((one) => standOf(here, one, who, day))
  const mine = { day: of('day'), week: of('week'), month: of('month'), once: of('once').filter((one) => one.is !== 'done' || one.done!.on === day) }, share = (one: Stand) => (one.have ?? 0) / one.quest.need, house = here.one('house', 'house')
  const nearest = (may: (one: Stand) => boolean) => [mine.day, mine.week, mine.once, mine.month].map((some) => some.filter((one) => (one.is === 'open' || one.is === 'again') && may(one)).sort((a, z) => Number(z.is === 'again') - Number(a.is === 'again') || share(z) - share(a))[0]).find((one) => !!one)
  // One whose page this house does not have is only named when there is no other.
  const next = nearest((one) => !house || doable(house, one.quest)) ?? nearest(() => true)
  return { ...mine, whole: mine.day.length > 0 && mine.day.every((one) => one.is === 'done'), ...(next ? { next } : {}) }
}
/** What the app has counted to the end and nobody wrote down yet: of this round, and of the one before it, for whoever was not here to see it. */
export function reachedNow(here: World, who: string, now = Date.now()): QuestDone[] {
  const person = here.one('person', who), today = todayFor(here, now), zone = zoneOf(here) || 'UTC'; if (!plays(person)) return []
  return (['day', 'week', 'month', 'once'] as const).flatMap((per) => { const before = per === 'once' ? today : addDays(per === 'day' ? today : per === 'week' ? weekStart(today) : `${today.slice(0, 7)}-01`, -1); return [...new Set([before, today])].flatMap((day) => picksOf(here, who, per, day).flatMap((quest): QuestDone[] => {
    if (quest.counts.by !== 'app') return []
    const is = standOf(here, quest, who, day); return is.is !== 'open' || is.at === undefined ? [] : [{ id: '', quest: quest.id, name: quest.name, who, ...(person!.team ? { team: person!.team } : {}), round: is.round, on: dayIn(is.at, zone), at: is.at, ...worthOf(quest), state: 'counted' }]
  })) })
}

// What it is worth
/** How long one of each usually takes, in minutes: so that ten quick answers and one long evening weigh what they are. */
export const TAKES = { task: 20, check: 10, answer: 3, line: 3, order: 8, cover: 120, thanks: 2, clean: 20, show: 120, reach: 10, known: 10, handover: 10, commission: 240, eye: 15 } as const
const KEPT: Record<QuestPer, number> = { day: 0, once: 0, week: 5, month: 15 }, MOST_POINTS = 200
export const five = (n: number) => Math.round(n / 5) * 5
/** A point for every three minutes, in fives, and a little more for keeping at it. */
export function worthOf({ minutes, per }: Pick<Quest, 'minutes' | 'per'>): { points: number; parts: QuestPart[] } {
  const time = Math.min(MOST_POINTS - KEPT[per], Math.max(5, five(minutes / 3))), parts: QuestPart[] = [{ what: 'time', points: time, minutes }, ...(KEPT[per] ? [{ what: 'kept' as const, points: KEPT[per] }] : [])]
  return { points: parts.reduce((n, one) => n + one.points, 0), parts }
}

// Points to spend. A level is made of what was earned and never falls; what was asked for or given is spent.
export const earnedBy = (here: World, who: string) => here.all('questdone').reduce((n, one) => (one.who === who && isDone(one) ? n + one.points : n), 0)
export const spentBy = (here: World, who: string) => here.all('treat').reduce((n, one) => (one.who === who && one.answer?.yes !== false ? n + one.points : n), 0)
export const toSpend = (here: World, who: string) => earnedBy(here, who) - spentBy(here, who)
export const leftOf = (here: World, item: { id: string; left?: number }) => (item.left === undefined ? undefined : Math.max(0, item.left - here.all('treat').filter((one) => one.of === item.id && one.answer?.yes !== false).length))

// Who may do what
/** They answer for this person: whoever is above them, and an owner. */
export const looksAfter = (here: World, me: string, who: string) => isOwner(here.one('person', me)) || isAbove(here, me, who)
/** What is meant for some by name is between them, whoever made it and whoever answers for them. An agent sees what the person it works for sees. */
export function seesQuest(here: World, me: Person, { for: { who }, by }: Quest): boolean {
  const as = me.agent ? here.one('person', me.boss) : me
  return !who?.length || by === me.id || (!!as && (by === as.id || who.some((id) => id === as.id || looksAfter(here, as.id, id))))
}
/** Whom somebody may make a quest for: an owner for everybody, whoever heads a department or leads people for those. */
export function mayMake(here: World, me: Person | undefined, to: QuestFor): boolean {
  if (!me || me.left || me.access === 'guest') return false
  const as = me.agent ? here.one('person', me.boss) : me; if (!as || as.left) return false
  if (isOwner(as)) return true
  if (to.who?.length) return to.who.every((id) => isAbove(here, as.id, id))
  if (!to.team && !to.dept) return false
  const those = here.all('person').filter((one) => !one.left && !one.agent && isOf(here, one, to))
  return ((to.dept ? here.one('department', to.dept)?.head : teamNamed(here, to.team)?.lead) === as.id || (those.length > 0 && those.every((one) => one.id === as.id || isAbove(here, as.id, one.id))))
}
/** Somebody leads: there is a stack to look at, and quests to make. */
export const leads = (here: World, me: Person | undefined) => !!me && !me.agent && (isOwner(me) || here.all('person').some((one) => !one.agent && !one.left && isAbove(here, me.id, one.id)))
const DAY = /^\d{4}-\d{2}-\d{2}$/, PERS = ['day', 'week', 'month', 'once'], whole = (n: unknown, low: number, high: number) => Number.isInteger(n) && (n as number) >= low && (n as number) <= high
export const LINK = /^https?:\/\/[^\s]{3,500}$/i
export const goodProof = (one: QuestProof) => !!one.file || (!!one.link && LINK.test(one.link))
/** What a picture that was shown is the paper of, and whose: it is theirs, and of nobody else's quest. */
export const proofOf = (id: string) => `questdone/${id}`
const ownFiles = (here: World, me: Person, now: QuestDone) => (now.proof ?? []).every(({ file }) => { const one = file === undefined ? undefined : here.one('file', file); return file === undefined || (one?.by === me.id && one.of === proofOf(now.id) && one.type.startsWith('image/')) })
type Wrong = 'fixed' | 'name' | 'theirs' | 'own' | 'agent' | 'above' | 'gone' | 'unfilled' | 'said' | 'owner' | undefined
export function wrongQuest(here: World, me: Person, was: Quest | null, now: Quest | null): Wrong {
  if (was && !mayMake(here, me, was.for)) return 'above'
  // What somebody has done points at it, so it is taken out and not thrown away.
  if (!now) return here.all('questdone').some((one) => one.quest === was!.id) ? 'fixed' : undefined
  if (!mayMake(here, me, now.for)) return 'above'
  if (was ? was.by !== now.by || was.at !== now.at || was.from !== now.from : now.by !== me.id) return was ? 'fixed' : 'name'
  if (!now.name.trim()) return 'unfilled'
  return PERS.includes(now.per) && whole(now.need, 1, 1000) && whole(now.minutes, 1, 6000) && DAY.test(now.from) && (!now.until || (DAY.test(now.until) && now.until >= now.from)) && (now.cut === undefined || cutNamed(now.cut)) && (now.counts.by === 'eye' ? now.need <= 12 : now.counts.by === 'app' && WORKS.includes(now.counts.what) && (now.counts.within === undefined || (now.counts.what === 'answer' && whole(now.counts.within, 1, 1440)))) ? undefined : 'fixed'
}
const only = (was: object, now: object, keys: string[]) => [...new Set([...Object.keys(was), ...Object.keys(now)])].every((key) => keys.includes(key) || same((was as Record<string, unknown>)[key], (now as Record<string, unknown>)[key]))
/** The server counts once more before it believes anybody. */
export function wrongDone(here: World, me: Person, was: QuestDone | null, now: QuestDone | null, at = Date.now()): Wrong {
  if (me.agent) return 'agent'
  if (!now) return was!.who === me.id && (was!.state === 'shown' || was!.state === 'again') ? undefined : 'fixed'
  if (!was) {
    if (now.who !== me.id) return 'name'
    const quest = here.one('quest', now.quest), zone = zoneOf(here) || 'UTC'; if (!quest || quest.off) return 'gone'
    if (!plays(me) || !isFor(here, quest, me, now.on) || !picksOf(here, me.id, quest.per, now.on).some((one) => one.id === quest.id)) return 'theirs'
    if (doneBy(here, quest.id, me.id, now.round)) return 'said'
    const worth = worthOf(quest); if (now.name !== quest.name || now.points !== worth.points || !same(now.parts, worth.parts) || (now.team ?? '') !== me.team || now.seen || now.said || now.on !== dayIn(now.at, zone) || now.round !== roundOf(quest.per, now.on)) return 'fixed'
    if (quest.counts.by === 'eye') return now.state !== 'shown' ? 'own' : now.at > at + HOUR || now.at < at - 72 * HOUR || !ownFiles(here, me, now) ? 'fixed' : wellShown(quest, now.proof) ? undefined : 'unfilled'
    return now.state === 'counted' && !now.proof && standOf(here, quest, me.id, now.on).at === now.at ? undefined : 'fixed'
  }
  if (was.state === 'counted' || was.state === 'yes') return 'said'
  if (now.state === 'shown') { const quest = here.one('quest', was.quest); return was.who !== me.id ? 'theirs' : !only(was, now, ['state', 'proof', 'said', 'seen']) || now.said || now.seen || !ownFiles(here, me, now) ? 'fixed' : quest && !wellShown(quest, now.proof) ? 'unfilled' : undefined }
  if (now.state !== 'yes' && now.state !== 'again') return 'fixed'
  if (was.state !== 'shown') return 'said'
  if (!looksAfter(here, me.id, was.who) || (was.who === me.id && !isOwner(me))) return was.who === me.id ? 'own' : 'above'
  if (!only(was, now, ['state', 'said', 'seen'])) return 'fixed'
  return now.seen?.by !== me.id ? 'name' : now.state === 'again' && !now.said?.trim() ? 'unfilled' : undefined
}
/** As many to look at as were asked for, each of them a picture or a link. */
export const wellShown = (quest: Pick<Quest, 'need'>, proof: QuestProof[] | undefined) => (proof?.length ?? 0) >= quest.need && proof!.length <= 12 && proof!.every(goodProof)
export function wrongSwap(here: World, me: Person, was: QuestSwap | null, now: QuestSwap | null, at = Date.now()): Wrong {
  if (was || !now) return 'fixed'
  if (now.who !== me.id) return 'name'
  if (now.id !== swapId(now.day, me.id) || now.day !== todayFor(here, at)) return 'fixed'
  const out = picksOf(here, me.id, 'day', now.day).find((one) => one.id === now.out)
  return out && !doneBy(here, out.id, me.id, now.day) && othersOf(here, me.id, now.day).some((one) => one.id === now.in) ? undefined : 'gone'
}
export function wrongTreat(here: World, me: Person, was: Treat | null, now: Treat | null, at = Date.now()): Wrong {
  if (me.agent) return 'agent'
  if (!now) return was!.who === me.id && !was!.answer ? undefined : 'fixed'
  if (!was) {
    const game = here.one('house', 'house')?.game, item = game?.shelf?.find((one) => one.id === now.of); if (now.who !== me.id) return 'name'
    return !game?.shop || !item || item.off || leftOf(here, item) === 0 ? 'gone' : now.answer || now.used || now.points !== item.points || now.name !== item.name ? 'fixed' : toSpend(here, me.id) < item.points ? 'unfilled' : undefined
  }
  // What was given is theirs to use, once, and nobody else says when.
  if (was.answer) return !was.answer.yes || was.used ? 'said' : was.who !== me.id ? 'theirs' : only(was, now, ['used']) && whole(now.used, was.answer.at, at + HOUR) ? undefined : 'fixed'
  if (!only(was, now, ['answer']) || !now.answer) return 'fixed'
  return !looksAfter(here, me.id, was.who) ? 'above' : now.answer.by !== me.id ? 'name' : !now.answer.yes && !now.answer.words?.trim() ? 'unfilled' : undefined
}

// Whose name stands where
/** Keeps the names of others from whoever does not look after them, where the house says so. */
export const blurs = (here: World, me: Person, who: string) => !!here.one('house', 'house')?.game?.blur && who !== me.id && !looksAfter(here, me.id, who)
export const VEIL = '~'
const veils = new WeakMap<object, Map<string, string>>()
/** The same nobody each time: named after the first thing they ever did, which says nothing of who it was. */
export function veiled(here: World, who: string): string { const all = here.all('questdone'); let by = veils.get(all); if (!by) { by = new Map(); for (const one of all) { const had = by.get(one.who); if (!had || one.id < had) by.set(one.who, one.id) } veils.set(all, by) } return `${VEIL}${by.get(who) ?? ''}` }
/** One done as this person gets it: what was shown, and a "not yet", is between them and whoever looks. */
export function doneFor<T>(here: World, me: Person, one: QuestDone, some: T): T {
  if (one.who === me.id || looksAfter(here, me.id, one.who)) return some
  const { proof: _proof, said: _said, seen: _seen, ...left } = some as Partial<QuestDone>
  return (blurs(here, me, one.who) && left.who !== undefined ? { ...left, who: veiled(here, one.who) } : left) as T
}
