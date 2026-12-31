// origin: siso build. What every section is given beside its own words: the goods, the ways into the basket and to the server, and the language.
// The shop front of the workspace fills this in. Every way has an address, so the page works before and without its script.
import { createContext, use } from 'react'
import type { Lang } from '../base/model.ts'
import { money } from '../shop/lib/i18n.ts'
import { safeTo, sayOf, type Front, type Say } from './front.ts'
import type { Good } from './good.ts'
import type { Card } from './rewards.ts'
import { WORDS, type Words } from './words.ts'

/** One line on its way into the basket: which row, how many. The price goes with nobody: the server knows it. */
export interface Line { row: string; many: number }
/** So many places, how often it comes, and what stands in them. */
export interface Built { aim: number; weeks: number; has: string[] }
export interface Shop {
  front: Front; goods: readonly Good[]; lang: Lang; currency: string
  to: { quote?: { title: string; link: (id?: string) => string }; home: string; good(one: Good): string; basket: string; /** Everything there is. */ all: string; /** Where somebody sees their own card. */ mine?: string; /** Where somebody asks the shop something, about a thing or about nothing in particular. */ ask?(of?: string): string; /** The whole shelf, page by page, when a section shows only the first of them. */ shelf?: string }
  /** Where a form goes without a script. */ post: { basket: string; /** Where a turn of the game is taken. */ play?: string; letter?: string; /** Where somebody says how old they are. */ age?: string }
  /** Drawn on a server for one visit, with the small script (`live.ts`) instead of React: what the visit itself asked for. */
  still?: { /** The game: whether they may play, and what they drew today. */ game?: { may: boolean; today?: { points: number; pick: number } }; /** The question at the door: still asked, or answered with no. */ gate?: 'asks' | 'young'; /** Answers to the short questions, by question. */ said: Record<string, string>; /** The choice that was linked to. */ pick?: string; /** This page, for a form that asks for it again. */ here?: string; /** What is in a bundle so far, by its section. */ built?: Record<string, Built>; /** What just went into the basket. */ went?: string[]; note?: string }
  /** The shop's other languages. */ langs?: { lang: Lang; name: string; to: string }[]
  /** How many things are in the basket. */ inside: number
  /** Puts lines into the basket. `weeks`: again and again. Left out: the form is sent. */
  add?(lines: Line[], how?: { weeks?: number }): Promise<void> | void
  /** Their card, when they are known. */ card?: Card
  /** Each of these asks the server, and what comes back is what is true. */
  play?(game: string): Promise<{ points: number; again: boolean } | undefined>
  visit?(): Promise<void> | void
  swap?(gift: string): Promise<{ code: string } | { short: number } | undefined>
  letter?(mail: string): Promise<boolean>
}
export interface On extends Shop { t: Words; say(one: Say | undefined): string; cost(cents: number): string; good(id: string | undefined): Good | undefined; /** An address somebody wrote, if it is one. A place on the first page is found from every page. */ go(to: string | undefined): string; /** The thing whose page this is. */ open?: string }
/** The things as the front dresses them. */
const dressed = ({ front, goods }: Shop): readonly Good[] => (front.things ? goods.map((one) => { const more = front.things![one.id]; return more ? { ...one, ...more, choices: more.shots ? one.choices.map((each) => ({ ...each, shots: each.shots.map((shot) => more.shots!.find((its) => its.src === shot.src) ?? shot) })) : one.choices } : one }) : goods)
export const onOf = (shop: Shop, item?: string): On => { const goods = dressed(shop), by = new Map(goods.flatMap((one) => [one.id, ...one.choices.map((each) => each.id)].map((id) => [id, one] as const))); return { ...shop, goods, t: WORDS[shop.lang], say: (one) => sayOf(one, shop.lang), cost: (cents) => money(shop.lang, cents, shop.currency), good: (id) => (id ? by.get(id) : undefined), go: (to) => { const at = safeTo(to); return item && shop.still && at.startsWith('#') ? `${shop.to.home}${at}` : at }, ...(item && by.has(item) ? { open: by.get(item)!.id } : {}) } }
export const ShopHere = createContext<On | null>(null)
export function useShop(): On { const on = use(ShopHere); if (!on) throw new Error('A section stands outside its shop.'); return on }
