// origin: siso build. What this person has reached since they were last told: a badge by what they just did, a week that is
// done, a step on the road when its day comes. It is written on them as soon as it is shown, so no other window says it again.
import { useEffect, useState } from 'react'
import { dayGap, type LadderState } from '@siso-blocks/bos'
import { useBox, type Box } from '../base/box.ts'
import type { QuestDone } from '../base/model.ts'
import { isOn } from '../own/block.ts'
import { settle } from '../quests/acts.ts'
import { isDone, picksOf, doneBy } from '../quests/quests.ts'
import { todayOf, walkerOf, walks } from './road.ts'
import { trophiesOf, type Trophy } from './trophies.ts'
import { plays, rhythmOf } from './work.ts'

export type News = { is: 'trophy'; trophy: Trophy } | { is: 'step'; step: LadderState } | { is: 'week'; /** Weeks done in a row, this one too. */ run: number } | { is: 'quest'; done: QuestDone; /** It was the last of today's: how many there were, and what they gave together. */ all?: { many: number; points: number } }
/** Told long after the day it is no news: whoever was away a month still hears of a step, and a trophy is said within a day. */
const LATE = { step: 30, trophy: 1 }
export function newsFor(box: Box, now = Date.now()): { all: Record<string, string>; news: News[] } {
  const me = box.one('person', box.me); if (!me || me.agent || me.access === 'guest') return { all: {}, news: [] }
  const today = todayOf(box, now), told = me.wins, all: Record<string, string> = {}, news: News[] = []
  if (walks(me)) for (const step of walkerOf(box, me, now).ladder.steps) if (step.state === 'reached' && !told?.[step.id]) { all[step.id] = step.on; if (told && dayGap(step.on, today) <= LATE.step) news.push({ is: 'step', step }) }
  const is = plays(me), won = new Map<string, Trophy>()
  if (is) for (const one of trophiesOf(box, me, now)) if (one.at && !told?.[one.id]) { all[one.id] = one.at; if (told && dayGap(one.at, today) <= LATE.trophy) won.set(one.kind.id, one) }
  // Two levels in one go are one piece of news: the higher one.
  for (const trophy of won.values()) news.push({ is: 'trophy', trophy })
  // Only this week's is kept on them, so nothing piles up.
  const rhythm = is ? rhythmOf(box, me.id, now) : undefined; if (rhythm?.now.state === 'kept' && rhythm.now.days.length && told?.week !== rhythm.now.start) { all.week = rhythm.now.start; if (told) news.push({ is: 'week', run: rhythm.run }) }
  return { all, news }
}
/** What has just counted itself, said in one go. All of today is said once, whichever window hears it first, and also when the last of it was a yes. */
export function questNews(box: Box): News[] {
  const [first] = settle(box).reverse(), day = todayOf(box), told = box.one('person', box.me)?.wins
  const house = box.one('house', 'house'), picks = house && isOn(house, 'quests') && plays(box.one('person', box.me)) ? picksOf(box, box.me, 'day', day) : [], today = picks.map((one) => doneBy(box, one.id, box.me, day)).filter((one): one is QuestDone => isDone(one)), whole = picks.length > 0 && today.length === picks.length && (first?.round === day || !!told) && told?.day !== day
  if (whole) return [{ is: 'quest', done: first ?? today.at(-1)!, all: { many: today.length, points: today.reduce((n, one) => n + one.points, 0) } }]
  return first?.on === day ? [{ is: 'quest', done: first }] : []
}
const REST = 700, STAYS = 9_000, BRIEF = 5_000
export function useWins(): [News[], () => void] {
  const box = useBox(), [news, setNews] = useState<News[]>([])
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    // What was done is counted from the orders and the bills as well. The box tells when they are here, and this looks again.
    const look = () => { if (box.still || box.demo || box.away()) return; const quests = questNews(box); if (quests.length) setNews((was) => [...was, ...quests]); const { all, news } = newsFor(box); if (quests.some((one) => one.is === 'quest' && one.all)) all.day = todayOf(box)
      const had = box.one('person', box.me); if (!had || (had.wins && !Object.keys(all).length)) return; box.quietly(() => { box.patch('person', box.me, { wins: { ...had.wins, ...all } }) }); if (news.length) setNews((was) => [...was, ...news]) }
    const soon = () => { clearTimeout(timer); timer = setTimeout(look, REST) }, stop = box.subscribe(soon); soon()
    return () => { clearTimeout(timer); stop() }
  }, [box])
  const first = news[0]
  // A quest, a trophy and a week go by themselves. What somebody gets for a year stays until they have read it.
  useEffect(() => { if (!first || first.is === 'step') return; const timer = setTimeout(() => { setNews((was) => was.slice(1)) }, first.is === 'quest' && !first.all ? BRIEF : STAYS); return () => { clearTimeout(timer) } }, [first])
  return [news, () => { setNews((was) => was.slice(1)) }]
}
