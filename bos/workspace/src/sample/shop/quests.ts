// origin: siso build. What the shop plays: a few quests for the counter, the back store and the office, what came of them in eight weeks, some to look at, and a
// shelf of small rewards. What the app counts by itself is worked out here from the shop's own orders, checks and thank-yous, by the rule the page counts with.
import { addDays, weekday } from '@siso-blocks/bos'
import type { Held, House, Kept, Lang, Person, Quest, QuestDone, QuestWork, Treat } from '../../base/model.ts'
import { worldOf } from '../../base/browser.ts'
import { dayIn, zoneOf } from '../../base/clock.ts'
import { deedsOf } from '../../quests/measures.ts'
import type { Cut } from '@siso-blocks/bos/papercut/cuts'
import { isFor, proofOf, roundOf, worthOf } from '../../quests/quests.ts'
import { nameFor, takesFor } from '../../quests/sentence.ts'
import { say, type Both } from './words.ts'
import { midnight } from './year.ts'

const MINUTE = 60_000, HOUR = 60 * MINUTE, WEEKS = 8
/** Who shows what they did, and how often in ten of the days they could: nobody the same. */
const SHOWS: Record<string, number> = { nora: 7, petra: 5, owen: 3, bram: 4, suki: 8, lena: 7, tomas: 4, ayla: 6, duc: 5, finn: 4, rosa: 6, kofi: 3, mai: 5, idris: 5 }
/** The small things on the shelf: what they cost, and how many there are. */
const SHELF: [id: string, icon: string, name: Both, points: number, left?: number][] = [
  ['early', 'Clock', ['Leave an hour early', 'Về sớm một tiếng'], 120], ['music', 'Music', ['Pick the music for a day', 'Chọn nhạc cho cả ngày'], 40], ['lunch', 'Utensils', ['Lunch on the house', 'Bữa trưa tiệm mời'], 180],
  ['pick', 'Gift', ['First pick of the new cushions', 'Chọn trước gối mới về'], 450, 1], ['dog', 'Smile', ['Bring your dog for a day', 'Dắt chó đi làm một ngày'], 60], ['coffee', 'Coffee', ['Nora makes your coffee for a week', 'Nora pha cà phê cho bạn một tuần'], 90],
]
/** From 0 to 9, out of some words: the same mix every time the shop is opened. */
const mix = (words: string) => { let n = 2166136261; for (let at = 0; at < words.length; at += 1) n = Math.imul(n ^ words.charCodeAt(at), 16777619); return (n >>> 0) % 10 }

export function questsOf(held: Held, now: number, lang: Lang): Pick<Held, 'house' | 'quest' | 'questdone' | 'treat' | 'file'> {
  const here = worldOf(held), house = held.house![0]!, people = held.person ?? [], zone = zoneOf(here) || 'UTC', t = (one: Both) => say(lang, one), today = dayIn(now, zone), from = addDays(today, -7 * WEEKS)
  const at = (back: number, hour: number, minute = 0) => Math.min(now - 12 * MINUTE, midnight(now, back) + hour * HOUR + minute * MINUTE), teamOf = (id: string) => people.find((one) => one.id === id)!.team, made = { by: 'nora', at: at(-7 * WEEKS, 8), from }
  const counted = (id: string, per: Quest['per'], need: number, what: QuestWork, to: Quest['for'] = {}, within?: number): Quest => { const counts = { by: 'app' as const, what, ...(within ? { within } : {}) }; return { ...made, id: `sq-${id}`, name: nameFor(counts, need, lang), for: to, per, need, counts, minutes: takesFor(counts, need) } }
  const looked = (id: string, cut: Cut, per: Quest['per'], minutes: number, name: Both, about: Both, to: Quest['for'] = {}): Quest => ({ ...made, id: `sq-${id}`, name: t(name), about: t(about), for: to, per, need: 1, counts: { by: 'eye' }, cut, minutes })
  const shops = { team: teamOf('lena') }, back = { team: teamOf('finn') }, office = { team: teamOf('nora') }, online = { team: teamOf('suki') }
  const quest: Quest[] = [
    counted('thanks', 'day', 1, 'thanks'), counted('tills', 'day', 3, 'order', shops), counted('open', 'day', 1, 'check', shops), counted('parcels', 'day', 2, 'order', back), counted('store', 'day', 1, 'check', back), counted('answers', 'day', 1, 'answer', online, 30),
    looked('photo', 'camera', 'day', 15, ['Take one photo that makes you want to sit down', 'Chụp một ảnh khiến ai cũng muốn ngồi xuống'], ['One picture for the web shop.', 'Một ảnh cho cửa hàng trên web.'], online),
    looked('shelf', 'shelf', 'day', 10, ['Look at one shelf the way a customer does', 'Nhìn một kệ hàng như khách nhìn'], ['Stand at the door first. Then say what you moved.', 'Đứng ở cửa trước. Rồi nói bạn đã dời món gì.'], office),
    looked('ring', 'phone', 'day', 10, ['Ring one customer, just to ask how it was', 'Gọi một khách, chỉ để hỏi thăm'], ['One line of what they said.', 'Một câu khách đã nói.'], office),
    counted('clean', 'week', 4, 'clean'), counted('busy', 'week', 20, 'order', shops), looked('corner', 'chair', 'week', 30, ['Make one corner worth a photo', 'Bày một góc đáng chụp ảnh'], ['A picture of before and after.', 'Một ảnh trước và một ảnh sau.']),
    looked('teach', 'lamp', 'month', 60, ['Teach somebody one thing', 'Chỉ cho đồng nghiệp một điều'], ['Say whom, and what they can do now.', 'Nói bạn chỉ ai và giờ họ làm được gì.']), looked('maker', 'vase', 'month', 40, ['Learn the story of one maker', 'Tìm hiểu câu chuyện của một thợ'], ['Three lines you could tell at the counter.', 'Ba câu bạn có thể kể ở quầy.']),
  ]
  const by = (id: string) => quest.find((one) => one.id === `sq-${id}`)!, playing = people.filter((one) => !one.agent && !one.left && one.access !== 'guest'), whose = new Map(quest.map((one) => [one.id, new Set(playing.filter((each) => isFor(here, one, each, today)).map((each) => each.id))]))
  const questdone: QuestDone[] = [], had = new Set<string>()
  const done = (who: Person, one: Quest, when: number, part: Partial<QuestDone> = {}) => {
    const on = dayIn(when, zone), round = roundOf(one.per, on), key = `${one.id} ${who.id} ${round}`; if (had.has(key) || on < from || !whose.get(one.id)!.has(who.id)) return
    had.add(key); questdone.push({ id: `sq-done ${key}`, quest: one.id, name: one.name, who: who.id, ...(who.team ? { team: who.team } : {}), round, on, at: when, ...worthOf(one), state: 'counted', ...part })
  }
  // What the app counts: the moment the last one of a round was reached, out of what is in the shop's own books.
  for (const one of quest) {
    if (one.counts.by !== 'app') continue
    const { what, within } = one.counts, many = new Map<string, number>()
    for (const deed of deedsOf(here, what)) {
      if (deed.at > now || (within !== undefined && (deed.took ?? Infinity) > within)) continue
      const day = dayIn(deed.at, zone); if (day < from) continue
      const key = `${deed.who} ${roundOf(one.per, day)}`, n = (many.get(key) ?? 0) + 1; many.set(key, n); if (n !== one.need) continue
      const who = playing.find((each) => each.id === deed.who); if (who) done(who, one, deed.at)
    }
  }
  // What somebody showed, and whoever answers for them looked at.
  const yes = (who: Person, when: number): Partial<QuestDone> => ({ state: 'yes', seen: { by: who.boss ?? who.id, at: Math.min(now - MINUTE, when + HOUR) } })
  for (const who of playing) for (let day = -7 * WEEKS + 1; day < 0; day += 1) {
    const on = addDays(today, day), often = SHOWS[who.id] ?? 0; if (weekday(on) === 7) continue
    for (const one of quest) {
      if (one.counts.by !== 'eye' || mix(`${on} ${who.id} ${one.id}`) >= often) continue
      if (one.per === 'week' && weekday(on) !== 4) continue
      if (one.per === 'month' && (weekday(on) !== 2 || mix(`${one.id} ${on} ${who.id}`) > 3)) continue
      const when = at(day, 11 + (mix(`${who.id} ${on}`) % 6), 7 * (mix(on) % 8)); done(who, one, when, yes(who, when))
    }
  }
  const person = (id: string) => playing.find((one) => one.id === id)!
  // The owner has one of today's three left, so that one thank-you finishes the day.
  const early = at(0, 9, 10); if (dayIn(early, zone) === today) for (const [id, when] of [['shelf', early - 25 * MINUTE], ['ring', early]] as const) done(person('nora'), by(id), when, yes(person('nora'), when))
  // Three pictures wait for a yes: rooms out of the shop's own shelves.
  const shots = (held.row ?? []).flatMap((one) => [one.values.picture ?? []].flat().slice(0, 1).filter((each): each is string => typeof each === 'string' && !!each)), file: Kept[] = []
  const shows = (id: string, quest: string, when: number, pick: number) => {
    const who = person(id), one = by(quest), day = dayIn(when, zone), key = `${one.id} ${id} ${roundOf(one.per, day)}`, had = questdone.findIndex((each) => each.id === `sq-done ${key}`), url = shots[pick % Math.max(1, shots.length)]
    if (had >= 0) questdone.splice(had, 1)
    if (url) file.push({ id: `sq-shot-${id}`, name: `${quest}.webp`, folder: null, type: 'image/webp', size: 48_000, wide: 800, high: 800, by: id, at: when, of: proofOf(`sq-done ${key}`), url })
    questdone.push({ id: `sq-done ${key}`, quest: one.id, name: one.name, who: id, team: who.team, round: roundOf(one.per, day), on: day, at: when, ...worthOf(one), state: 'shown', proof: [url ? { id: 'one', file: `sq-shot-${id}` } : { id: 'one', link: 'https://hearthandloam.example/corner' }] })
  }
  shows('suki', 'photo', at(0, 8, 50), 5); shows('lena', 'corner', at(-1, 17, 20), 21); shows('rosa', 'corner', at(-1, 16, 5), 34)
  const shelf = SHELF.map(([id, icon, name, points, left]) => ({ id, icon, name: t(name), points, ...(left === undefined ? {} : { left }) })), of = (id: string) => { const one = shelf.find((each) => each.id === id)!; return { of: id, name: one.name, points: one.points } }
  const treat: Treat[] = [
    { id: 'sq-treat-1', who: 'lena', ...of('early'), at: at(-1, 17, 40) }, { id: 'sq-treat-2', who: 'duc', ...of('dog'), at: at(-1, 12, 10) },
    { id: 'sq-treat-3', who: 'tomas', ...of('music'), at: at(-6, 10), answer: { by: 'idris', at: at(-6, 11), yes: true }, used: at(-5, 9) }, { id: 'sq-treat-4', who: 'rosa', ...of('coffee'), at: at(-9, 15), answer: { by: 'mai', at: at(-9, 16), yes: true }, used: at(-7, 8) },
    { id: 'sq-treat-5', who: 'nora', ...of('music'), at: at(-3, 10), answer: { by: 'nora', at: at(-3, 10, 5), yes: true } },
  ]
  return { house: [{ ...house, game: { by: 'points', shop: true, shelf } } as House], quest, questdone, treat, file }
}
