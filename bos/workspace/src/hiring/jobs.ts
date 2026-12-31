// origin: siso build. The rules of hiring, the same on the page and on the server: which job may be open, where somebody stands, how long it takes, and what is said to them.
import { minorDigits } from '@siso-blocks/bos'
import { dateFormat, intlLocale, numberFormat } from '@siso-blocks/ui'
import type { Box } from '../base/box.ts'
import { fold } from '../base/fold.ts'
import { isOwner, type World } from '../base/line.ts'
import { newId, type House, type Lang, type Person } from '../base/model.ts'
import { gapsIn, textOf } from '../docs/door.ts'
import { calledBy } from '../inbox/threads.ts'
import { slugOf } from '../shop/goods.ts'
import type { Hopeful, HopefulLetter, JobAsk, JobStep, LetterIs, Opening, PayPer, WorkAs } from './kinds.ts'

type Two = readonly [en: string, vi: string]
export const say = (two: Two, lang: Lang) => two[lang === 'vi' ? 1 : 0]
/** Where the open jobs stand on the web. */
export const JOBS = '/jobs'
const DAY = 86_400_000
/** Words of ours in an address, and what a file is called there. */
const OURS = new Set(['en', 'vi', 'map', 'sent'])
export const isSlug = (slug: string) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) && slug.length <= 80 && !OURS.has(slug)
export function freeSlug(title: string, all: readonly Pick<Opening, 'id' | 'slug'>[], id = ''): string {
  const begun = slugOf(title).slice(0, 70).replace(/-+$/, '') || 'job', taken = new Set(all.filter((one) => one.id !== id).map((one) => one.slug))
  for (let n = 1; ; n += 1) { const slug = n === 1 ? begun : `${begun}-${n}`; if (isSlug(slug) && !taken.has(slug)) return slug }
}
export const hrefOf = (house: Pick<House, 'lang'>, lang: Lang, slug = '') => [JOBS, lang === house.lang ? '' : lang, slug].filter(Boolean).join('/') + (slug ? '' : '/')

export const WORK_SAID: Record<WorkAs, Two> = { full: ['Full time', 'Toàn thời gian'], part: ['Part time', 'Bán thời gian'], hours: ['By the hour', 'Theo giờ'], free: ['Freelance', 'Cộng tác viên'], learn: ['Apprentice or intern', 'Học việc hoặc thực tập'] }
export const PER_SAID: Record<PayPer, Two> = { hour: ['an hour', 'một giờ'], month: ['a month', 'một tháng'], year: ['a year', 'một năm'] }
export const usualSteps = (lang: Lang): JobStep[] => ([['new', ['New', 'Mới']], ['talk', ['First talk', 'Trao đổi đầu tiên']], ['meet', ['Meets us', 'Gặp mặt']], ['try', ['Trial day', 'Làm thử']], ['offer', ['Offer', 'Đề nghị nhận việc']]] as const).map(([id, name]) => ({ id, name: say(name, lang) }))
export const usualAsks = (lang: Lang): JobAsk[] => [{ id: 'when', words: say(['When could you start?', 'Khi nào bạn có thể bắt đầu?'], lang), as: 'line' }]

const cash = (cents: number, currency: string, lang: Lang) => { const digits = minorDigits(currency), sum = cents / 10 ** digits; return numberFormat(intlLocale(lang), { style: 'currency', currency, currencyDisplay: 'narrowSymbol', minimumFractionDigits: Number.isInteger(sum) ? 0 : digits, maximumFractionDigits: digits }).format(sum) }
/** "£2,100 to £2,400 a month". Nothing: it is not said. */
export function paySays(pay: Opening['pay'], currency: string, lang: Lang): string {
  if (!pay || (!pay.from && !pay.to)) return ''
  const from = pay.from ? cash(pay.from, currency, lang) : '', to = pay.to && pay.to !== pay.from ? cash(pay.to, currency, lang) : '', sum = from && to ? `${from} ${say(['to', 'đến'], lang)} ${to}` : from || `${say(['up to', 'tới'], lang)} ${to}`
  return `${sum} ${say(PER_SAID[pay.per], lang)}`
}
/** The page the job is described on, in this language or the other one. */
export function adOf(here: World, one: Pick<Opening, 'docs'>, lang: Lang) {
  for (const each of [lang, lang === 'vi' ? 'en' : 'vi'] as const) { const doc = here.one('doc', one.docs[each]); if (doc && !doc.bin && !doc.only && !doc.with?.length) return { doc, lang: each as Lang } }
  return undefined
}
export type NotOpen = 'title' | 'slug' | 'words' | 'gap' | 'steps' | 'lead' | 'day' | 'pay'
/** Why it may not stand on the web. One that is not open may be half done, but its address is always whole. */
export function wrongOpening(here: World, one: Opening, day?: string): NotOpen | undefined {
  if (!one.title.trim() || one.title.length > 120) return 'title'
  if (!isSlug(one.slug) || here.all('opening').some((each) => each.id !== one.id && each.slug === one.slug)) return 'slug'
  if (!one.steps.length || one.steps.length > 12 || new Set(one.steps.map((step) => step.id)).size !== one.steps.length || one.steps.some((step) => !step.name.trim())) return 'steps'
  if (one.pay && [one.pay.from, one.pay.to].some((sum) => sum !== undefined && (!Number.isInteger(sum) || sum < 0))) return 'pay'
  if (one.pay?.from && one.pay.to && one.pay.to < one.pay.from) return 'pay'
  if (!one.on) return
  const lead = here.one('person', one.lead); if (!lead || lead.agent || lead.left) return 'lead'
  const ad = adOf(here, one, here.one('house', 'house')?.lang ?? 'en'), text = ad ? textOf(ad.doc.body).trim() : ''
  return !text ? 'words' : gapsIn(ad!.doc).length ? 'gap' : one.until && day && one.until < day ? 'day' : undefined
}
/** On the web now: open, whole, and its last day is not over. */
export const isOpen = (here: World, one: Opening, day: string) => one.on && !one.shut && !wrongOpening(here, one, day)
export const openNow = (here: World, day: string): Opening[] => here.all('opening').filter((one) => isOpen(here, one, day)).sort((a, z) => z.at - a.at)
export const langsOf = (here: World, house: Pick<House, 'lang'>, day: string): Lang[] => { const some = openNow(here, day); return (['en', 'vi'] as const).filter((lang) => lang === house.lang || some.some((one) => { const ad = adOf(here, one, lang); return ad?.lang === lang })) }

/** Who may see that somebody is looked for: everybody here once it is open, before that whoever may look for people, and an agent that helps to write it. */
export const seesOpening = (here: World, me: Person | undefined, one: Opening) => looksAfter(me, one) || mayHire(here, me) || (!!me && me.access !== 'guest' && (one.on || !!me.agent))
/** Who may read of the people that applied for it. */
export const looksAfter = (me: Person | undefined, one: Pick<Opening, 'lead' | 'team'> | undefined): boolean => !!me && !me.agent && me.access !== 'guest' && !me.left && (isOwner(me) || (!!one && (one.lead === me.id || !!one.team?.includes(me.id))))
/** Who may look for somebody: an owner, and whoever has people under them. */
export const mayHire = (here: World, me: Person | undefined): boolean => !!me && !me.agent && me.access !== 'guest' && !me.left && (isOwner(me) || here.all('person').some((one) => one.boss === me.id && !one.agent && !one.left))

export const stepOf = (opening: Opening, one: Pick<Hopeful, 'step'>): JobStep => opening.steps.find((step) => step.id === one.step) ?? opening.steps[0]!
export const nextStep = (opening: Opening, one: Pick<Hopeful, 'step'>): JobStep | undefined => opening.steps[opening.steps.indexOf(stepOf(opening, one)) + 1]
export const sinceOf = (one: Pick<Hopeful, 'past' | 'at'>) => one.past?.at(-1)?.at ?? one.at
export const isGoing = (one: Pick<Hopeful, 'end'>) => !one.end
/** One to five, what we think together. */
export const starsOf = (one: Pick<Hopeful, 'marks'>): number | undefined => { const all = Object.values(one.marks ?? {}); return all.length ? all.reduce((n, each) => n + each.stars, 0) / all.length : undefined }
/** They wait for a word of ours: still on the first step, or nothing was said to them since they came a step on. */
export const LATE = 5
export const waitsLong = (one: Hopeful, now: number) => isGoing(one) && now - Math.max(sinceOf(one), ...(one.letters ?? []).map((each) => each.at)) >= LATE * DAY
export interface HiringNow { going: Hopeful[]; fresh: number; late: number; /** New ones and those who wait long: whoever a word is owed to. */ waits: number; /** Days from applying to a yes, in the middle of those of the last year. */ days?: number }
export function hiringNow(openings: readonly Opening[], hopefuls: readonly Hopeful[], now: number): HiringNow {
  const live = new Map(openings.filter((one) => !one.shut).map((one) => [one.id, one])), going = hopefuls.filter((one) => isGoing(one) && live.has(one.opening))
  const took = hopefuls.flatMap((one) => (one.end?.is === 'yes' && one.end.at > now - 365 * DAY ? [Math.max(0, one.end.at - one.at) / DAY] : [])).sort((a, z) => a - z), mid = took[Math.floor(took.length / 2)]
  const isNew = (one: Hopeful) => one.step === live.get(one.opening)!.steps[0]!.id
  return { going, fresh: going.filter(isNew).length, late: going.filter((one) => waitsLong(one, now)).length, waits: going.filter((one) => isNew(one) || waitsLong(one, now)).length, ...(mid === undefined ? {} : { days: Math.round(mid) }) }
}
/** Somebody we know already: the same mail address or number on another job, or an earlier time. */
export const beforeOf = (all: readonly Hopeful[], one: Hopeful): Hopeful[] => { const mail = one.email ? fold(one.email) : '', phone = one.phone?.replace(/\D/g, '').slice(-9) ?? ''; return all.filter((each) => each.id !== one.id && ((mail && each.email && fold(each.email) === mail) || (phone.length >= 7 && each.phone?.replace(/\D/g, '').slice(-9) === phone))).sort((a, z) => z.at - a.at) }

/** So many months the papers of somebody who was told no stay, when the house has not said otherwise. */
export const KEEP_MONTHS = 6
export const keepsFor = (house: Pick<House, 'hiring'> | undefined) => house?.hiring?.keep ?? KEEP_MONTHS
/** Until when we keep what they sent. Nothing: they work here, or are still under way. */
export function goesOn(house: Pick<House, 'hiring'> | undefined, one: Hopeful): number | undefined {
  if (!one.end || one.end.is === 'yes') return
  const day = new Date(one.end.at); day.setUTCMonth(day.getUTCMonth() + keepsFor(house) + (one.keep ? 12 : 0)); return day.getTime()
}

/** The words to somebody, ready to be changed. */
const LETTERS: Record<Exclude<LetterIs, 'free'>, { head: Two; words: Two }> = {
  got: { head: ['We have your application', 'Chúng tôi đã nhận hồ sơ của bạn'], words: ['Hello {name},\n\nthank you for applying as {job}. A person reads it, and you hear from us within a week.\n\n{me}\n{house}', 'Chào {name},\n\ncảm ơn bạn đã ứng tuyển vị trí {job}. Chúng tôi sẽ đọc kỹ và trả lời bạn trong vòng một tuần.\n\n{me}\n{house}'] },
  meet: { head: ['We would like to meet you', 'Chúng tôi muốn gặp bạn'], words: ['Hello {name},\n\nwe liked what you wrote and would like to meet you{when}. Does that suit you? If not, tell us two other times.\n\n{me}\n{house}', 'Chào {name},\n\nchúng tôi thích hồ sơ của bạn và muốn gặp bạn{when}. Bạn có tiện không? Nếu không, hãy cho chúng tôi hai thời gian khác.\n\n{me}\n{house}'] },
  yes: { head: ['We would like you to join us', 'Mời bạn vào làm'], words: ['Hello {name},\n\ngood news: we would like you to start with us as {job}. We send you the contract next. Do you have questions before that? Just answer this mail.\n\n{me}\n{house}', 'Chào {name},\n\ntin vui: chúng tôi mời bạn vào làm vị trí {job}. Chúng tôi sẽ gửi hợp đồng sau. Có câu hỏi gì, bạn cứ trả lời thư này.\n\n{me}\n{house}'] },
  no: { head: ['About your application', 'Về hồ sơ ứng tuyển của bạn'], words: ['Hello {name},\n\nthank you for the time you took for us. We have chosen somebody else for this job ({job}). That says nothing against you, and we wish you the best of luck.\n\n{me}\n{house}', 'Chào {name},\n\ncảm ơn bạn đã dành thời gian cho chúng tôi. Vị trí {job} đã có người phù hợp hơn. Điều đó không có nghĩa là bạn không tốt, chúc bạn mọi điều may mắn.\n\n{me}\n{house}'] },
}
export function letterFor(house: Pick<House, 'name' | 'lang' | 'zone'>, opening: Pick<Opening, 'title'>, one: Pick<Hopeful, 'name' | 'lang'>, is: LetterIs, me: string, when?: number): { head: string; words: string } {
  if (is === 'free') return { head: opening.title, words: '' }
  const lang = one.lang ?? house.lang, on = when === undefined ? '' : dateFormat(intlLocale(lang), { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: house.zone }).format(when)
  const put = (words: string) => words.replace('{name}', calledBy(one.name)).replace('{job}', opening.title).replace('{when}', on ? ` ${say(['on', 'vào'], lang)} ${on}` : '').replace('{me}', me).replace('{house}', house.name)
  return { head: say(LETTERS[is].head, lang), words: put(say(LETTERS[is].words, lang)) }
}
export const newLetter = (box: Pick<Box, 'me'>, is: LetterIs, { head, words }: { head: string; words: string }, hand?: true): HopefulLetter => ({ id: newId(), is, head: head.trim().slice(0, 160), words: words.trim().slice(0, 6_000), by: box.me, at: Date.now(), ...(hand ? { hand } : {}) })
