// origin: siso build. A quest out of one sentence, in either language: "everybody on nights: answer within 5 minutes, ten times, this week". It
// answers while somebody types, and says what it had to guess, so that nothing is made up behind their back.
import { fold } from '../base/fold.ts'
import type { DayPart, Department, Lang, Person, Quest, QuestCounts, QuestFor, QuestPer, QuestWork } from '../base/model.ts'
import { TAKES } from './quests.ts'

export type Guess = 'per' | 'need' | 'counts'
export interface Read { name: string; for: QuestFor; per: QuestPer; /** Only this one round: "this week". */ once: boolean; need: number; counts: QuestCounts; minutes: number; guessed: Guess[]; /** A name in it that is nobody here. */ nobody?: string }
const NUMBERS: Record<string, number> = { one: 1, once: 1, a: 1, two: 2, twice: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, fifty: 50, hundred: 100, mot: 1, hai: 2, ba: 3, bon: 4, nam: 5, sau: 6, bay: 7, tam: 8, chin: 9, muoi: 10 }
const N = `(\\d{1,3}|${Object.keys(NUMBERS).filter((one) => one !== 'a').sort((a, z) => z.length - a.length).join('|')})`
const num = (said: string | undefined) => (said === undefined ? undefined : /^\d+$/.test(said) ? Number(said) : NUMBERS[said])
/** The first that fits is taken: what is said more closely stands before what is said loosely. */
const WORK: [QuestWork | 'eye', RegExp][] = [
  ['eye', /\b(photos?|pictures?|pics?|screenshots?|links?|videos?|anh|chup|duong dan|hinh)\b/],
  ['show', /\b(shows|((hold|host|run|do|play) )(\w+ ){0,3}show|live show|buoi (dien|live|phat))\b/],
  ['eye', /\bshow\b/],
  ['known', /\b(register\w* (\w+ ){0,3}customers?|customers? from (a |our |the )?partners?|ghi nhan (\w+ ){0,3}khach|khach (tu|cua) doi tac)\b/],
  ['handover', /\b(hand.?overs?|hand (\w+ ){0,2}over|ban giao)\b/],
  ['commission', /\b(commissions?|made.to.order|custom (made|pieces?|orders?)|mon dat rieng|dat lam rieng|dat rieng)\b/],
  ['reach', /\b(first messages?|outreach|reach out|new (people|persons?|leads?|contacts?)|somebody new|someone new|tin dau tien|nguoi moi|tiep can)\b/],
  ['clean', /\b(without (a |any )?mistakes?|no mistakes?|clean days?|mistake.free|khong (co )?(loi|sai)|khong sai sot)\b/],
  ['cover', /\b(cover|covers|step in|steps in|stand in|fill in|lam thay|truc thay|thay ca)\b/],
  ['thanks', /\b(thanks?|thank you|thank yous?|cam on)\b/],
  ['answer', /\b(answers?|answering|reply|replies|respond|responses?|tra loi|phan hoi)\b/],
  ['order', /\b(pack|packs|packed|orders?|parcels?|don hang|dong goi|dong don)\b/],
  ['check', /\b(checklists?|check lists?|checks|rounds?|danh sach viec|viec dinh ky|danh sach)\b/],
  ['line', /\b(lines?|messages?|write|tin nhan|nhan tin|viet)\b/],
  ['task', /\b(tasks?|jobs?|to.?dos?|cong viec|viec)\b/],
]
const PART: [DayPart, RegExp][] = [['night', /\b(on |the )?(nights?( shift)?)\b|\bca (dem|khuya)\b/], ['evening', /\b(on |the )?(evenings?( shift)?|late shift)\b|\bca (toi|chieu)\b/], ['morning', /\b(on |the )?(mornings?( shift)?|early shift)\b|\bca sang\b/]]
const PER: [QuestPer, boolean, RegExp][] = [
  ['day', true, /\b(today|hom nay)\b/], ['week', true, /\b(this week|by friday|tuan nay)\b/], ['month', true, /\b(this month|thang nay)\b/],
  ['day', false, /\b(every day|each day|a day|per day|daily|moi ngay|hang ngay|mot ngay)\b/], ['week', false, /\b(every week|each week|a week|per week|weekly|moi tuan|hang tuan|mot tuan)\b/], ['month', false, /\b(every month|each month|a month|per month|monthly|moi thang|hang thang|mot thang)\b/],
  ['once', false, /\b(just once|one time only|chi mot lan)\b/],
]
const SAYS: Record<QuestWork, [en: [one: string, many: string], vi: string]> = {
  task: [['Finish a task', 'Finish {n} tasks'], 'Xong {n} việc'], check: [['Finish a checklist', 'Finish {n} checklists'], 'Xong {n} danh sách việc'], answer: [['Answer a customer', 'Answer {n} customers'], 'Trả lời {n} khách'], line: [['Write to a customer', 'Write {n} messages to customers'], 'Viết {n} tin cho khách'],
  order: [['Pack an order', 'Pack {n} orders'], 'Đóng gói {n} đơn'], cover: [['Step in for somebody', 'Step in for somebody {n} times'], 'Làm thay đồng nghiệp {n} lần'], thanks: [['Say thank you to somebody', 'Say thank you {n} times'], 'Nói cảm ơn {n} lần'], clean: [['A day without a mistake', '{n} days without a mistake'], '{n} ngày không sai sót'],
  show: [['Hold a show', 'Hold {n} shows'], 'Diễn {n} buổi diễn'], reach: [['Write to somebody new', 'Write to {n} new people'], 'Nhắn tin đầu tiên cho {n} người mới'], known: [['Register a customer from a partner', 'Register {n} customers from partners'], 'Ghi nhận {n} khách từ đối tác'],
  handover: [['Hand over a shift', 'Hand over {n} shifts'], 'Bàn giao {n} ca'], commission: [['Finish a made-to-order piece', 'Finish {n} made-to-order pieces'], 'Làm xong {n} món đặt riêng'],
}
/** What a quest that counts itself is called. */
export function nameFor(counts: QuestCounts, need: number, lang: Lang): string {
  if (counts.by === 'eye') return ''
  const [en, vi] = SAYS[counts.what], within = counts.within ? (lang === 'vi' ? ` trong ${counts.within} phút` : ` within ${counts.within} minute${counts.within === 1 ? '' : 's'}`) : ''
  return (lang === 'vi' ? vi : need === 1 ? en[0] : en[1]).replace('{n}', String(need)) + within
}
export const takesFor = (counts: QuestCounts, need: number) => need * TAKES[counts.by === 'eye' ? 'eye' : counts.what]
const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1)

export function read(said: string, here: { teams: readonly string[]; depts?: readonly Pick<Department, 'id' | 'name'>[]; people: readonly Pick<Person, 'id' | 'name' | 'agent' | 'left'>[] }, lang: Lang): Read | null {
  const plain = fold(said).replace(/\s+/g, ' ').trim(); if (plain.length < 4) return null
  let rest = plain; const guessed: Guess[] = [], take = (re: RegExp) => { const had = re.exec(rest); if (had) rest = `${rest.slice(0, had.index)} ${rest.slice(had.index + had[0].length)}`; return had }
  const has = (name: string) => new RegExp(`(^|[^\\p{L}\\p{N}])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'u')
  // How fast comes before how many: both are numbers.
  const quick = take(new RegExp(`\\b(?:within|in under|under|in|trong(?: vong)?|duoi)\\s+${N}\\s*(minutes?|mins?|hours?|phut|gio)\\b`)), within = quick ? num(quick[1])! * (/^(hour|gio)/.test(quick[2]!) ? 60 : 1) : undefined
  // A department goes before a team of the same name; the longest name first.
  const longest = [...(here.depts ?? []), ...here.teams.map((name) => ({ id: '', name }))].sort((a, z) => z.name.length - a.name.length || Number(!a.id) - Number(!z.id)).find(({ name }) => name.trim() && take(has(fold(name)))), dept = longest?.id, team = longest && !dept ? longest.name : undefined, part = PART.find(([, re]) => take(re))?.[0]
  const some = here.people.filter((one) => !one.agent && !one.left), who = some.filter((one) => { const first = fold(one.name.split(' ')[0] ?? ''); return first.length > 1 && !(first in NUMBERS) && has(first).test(rest) })
  for (const one of who) take(has(fold(one.name))) ?? take(has(fold(one.name.split(' ')[0]!)))
  take(/\b(everybody|everyone|all of us|the whole team|whoever is|moi nguoi|ca doi|tat ca)\b/)
  const often = PER.find(([, , re]) => take(re)), per = often?.[0] ?? 'week'; if (!often) guessed.push('per')
  const work = WORK.find(([, re]) => re.test(rest))?.[0], times = take(new RegExp(`\\b${N}\\s*(?:times|x|lan)\\b`)) ?? take(/\b(once|twice)\b/) ?? take(new RegExp(`\\b${N}\\b`)), n = num(times?.[1])
  if (n === undefined) guessed.push('need')
  const fast = within !== undefined && (work === 'answer' || work === 'line' || work === undefined), counts: QuestCounts = fast ? { by: 'app', what: 'answer', within } : !work || work === 'eye' ? { by: 'eye' } : { by: 'app', what: work }
  if (!work && !fast) guessed.push('counts')
  const need = Math.min(counts.by === 'eye' ? 12 : 1000, Math.max(1, n ?? 1)), after = said.includes(':') ? said.slice(said.indexOf(':') + 1) : said
  return { name: nameFor(counts, need, lang) || capital(after.trim().replace(/[.,;\s]+$/, '')), for: { ...(dept ? { dept } : {}), ...(team ? { team } : {}), ...(part ? { part } : {}), ...(who.length ? { who: who.map((one) => one.id) } : {}) }, per, once: !!often?.[1], need, counts, minutes: takesFor(counts, need), guessed }
}
