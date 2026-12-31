// origin: siso build. A brand's shop as data: which sections stand on it, in which order, and what they say. The page "Shop" writes this, the
// server and the preview draw it. A section that somebody turns off keeps its words.
import type { GlyphName } from '../base/glyph-names.ts'
import type { Lang } from '../base/model.ts'
import type { Deal } from './deals.ts'
import type { Question } from './finder.ts'
import type { Shot } from './good.ts'
import type { LookId, Mode } from './looks.ts'
import type { Plan } from './rewards.ts'

/** Words in one language or in each. `*so*` lights a word up, a new line is a new line. */
export type Say = string | Partial<Record<Lang, string>>
export const sayOf = (say: Say | undefined, lang: Lang): string => (typeof say === 'string' ? say : say?.[lang] ?? say?.en ?? Object.values(say ?? {})[0] ?? '')
export interface Link { say: Say; to: string }
export interface Item { title: Say; say?: Say; icon?: string; shot?: Shot; /** A thing of the shop, by its row. */ good?: string; to?: string; /** Who said it, and what they are. */ by?: string; is?: Say; stars?: number
  /** Where on the picture it is, in percent. */ x?: number; y?: number; /** On a list of what is in it: this one is not. */ not?: boolean }
export type SectionKind = 'hero' | 'answers' | 'range' | 'rooms' | 'feature' | 'why' | 'steps' | 'proof' | 'numbers' | 'closer' | 'story' | 'outfit' | 'press' | 'said' | 'bundle' | 'rewards' | 'play' | 'quiz' | 'banner' | 'questions' | 'letter' | 'last'
export interface Section { id: string; kind: SectionKind; on: boolean
  /** One of the shapes this kind has (`SHAPES`). Left out: the first. */ way?: string
  /** On the page of one thing: only on this one's. */ of?: string
  over?: Say; title?: Say; say?: Say; links?: Link[]; shot?: Shot; items?: Item[]
  /** Which things, by their rows, in this order. Left out: all of them, or those of `group`. */ goods?: string[]; group?: string }
export interface Front { look: LookId; mode?: Mode; /** Instead of the colour the look comes with. */ accent?: string
  name: string; /** Its drawn name, as an address. */ logo?: string
  /** The thin line above everything. */ notice?: Say[]
  menu: Link[]; home: Section[]; /** Under the buy box of a thing. */ item: Section[]
  foot: { line?: Say; columns: { title: Say; links: Link[] }[]; small?: Say; social?: { name: string; to: string }[] }
  /** Only for people of this age. Left out: for everybody. */ gate?: { age: number; say?: Say; shot?: Shot; /** Where somebody younger goes. */ else?: string }
  deal?: Deal; plan?: Plan; ask?: Question[]
  /** What the shop says of a thing that its row does not: a colour of its own, that it is still to come, and its pictures with
      what they need to fill a page: other widths, the colour behind them. By the row. */ things?: Record<string, { tint?: string; soon?: boolean; shots?: Shot[] }> }

/** The shapes a kind can be drawn in, the first where nothing is said. */
export const SHAPES: Partial<Record<SectionKind, readonly string[]>> = { hero: ['beside', 'apart', 'full', 'night'], range: ['cards', 'wall', 'glow'], closer: ['pinned'], play: ['scratch', 'ten', 'jars'], proof: ['list', 'without'], story: ['ledger', 'boxes'] }
/** What each kind is, for whoever puts the shop together. */
export const ABOUT: Record<SectionKind, { name: Record<Lang, string>; what: Record<Lang, string>; icon: GlyphName; /** It says nothing without: things, pictures, a setting. */ needs?: 'goods' | 'shot' | 'items' | 'deal' | 'plan' | 'ask' }> = {
  hero: { name: { en: 'Opening', vi: 'Mở đầu' }, what: { en: 'The first thing people see', vi: 'Thứ khách thấy đầu tiên' }, icon: 'Sparkles' },
  answers: { name: { en: 'Short answers', vi: 'Trả lời ngắn' }, what: { en: 'What it is, what it does, why', vi: 'Là gì, làm gì, vì sao' }, icon: 'MessageCircle', needs: 'items' },
  range: { name: { en: 'The range', vi: 'Các món' }, what: { en: 'Your things with their price', vi: 'Các món kèm giá' }, icon: 'ShoppingBag', needs: 'goods' },
  rooms: { name: { en: 'Full pictures', vi: 'Hình tràn màn' }, what: { en: 'One picture after another, each as big as the screen', vi: 'Từng hình lớn bằng cả màn hình' }, icon: 'Image', needs: 'items' },
  feature: { name: { en: 'One thing, big', vi: 'Một món thật lớn' }, what: { en: 'A picture, a line and its price', vi: 'Một hình, một câu và giá' }, icon: 'Star', needs: 'shot' },
  why: { name: { en: 'Why it is good', vi: 'Vì sao tốt' }, what: { en: 'Four short reasons', vi: 'Bốn lý do ngắn' }, icon: 'Heart', needs: 'items' },
  steps: { name: { en: 'How it works', vi: 'Dùng thế nào' }, what: { en: 'Three steps with a number', vi: 'Ba bước có số' }, icon: 'ListTodo', needs: 'items' },
  proof: { name: { en: 'Proof', vi: 'Bằng chứng' }, what: { en: 'What was tested, and what is not in it', vi: 'Đã thử gì và không có gì trong đó' }, icon: 'ShieldCheck', needs: 'items' },
  numbers: { name: { en: 'In numbers', vi: 'Bằng con số' }, what: { en: 'Three big numbers on a picture', vi: 'Ba con số lớn trên một hình' }, icon: 'BarChart3', needs: 'items' },
  closer: { name: { en: 'Look closer', vi: 'Nhìn gần' }, what: { en: 'Points on a picture that tell more', vi: 'Các điểm trên hình kể thêm' }, icon: 'Eye', needs: 'items' },
  story: { name: { en: 'What is in it', vi: 'Có gì trong đó' }, what: { en: 'One sentence and the facts beside it', vi: 'Một câu và thông tin bên cạnh' }, icon: 'BookOpen' },
  outfit: { name: { en: 'Together', vi: 'Đi cùng nhau' }, what: { en: 'A picture and everything in it to buy', vi: 'Một hình và mọi món trong đó' }, icon: 'Layers', needs: 'goods' },
  press: { name: { en: 'In the press', vi: 'Báo chí nói' }, what: { en: 'Who wrote about you, and what', vi: 'Ai đã viết và viết gì' }, icon: 'Newspaper', needs: 'items' },
  said: { name: { en: 'Reviews', vi: 'Đánh giá' }, what: { en: 'What people say who bought it', vi: 'Người đã mua nói gì' }, icon: 'Smile', needs: 'items' },
  bundle: { name: { en: 'Build a bundle', vi: 'Tự ghép bộ' }, what: { en: 'More at once costs less, once or every month', vi: 'Mua nhiều rẻ hơn, một lần hay hằng tháng' }, icon: 'Package', needs: 'deal' },
  rewards: { name: { en: 'Rewards card', vi: 'Thẻ tích điểm' }, what: { en: 'Stamps, points and what they bring', vi: 'Dấu, điểm và quà đổi được' }, icon: 'Gift', needs: 'plan' },
  play: { name: { en: 'A small game', vi: 'Trò chơi nhỏ' }, what: { en: 'Something to win once a day', vi: 'Mỗi ngày thắng một lần' }, icon: 'PartyPopper', needs: 'plan' },
  quiz: { name: { en: 'Find yours', vi: 'Tìm món hợp' }, what: { en: 'Up to three questions, then three things and why', vi: 'Tối đa ba câu hỏi, rồi ba món và vì sao' }, icon: 'Compass', needs: 'ask' },
  banner: { name: { en: 'A coloured panel', vi: 'Ô màu nổi' }, what: { en: 'One message and one button', vi: 'Một lời và một nút' }, icon: 'Megaphone' },
  questions: { name: { en: 'Questions', vi: 'Câu hỏi' }, what: { en: 'What people ask, folded away', vi: 'Khách hay hỏi gì, gập lại' }, icon: 'Lightbulb', needs: 'items' },
  letter: { name: { en: 'Your letter', vi: 'Thư của bạn' }, what: { en: 'Leave an address and hear first', vi: 'Để lại địa chỉ và biết trước' }, icon: 'Mail' },
  last: { name: { en: 'The last picture', vi: 'Hình cuối' }, what: { en: 'A picture to end on, with two ways on', vi: 'Một hình để kết, với hai lối đi' }, icon: 'Sunrise', needs: 'shot' },
}
export const KINDS = Object.keys(ABOUT) as SectionKind[]
export const wayOf = (one: Section): string | undefined => { const all = SHAPES[one.kind]; return one.way && all?.includes(one.way) ? one.way : all?.[0] }

/** Why a section draws nothing, in what it lacks. The shop leaves it out; the page "Shop" says so. */
export function lacks(front: Front, one: Section): 'goods' | 'shot' | 'items' | 'deal' | 'plan' | 'ask' | undefined {
  const needs = ABOUT[one.kind].needs
  if (needs === 'shot') return one.shot ? undefined : 'shot'
  if (needs === 'items') return one.items?.length ? undefined : 'items'
  if (needs === 'deal') return front.deal?.packs.length ? undefined : 'deal'
  if (needs === 'plan') return front.plan && (one.kind !== 'play' || front.plan.game?.some((each) => each.many > 0)) ? undefined : 'plan'
  if (needs === 'ask') return front.ask?.length ? undefined : 'ask'
  return undefined
}
export type Where = 'home' | 'item'
/** What is drawn, in order. On the page of a thing: what is meant for all of them, and what is meant for it. */
export const drawn = (front: Front, where: Where, good?: string): Section[] => front[where].filter((one) => one.on && ABOUT[one.kind] && !lacks(front, one) && (one.of === undefined || one.of === good))

const at = (front: Front, where: Where, edit: (list: Section[]) => Section[]): Front => ({ ...front, [where]: edit(front[where]) })
export const turn = (front: Front, where: Where, id: string, on: boolean) => at(front, where, (list) => list.map((one) => (one.id === id ? { ...one, on } : one)))
/** Up or down past its neighbour, or to a place in the list. Past an end it stays at the end. */
export const move = (front: Front, where: Where, id: string, to: number) => at(front, where, (list) => { const one = list.find((each) => each.id === id); if (!one) return list; const rest = list.filter((each) => each !== one), n = Math.min(rest.length, Math.max(0, Math.round(to) || 0)); return [...rest.slice(0, n), one, ...rest.slice(n)] })
export const change = (front: Front, where: Where, id: string, part: Partial<Omit<Section, 'id' | 'kind'>>) => at(front, where, (list) => list.map((one) => (one.id === id ? { ...one, ...part } : one)))
export const drop = (front: Front, where: Where, id: string) => at(front, where, (list) => list.filter((one) => one.id !== id))
export const put = (front: Front, where: Where, one: Section, to = front[where].length) => (front[where].some((each) => each.id === one.id) ? front : move(at(front, where, (list) => [...list, one]), where, one.id, to))

/** An address a shop may point at: its own pages, the web, a letter, a call. Anything that runs is none. */
export const safeTo = (to: string | undefined): string => { const said = (to ?? '').trim(); return /^(https?:\/\/|mailto:|tel:|\/(?!\/)|#|\?|\.\/)/i.test(said) ? said : '#' }
/** The shop's own ways to a section lead nowhere once that section is off: they go with it, and come back with it. */
export function linked(front: Front): Front {
  const there = new Set(['br-main', ...drawn(front, 'home').map((one) => one.id)]), own = new Set(front.home.map((one) => one.id)), leads = ({ to }: Link) => !(own.has(to.slice(1)) && to.startsWith('#')) || there.has(to.slice(1))
  const part = (one: Section): Section => (one.links ? { ...one, links: one.links.filter(leads) } : one)
  return { ...front, menu: front.menu.filter(leads), home: front.home.map(part), item: front.item.map(part), foot: { ...front.foot, columns: front.foot.columns.map((one) => ({ ...one, links: one.links.filter(leads) })).filter((one) => one.links.length) } }
}
/** The same shop with every picture at the address `to` gives it. A picture that has none is left out. `whole`: what else is known of it, its smaller ones and its ground. */
export function shotsTo(front: Front, to: (src: string) => string | undefined, whole?: (src: string) => Shot | undefined): Front {
  const walk = (one: unknown): unknown => {
    if (Array.isArray(one)) return one.map(walk).filter((each) => each !== undefined)
    if (!one || typeof one !== 'object') return one
    const { src, set, ...rest } = one as Partial<Shot>, at = typeof src === 'string' ? to(src) : undefined
    if (typeof src === 'string' && !at) return undefined
    const more = Object.fromEntries(Object.entries(rest).map(([name, value]) => [name, walk(value)]).filter(([, value]) => value !== undefined))
    return at ? { ...(set ? {} : whole?.(src!)), ...more, src: at, ...(set ? { set: set.flatMap(([each, wide]) => { const its = to(each); return its ? [[its, wide]] : [] }) } : {}) } : set === undefined ? more : { ...more, set }
  }
  const { logo, ...rest } = front, drawnName = logo && to(logo)
  return { ...(walk(rest) as Front), ...(drawnName ? { logo: drawnName } : {}) }
}
/** Every picture the shop shows beside those of its things. */
export const shotsOf = (front: Front): string[] => { const all = new Set<string>(); shotsTo(front, (src) => { all.add(src); return src }); return [...all] }
/** What a section says, in the language that is open; the other one stays as it was. */
export const reword = (was: Say | undefined, lang: Lang, text: string): Say => (typeof was === 'string' || !was ? (lang === 'en' ? { en: text } : { ...(typeof was === 'string' ? { en: was } : {}), vi: text }) : { ...was, [lang]: text })
