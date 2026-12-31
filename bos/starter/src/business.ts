// origin: siso build. What the starter knows about one business. Every page reads this and nothing else, so a new business is one
// file in ./made-up. In a real one, a page's `useDesk()` reads your own API instead and the pages stay as they are.
import type { ReactNode } from 'react'
import { configureRegion, currencyDigits, setLocale, vnDateKey, zoneFormat } from '@siso-blocks/ui'
import { addDays, type AgendaEvent, type FigureCell, type FlowLink, type FlowStop, type InboxItem, type Look, type Stage } from '@siso-blocks/bos'
import type { Desk } from './desk.tsx'

export interface Person { id: string; name: string; role: string; team: string; place?: string; photo?: string; about?: string; skills?: string[]; hours?: [start: number, end: number]; since?: string }
/** The one kind of record the business runs on: a rental, a booking, a matter, a job. */
export interface Rec {
  id: string
  title: string
  /** Whose it is: the customer. */
  who: string
  /** The person it is with, by id. */
  by: string
  stage: string
  /** Whole minor units. */
  value: number
  /** How much of `value` is in, 0 to 1. */
  paid?: number
  /** Days from today to its next date. */
  day: number
  /** "09:30", with `ends`, puts it on the calendar at that hour. */
  time?: string
  ends?: string
  tag?: string
  picture?: string
}
export interface Ask { id: string; title: string; kind: string; amount?: number; by: string; reason: string; hoursAgo: number }
export interface Helper {
  name: string
  hello: string
  asks: string[]
  answer: string
  plan: { title: string; steps: string[]; at: number }
  act: { sentence: string; facts: Record<string, unknown>; reaches: string; reversible: boolean; before: string; after: string; field: string }
}
export interface Business {
  id: string
  name: string
  line: string
  look: Look
  /** Picks the grounds and pictures behind its pages (backdrops/auto-backdrop.ts knows the trades). */
  trade: string
  /** One of the kit's pictures by name, for the top of the first page. Yours: any address. */
  ground: string
  lang: 'en' | 'vi'
  currency: string
  zone: string
  mark: ReactNode
  thing: { one: string; many: string; add: string; icon: ReactNode }
  buyer: { one: string; many: string }
  /** In order. `share` is how far along the main line it stands. */
  stages: (Stage & { share: number; kind?: 'open' | 'done' })[]
  /** The first is the person looking. */
  people: Person[]
  recs: Rec[]
  figures: (desk: Desk) => FigureCell[]
  asks: Ask[]
  agenda: AgendaEvent[]
  /** Fourteen days of takings in whole minor units, oldest first, and the same days before. */
  takings: { title: string; now: number[]; before: number[] }
  split: { title: string; parts: [label: string, value: number][] }
  money: { stops: FlowStop[]; links: FlowLink[] }
  accounts: { id: string; name: string; amount: number; note: string }[]
  helper: Helper
  inbox: Omit<InboxItem, 'at'>[]
  goal: { title: string; need: number }
  /** What only this trade has, drawn on the first page: a route, the stock, a deadline. */
  own?: (desk: Desk) => ReactNode
}
type Head = 'id' | 'name' | 'line' | 'look' | 'trade' | 'ground' | 'lang' | 'currency' | 'zone' | 'mark'
/** A business before it is opened: its name, look and region, and the rest once its region is set (so its money and days are right). */
export interface Shelved extends Pick<Business, Head> { fill: () => Omit<Business, Head> }
export function openBusiness({ fill, ...head }: Shelved): Business {
  configureRegion({ currency: head.currency, locale: head.lang, timeZone: head.zone })
  setLocale(head.lang)
  return { ...head, ...fill() }
}

export const dayAt = (days: number) => addDays(vnDateKey(), days)
/** A moment on the day `days` from now, by the business's own clock. */
export function momentAt(days: number, time = '09:00'): string {
  const wanted = Date.parse(`${dayAt(days)}T${time}:00Z`), there = zoneFormat('en-GB', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  const part = Object.fromEntries(there.formatToParts(wanted).map((one) => [one.type, one.value]))
  return new Date(2 * wanted - Date.parse(`${part.year}-${part.month}-${part.day}T${part.hour}:${part.minute}:00Z`)).toISOString()
}
/** How far the month's goal has got: made up as a steady month, so the page reads right on any day of it. */
export function monthSoFar(b: Business): { have: number; share: number } {
  const [year, month, day] = vnDateKey().split('-').map(Number) as [number, number, number], share = day / new Date(Date.UTC(year, month, 0)).getUTCDate()
  return { have: Math.round(b.goal.need * share * (.93 + (b.name.length % 7) * .025)), share }
}
/** What a person is called: the first name, past any title; in Vietnamese, the last. */
export const calledBy = (name: string, lang: string) => { const words = name.replace(/^(dr|mr|mrs|ms|mx|prof)\.?\s+/i, '').split(' '); return (lang === 'vi' ? words.at(-1) : words[0]) ?? name }
export const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString()
/** 1250 pounds as whole minor units: 125000 in GBP, 1250 in VND. */
export const major = (amount: number) => Math.round(amount * 10 ** currencyDigits())
/** A made-up run of figures that is the same on every visit. */
export function run(seed: number, count: number, low: number, high: number, rise = 0): number[] {
  let s = seed
  const next = () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
  return Array.from({ length: count }, (_, i) => Math.round(low + (high - low) * (.55 * next() + .45 * (.5 + .5 * Math.sin(i * .9 + seed))) + rise * i))
}
