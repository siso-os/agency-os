// origin: siso build. The last look before anything leaves the house. Every way out asks this one: fine, a person looks first, or it does not go. It works
// without the net, says why without saying what, and lets nothing out while its own list cannot be read.
import type { Change, Guard, House, Kind, Lang, Pitch, ReachLead, SealedSort, Turn } from '../base/model.ts'
import type { World } from '../base/line.ts'
import { findPrivate, Unread, type Hit } from './private.ts'

export type Verdict = 'fine' | 'hold' | 'stop'
export type Why = SealedSort | 'card' | 'secret' | 'paper' | 'unread' | 'long'
export interface Look { verdict: Verdict; why: Why[]; /** Where it stands in the writing. */ at: { start: number; end: number; sure: boolean }[]; /** The same without it. */ better?: string; hits: Hit[] }

const NAMES: Record<Lang, Record<Why, string>> = {
  en: { street: 'street', name: 'full name', family: 'family', school: 'school', car: 'car', number: 'number', account: 'account', other: 'private word', card: 'card number', secret: 'password or code', paper: 'identity paper', unread: '', long: '' },
  vi: { street: 'địa chỉ', name: 'tên thật', family: 'gia đình', school: 'trường học', car: 'xe', number: 'số riêng', account: 'tài khoản riêng', other: 'điều riêng', card: 'số thẻ', secret: 'mật khẩu hoặc mã', paper: 'giấy tờ tuỳ thân', unread: '', long: '' },
}
export const nameOfSort = (sort: Why, lang: Lang) => NAMES[lang][sort]
const FINE: Look = { verdict: 'fine', why: [], at: [], hits: [] }, MOST = 12_000

/** Is it the number of a payment card? The last digit of one is worked out from the others. */
export function isCard(digits: string): boolean {
  if (!/^[2-6]\d{12,18}$/.test(digits)) return false
  let sum = 0; for (let n = 0; n < digits.length; n++) { const one = Number(digits[digits.length - 1 - n]) * (n % 2 ? 2 : 1); sum += one > 9 ? one - 9 : one }
  return sum % 10 === 0
}
const CARD = /(?<![\p{L}\p{N}])\d(?:[ .-]?\d){12,18}(?![\p{L}\p{N}])/gu
const SECRET = /(?:\b(?:password|passcode|pin|otp)\b|\b(?:login|verification|security|access) code\b|mật khẩu|mã otp|mã xác (?:minh|nhận)|mã đăng nhập)\s*(?:is|are|for \S+ is|của \S+ là|là|:|=|-)+\s*(?=\S*\d)\S{4,}/giu
const PAPER = /(?:\bpassport\b|\bnational insurance\b|\bdriving licen[cs]e\b|\bid card\b|hộ chiếu|căn cước|cccd|cmnd|bằng lái)[\p{L} .:#]{0,18}(?=[\p{L}\d-]*\d{4})[\p{L}\d][\p{L}\d -]{5,14}/giu
const within = (text: string, like: RegExp, why: Why, sure = true, fits = (_one: string) => true) => [...text.matchAll(like)].filter((one) => fits(one[0])).map((one) => ({ start: one.index, end: one.index + one[0].length, why, sure }))

export interface Asked { guards: Guard[]; lang?: Lang; /** What we wrote to them a moment ago, the oldest first: a number may come in three messages. */ before?: string[] }
export function lastLook(words: unknown, { guards, lang = 'en', before = [] }: Asked): Look {
  if (typeof words !== 'string') return { ...FINE, verdict: 'stop', why: ['unread'] }
  if (!words.trim()) return FINE
  if (words.length > MOST) return { ...FINE, verdict: 'stop', why: ['long'] }
  let hits: Hit[]
  try {
    hits = findPrivate(words, guards)
    if (!hits.length && before.length) { const lead = `${before.join(' ')} `; hits = findPrivate(lead + words, guards).filter((one) => one.end > lead.length && one.start < lead.length).map((one) => ({ ...one, start: 0, end: Math.min(words.length, one.end - lead.length) })) }
  } catch (error) { if (error instanceof Unread) return { ...FINE, verdict: 'stop', why: ['unread'] }; throw error }
  const at = [...hits.map((one) => ({ start: one.start, end: one.end, why: one.sort as Why, sure: one.sure })), ...within(words, CARD, 'card', true, (one) => isCard(one.replace(/\D/g, ''))), ...within(words, SECRET, 'secret', false), ...within(words, PAPER, 'paper')].sort((a, z) => a.start - z.start)
  if (!at.length) return FINE
  const better = betterOf(words, at, lang)
  return { verdict: at.some((one) => one.sure) ? 'stop' : 'hold', why: [...new Set(at.map((one) => one.why))], at: at.map(({ start, end, sure }) => ({ start, end, sure })), hits, ...(better && better !== words ? { better } : {}) }
}

const LINES: Record<Lang, { own: string; card: string; papers: string; secret: string }> = {
  en: { own: 'I keep that to myself, but tell me more about you.', card: 'Please pay on the page we sent you. A card number never belongs in a message.', papers: 'We will ask for that in a safe place, not in a message.', secret: 'You will get that another way.' },
  vi: { own: 'Chuyện đó mình giữ riêng, bạn kể thêm về bạn đi.', card: 'Bạn vui lòng thanh toán ở trang bên mình đã gửi. Đừng gửi số thẻ qua tin nhắn.', papers: 'Bên mình sẽ hỏi ở nơi an toàn, không qua tin nhắn.', secret: 'Bạn sẽ nhận được bằng cách khác.' },
}
/** What was fine stays, sentence by sentence, and in place of the rest stands something that can be sent. */
function betterOf(words: string, at: { start: number; end: number; why: Why }[], lang: Lang): string {
  const kept: string[] = []; let n = 0
  for (const one of words.match(/[^.!?\n]+[.!?]*["”']?\s*|[.!?\n]+\s*/gu) ?? []) { const from = n, end = (n += one.length); if (!at.some((each) => each.start < end && from < each.end)) kept.push(one.trim()) }
  const why = at[0]!.why, t = LINES[lang]
  return [...kept.filter(Boolean), why === 'card' ? t.card : why === 'paper' ? t.papers : why === 'secret' ? t.secret : t.own].join(' ')
}
const listed = (all: string[], lang: Lang) => (all.length > 1 ? `${all.slice(0, -1).join(', ')} ${lang === 'vi' ? 'và' : 'and'} ${all.at(-1)}` : (all[0] ?? ''))
/** One sentence of why, for whoever wrote it: what sort of thing it is, and never the thing. */
export function lookSays({ verdict, why }: Pick<Look, 'verdict' | 'why'>, lang: Lang): string {
  const vi = lang === 'vi', what = listed(why.map((one) => NAMES[lang][one]), lang)
  if (why.includes('unread')) return vi ? 'Chưa gửi: danh sách điều riêng không đọc được. Hãy báo người giữ danh sách.' : 'Not sent: the private list cannot be read. Tell whoever keeps it.'
  if (why.includes('long')) return vi ? 'Chưa gửi: bài quá dài để xem hết. Hãy gửi từng phần.' : 'Not sent: it is too long to look through. Send it in parts.'
  if (verdict === 'hold') return vi ? `Có thể có một điều riêng (${what}). Cần một người xem trước.` : `This may hold a private thing (${what}). Somebody looks at it first.`
  return vi ? `Chưa gửi: có một điều riêng (${what}).` : `Not sent: it holds a private thing (${what}).`
}

export const careOn = (house: House | undefined) => !!house?.guard?.on
/** The kinds that carry words out of the house, and the words of each: a new way out is written here, and is looked at from then on. */
export const OUT: { [K in Kind]?: (was: never, now: never) => string | undefined } = {
  turn: (was: Turn | null, now: Turn | null) => (now?.way === 'out' && (!was || was.words !== now.words) ? now.words : undefined),
  pitch: (was: Pitch | null, now: Pitch | null) => (now && now.state !== 'draft' && (was?.state === 'draft' || !was || was.words !== now.words) ? now.words : undefined),
  reach: (was: ReachLead | null, now: ReachLead | null) => now?.log.filter((one) => one.status === 'sent' && !was?.log.some((old) => old.id === one.id && old.words === one.words)).map((one) => one.words).join('\n') || undefined,
}
export const wordsOut = ({ of, was, now }: Pick<Change, 'of' | 'was' | 'now'>) => OUT[of]?.(was as never, now as never)
const LATELY = 10 * 60_000
/** Our last few lines in the same talk. */
const justSaid = (here: Pick<World, 'all'>, turn: Turn): string[] => here.all('turn').filter((one) => one.thread === turn.thread && one.way === 'out' && one.id !== turn.id && one.at > turn.at - LATELY && one.at <= turn.at).sort((a, z) => a.at - z.at).slice(-4).map((one) => one.words)
export function lookAt(here: Pick<World, 'all' | 'one'>, change: Pick<Change, 'of' | 'was' | 'now'>): Look {
  const house = here.one('house', 'house'), words = careOn(house) ? wordsOut(change) : undefined
  return words === undefined ? FINE : lastLook(words, { guards: here.all('guard'), lang: house!.lang, before: change.of === 'turn' ? justSaid(here, change.now as Turn) : [] })
}
/** What is not let out of these edits, in a sentence; and whether a person has to look at one of them first. */
export const stopped = (here: Pick<World, 'all' | 'one'>, step: Pick<Change, 'of' | 'was' | 'now'>[]): string | undefined => { const lang = here.one('house', 'house')?.lang ?? 'en'; for (const one of step) { const look = lookAt(here, one); if (look.verdict === 'stop') return lookSays(look, lang) } return undefined }
export const mustLook = (here: Pick<World, 'all' | 'one'>, step: Pick<Change, 'of' | 'was' | 'now'>[]): Look | undefined => step.map((one) => lookAt(here, one)).find((one) => one.verdict === 'hold')
