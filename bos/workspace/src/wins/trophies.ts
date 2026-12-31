// origin: siso build. The trophies of a person, counted from real rows and nothing else: twelve things, four levels each. A trophy says the
// day its last needed row was made, so it is the same date for everybody and on every machine. None is for long days, late evenings or
// being here every day: one is for taking your rest. A page a house has out has no trophy.
import { addDays } from '@siso-blocks/bos'
import type { ClaySpotName } from '@siso-blocks/bos/scenery'
import type { World } from '../base/line.ts'
import type { Lang, Person } from '../base/model.ts'
import { dayIn, wall, zoneOf } from '../base/clock.ts'
import { isOn } from '../own/block.ts'
import { deedsOf } from '../quests/measures.ts'
import { todayOf } from './road.ts'
import { plays, rhythmOf, workOf } from './work.ts'

export const FINISHES = ['bronze', 'silver', 'gold', 'brand'] as const
export type Finish = (typeof FINISHES)[number]
export interface TrophyKind {
  id: string; art: ClaySpotName; needs: readonly [number, number, number, number]
  /** Its name; what it is for with {n} in it; one dry line. English, then Vietnamese. */
  name: readonly [string, string]; why: readonly [string, string]; dry: readonly [string, string]
  /** Of a page: with that page out, it is not there. */ page?: string
}
export const TROPHIES: readonly TrophyKind[] = [
  { id: 'finish', art: 'trophy-cup', needs: [1, 25, 100, 500], name: ['Finisher', 'Người về đích'], why: ['{n} things finished', 'Xong {n} việc'], dry: ['Moved out of To do. A rare sighting.', 'Rời khỏi mục Cần làm. Hiếm lắm đấy.'] },
  { id: 'steady', art: 'flame', needs: [2, 6, 13, 26], name: ['Steady rhythm', 'Nhịp đều'], why: ['{n} good weeks in a row', '{n} tuần tốt liên tiếp'], dry: ['Boringly reliable. Our favourite kind.', 'Đều đến phát chán. Đúng kiểu ta thích.'] },
  { id: 'lists', art: 'target', needs: [5, 25, 100, 250], page: 'checks', name: ['On the dot', 'Đúng giờ'], why: ['{n} checklists done on time', '{n} danh sách xong đúng giờ'], dry: ['Every box ticked before the coffee went cold.', 'Tích đủ ô trước khi cà phê nguội.'] },
  { id: 'quick', art: 'rocket', needs: [10, 50, 200, 500], page: 'inbox', name: ['Quick reply', 'Trả lời nhanh'], why: ['{n} customers answered within the hour', 'Trả lời {n} khách trong vòng một giờ'], dry: ['Answered before they wrote the follow-up.', 'Trả lời trước khi khách kịp nhắc.'] },
  { id: 'voice', art: 'headset', needs: [25, 100, 250, 1000], page: 'inbox', name: ['Voice of the house', 'Tiếng nói của nhà'], why: ['{n} customers answered', 'Trả lời {n} khách'], dry: ['Customers think you live here.', 'Khách tưởng bạn sống ở đây.'] },
  { id: 'packed', art: 'parcel', needs: [10, 50, 200, 500], page: 'orders', name: ['Packed right', 'Gói chuẩn'], why: ['{n} orders packed, none came back', 'Gói {n} đơn, không đơn nào bị trả'], dry: ['Went out once. Came back never.', 'Đi một lần. Không quay lại.'] },
  { id: 'cover', art: 'star-medal', needs: [1, 3, 8, 20], page: 'rota', name: ['Stepped in', 'Đứng ra thay'], why: ['{n} shifts taken for somebody else', 'Làm thay {n} ca'], dry: ['Took the shift. Skipped the speech.', 'Nhận ca. Không kể công.'] },
  { id: 'thanks', art: 'gift', needs: [1, 5, 20, 50], page: 'wins', name: ['Good colleague', 'Đồng nghiệp tốt'], why: ['{n} thank-yous said', 'Nói {n} lời cảm ơn'], dry: ['Noticed what somebody else did.', 'Để ý điều người khác đã làm.'] },
  { id: 'thanked', art: 'five-stars', needs: [1, 5, 15, 40], page: 'wins', name: ['Well remembered', 'Được nhớ đến'], why: ['Thanked {n} times', 'Được cảm ơn {n} lần'], dry: ['People do notice, it turns out.', 'Hoá ra mọi người có để ý.'] },
  { id: 'wrote', art: 'stacked-books', needs: [1, 5, 15, 40], page: 'docs', name: ['Wrote it down', 'Ghi lại rồi'], why: ['{n} pages written for the others', 'Viết {n} trang cho mọi người'], dry: ['Now the next person need not guess.', 'Người sau khỏi phải đoán.'] },
  { id: 'rest', art: 'rest-moon', needs: [1, 2, 4, 8], page: 'time', name: ['Took your rest', 'Nghỉ cho đáng'], why: ['{n} real breaks, three days or more', '{n} kỳ nghỉ thật, từ ba ngày'], dry: ['Properly away. The building did not fall over.', 'Nghỉ hẳn. Nhà vẫn đứng vững.'] },
  { id: 'years', art: 'laurel', needs: [3, 12, 24, 60], name: ['Still here', 'Vẫn ở đây'], why: ['{n} months with us', 'Cùng nhau {n} tháng'], dry: ['You know where everything is by now.', 'Giờ thì bạn biết mọi thứ nằm đâu rồi.'] },
]
/** One level of one trophy. `at`: the day it was earned. `have` of `need` when it is not theirs yet. */
export interface Trophy { id: string; kind: TrophyKind; level: 1 | 2 | 3 | 4; finish: Finish; need: number; have: number; at?: string }
export const trophyId = (kind: string, level: number) => `${kind}-${level}`
export const saysOf = (one: Trophy, lang: Lang) => { const n = lang === 'vi' ? 1 : 0; return { name: one.kind.name[n], why: one.kind.why[n].replace('{n}', String(one.need)), dry: one.kind.dry[n] } }

/** The day of every row that counts, oldest first, for each kind and person. Worked out once while the rows and the day stay the same: a rest is over the morning after. */
const kept = new WeakMap<object, { today: string; of: unknown[]; is: Map<string, Map<string, string[]>> }>()
const LISTS = ['row', 'round', 'turn', 'duty', 'thanks', 'table', 'order', 'list', 'doc', 'leave'] as const
function daysOf(here: World, today: string): Map<string, Map<string, string[]>> {
  const of = LISTS.map((one) => here.all(one)), had = kept.get(here); if (had?.today === today && had.of.every((one, n) => one === of[n])) return had.is
  const zone = zoneOf(here) || 'UTC', is = new Map<string, Map<string, string[]>>()
  const put = (kind: string, who: string | undefined, day: string) => { if (!who) return; const some = is.get(kind) ?? new Map<string, string[]>(); is.set(kind, some); const days = some.get(who); if (days) days.push(day); else some.set(who, [day]) }
  for (const one of workOf(here)) { const kind = one.rule === 'finish' ? 'finish' : one.rule === 'cover' ? 'cover' : one.rule === 'thanks' ? 'thanks' : one.rule === 'thanked' ? 'thanked' : undefined; if (kind) put(kind, one.who, dayIn(Date.parse(one.at), zone)) }
  for (const one of here.all('round')) { const by = one.done && one.by ? here.one('list', one.list) : undefined; if (by && by.only === undefined && new Date(wall(one.done!, zone)).toISOString().slice(0, 16) <= `${one.day}T${by.time ?? '23:59'}`) put('lists', one.by, one.day) }
  for (const one of deedsOf(here, 'answer')) { const day = dayIn(one.at, zone); put('voice', one.who, day); if ((one.took ?? Infinity) <= 60) put('quick', one.who, day) }
  const back = new Set(here.all('order').filter((one) => one.back?.length).map((one) => (one.steps.find((step) => step.to === 'ready') ?? one.steps.find((step) => step.to === 'over'))?.at))
  for (const one of deedsOf(here, 'order')) if (!back.has(one.at)) put('packed', one.who, dayIn(one.at, zone))
  for (const one of here.all('doc')) if (!one.bin && !one.only) put('wrote', one.by, dayIn(one.made, zone))
  for (const one of here.all('leave')) if (one.state === 'yes' && one.kind !== 'sick' && one.until < today && addDays(one.from, 2) <= one.until) put('rest', one.who, one.until)
  for (const some of is.values()) for (const days of some.values()) days.sort()
  kept.set(here, { today, of, is }); return is
}
const later = (day: string, months: number) => { const at = new Date(`${day}T00:00:00Z`), n = at.getUTCDate(); at.setUTCDate(1); at.setUTCMonth(at.getUTCMonth() + months); at.setUTCDate(Math.min(n, new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + 1, 0)).getUTCDate())); return at.toISOString().slice(0, 10) }

/** Every level of every trophy for one person. What they were told of once stays theirs, whatever became of the rows. */
export function trophiesOf(here: World, person: Person, now = Date.now()): Trophy[] {
  if (!plays(person)) return []
  const house = here.one('house', 'house'), today = todayOf(here, now), out: Trophy[] = []
  for (const kind of TROPHIES) {
    if (kind.page && house && !isOn(house, kind.page)) continue
    let have = 0, dayAt: (need: number) => string | undefined
    if (kind.id === 'steady') {
      const { weeks, best } = rhythmOf(here, person.id, now); have = best
      dayAt = (need) => { let run = 0; for (const one of weeks) { run = one.state === 'kept' ? run + 1 : one.state === 'fresh' ? 0 : run; if (one.state === 'kept' && run >= need) return one.days.at(-1) ?? one.start } return undefined }
    } else if (kind.id === 'years') {
      const { since } = person; if (!since) continue
      const from = since.length === 7 ? `${since}-01` : since; while (have < 600 && later(from, have + 1) <= today) have++
      dayAt = (need) => (have >= need ? later(from, need) : undefined)
    } else { const days = daysOf(here, today).get(kind.id)?.get(person.id) ?? []; have = days.length; dayAt = (need) => days[need - 1] }
    kind.needs.forEach((need, n) => { const level = (n + 1) as Trophy['level'], at = person.wins?.[trophyId(kind.id, level)] ?? dayAt(need); out.push({ id: trophyId(kind.id, level), kind, level, finish: FINISHES[n]!, need, have: Math.min(have, need), ...(at ? { at } : {}) }) })
  }
  return out
}
/** What stands in the cabinet: of each kind the highest one, the newest first. */
export const standing = (all: readonly Trophy[]) => { const top = new Map<string, Trophy>(); for (const one of all) if (one.at) top.set(one.kind.id, one); return [...top.values()].sort((a, z) => (a.at! < z.at! ? 1 : a.at! > z.at! ? -1 : z.level - a.level)) }
/** The next of each kind, the nearest first. */
export const coming = (all: readonly Trophy[]) => { const next = new Map<string, Trophy>(); for (const one of all) if (!one.at && !next.has(one.kind.id)) next.set(one.kind.id, one); return [...next.values()].sort((a, z) => z.have / z.need - a.have / a.need) }
