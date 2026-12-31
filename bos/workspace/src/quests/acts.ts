// origin: siso build. What somebody does here, as one act each: a quest made, swapped, shown, looked at; a treat asked for and given.
import type { Box } from '../base/box.ts'
import { newId, type GameRules, type Lang, type Quest, type QuestDone, type QuestProof, type Treat } from '../base/model.ts'
import { isOn } from '../own/block.ts'
import { dayIn, zoneOf } from '../base/clock.ts'
import { proofOf, spanOf, reachedNow, roundOf, swapId, todayFor, worthOf } from './quests.ts'
import type { Ready } from './ready.ts'
import type { Read } from './sentence.ts'

const say = (box: Box, en: string, vi: string) => (box.one('house', 'house')?.lang === 'vi' ? vi : en)
export const makeQuest = (box: Box, one: Omit<Read, 'guessed' | 'once' | 'nobody'> & { once?: boolean; about?: string }): Quest => {
  const from = todayFor(box), { once, name, about, per, need, counts, minutes } = one, until = once ? spanOf({ per, from }, from).to : undefined
  return box.put('quest', { id: newId(), name: name.trim(), ...(about?.trim() ? { about: about.trim() } : {}), for: one.for, per, need, counts, minutes, from, ...(until ? { until } : {}), by: box.me, at: Date.now() })
}
/** A set, for everybody or for a team. One that is there already by that name is left as it is. */
export const makeSet = (box: Box, set: Ready[], to: Quest['for']): number => box.together(() => { const had = new Set(box.all('quest').filter((one) => !one.off).map((one) => one.name)); return set.filter((one) => !had.has(one.name)).map((one) => makeQuest(box, { ...one, for: to })).length })
export const takeOut = (box: Box, one: Quest) => { if (box.all('questdone').some((each) => each.quest === one.id)) box.patch('quest', one.id, { off: Date.now() }); else box.drop('quest', one.id) }

export const swap = (box: Box, out: string, into: string) => { const day = todayFor(box); box.quietly(() => { box.put('questswap', { id: swapId(day, box.me), who: box.me, day, out, in: into, at: Date.now() }) }) }
/** A picture somebody took of it, made small and not yet sent. */
export interface Shot { id: string; blob: Blob; wide: number; high: number }
/** Shown, for somebody to look at. The second time it is the same entry with something else to look at. The pictures go up as files first: where
 *  one does not come through nothing is shown, and it can be sent again. */
export async function show(box: Box, quest: Quest, some: (Shot | QuestProof)[], was?: QuestDone) {
  const id = was?.id ?? newId(), shots = some.filter((one): one is Shot => 'blob' in one), proof = some.map((one): QuestProof => ('blob' in one ? { id: one.id, file: one.id } : one))
  if (shots.length) { if (!box.source.keepFile) throw new Error('no files here'); await Promise.all(shots.map((one) => box.source.keepFile!(one.id, one.blob))) }
  box.together(() => { for (const { id: file, blob, wide, high } of shots) box.put('file', { id: file, name: `${quest.name}.jpg`, folder: null, type: blob.type, size: blob.size, wide, high, by: box.me, at: Date.now(), of: proofOf(id) }); hand(box, quest, id, proof, was) })
}
function hand(box: Box, quest: Quest, id: string, proof: QuestProof[], was?: QuestDone) {
  if (was) { box.patch('questdone', was.id, { state: 'shown', proof, said: undefined, seen: undefined }); return }
  const at = Date.now(), on = dayIn(at, zoneOf(box) || 'UTC'), team = box.one('person', box.me)?.team
  box.put('questdone', { id, quest: quest.id, name: quest.name, who: box.me, ...(team ? { team } : {}), round: roundOf(quest.per, on), on, at, ...worthOf(quest), state: 'shown', proof })
}
/** Yes, or not yet with a word. They hear of it either way. */
export const look = (box: Box, one: QuestDone, yes: boolean, words = '') => box.together(() => {
  const at = Date.now(); box.patch('questdone', one.id, { state: yes ? 'yes' : 'again', seen: { by: box.me, at }, said: words.trim() || undefined })
  if (one.who !== box.me) box.put('notice', { id: newId(), to: one.who, by: box.me, at, words: (yes ? say(box, `said yes to “${one.name}”: +${one.points}`, `đã duyệt “${one.name}”: +${one.points}`) : say(box, `not yet on “${one.name}”: ${words.trim()}`, `“${one.name}” chưa được: ${words.trim()}`)).slice(0, 140), on: { of: 'questdone', id: one.id } })
})
/** What counted itself is written down once, and never undone by the next undo. */
export function settle(box: Box, now = Date.now()): QuestDone[] {
  const house = box.one('house', 'house'); if (!house || !isOn(house, 'quests') || !box.all('quest').length) return []
  const some = reachedNow(box, box.me, now).map((one) => ({ ...one, id: newId() })); if (some.length) box.quietly(() => { for (const one of some) box.put('questdone', one) })
  return some
}

export const setGame = (box: Box, part: Partial<GameRules>) => box.patch('house', 'house', { game: { ...box.one('house', 'house')?.game, ...part } })
export const askTreat = (box: Box, item: { id: string; name: string; points: number }) => box.put('treat', { id: newId(), who: box.me, of: item.id, name: item.name, points: item.points, at: Date.now() })
/** What was given is theirs until they used it. */
export const takeTreat = (box: Box, one: Treat) => box.patch('treat', one.id, { used: Date.now() })
export const giveTreat = (box: Box, one: Treat, yes: boolean, words = '') => box.together(() => {
  const at = Date.now(); box.patch('treat', one.id, { answer: { by: box.me, at, yes, ...(words.trim() ? { words: words.trim() } : {}) } })
  if (one.who !== box.me) box.put('notice', { id: newId(), to: one.who, by: box.me, at, words: (yes ? say(box, `gives you: ${one.name}`, `tặng bạn: ${one.name}`) : say(box, `cannot give “${one.name}” now: ${words.trim()}`, `chưa tặng được “${one.name}”: ${words.trim()}`)).slice(0, 140), on: { of: 'treat', id: one.id } })
})
export const langOf = (box: Box): Lang => box.one('house', 'house')?.lang ?? 'en'
