// origin: a partner's rules, taken over and set on the box. A parcel goes one way: made, with the carrier, out for the door, there or back. It may skip a step
// (nobody hears of every one) and never goes back a step; from its end nothing leads on. Pure: the server and a page ask the same here.
import { same } from '../base/merge.ts'
import type { Carrier, House, Lang, Order, Parcel, ParcelState, ParcelStep } from '../base/model.ts'

export const STATES: ParcelState[] = ['made', 'taken', 'out', 'over', 'back', 'off']
const ON: Record<ParcelState, ParcelState[]> = { made: ['taken', 'out', 'over', 'off'], taken: ['out', 'over', 'back'], out: ['over', 'back'], over: [], back: [], off: [] }
export const mayMove = (from: ParcelState, to: ParcelState): boolean => ON[from].includes(to)
export const nextStates = (from: ParcelState): ParcelState[] => ON[from]
/** It is somewhere between us and them. */
export const isGoing = (one: Pick<Parcel, 'state'>) => one.state === 'taken' || one.state === 'out'
/** It stands for its order: another one is made only when this one was called off, or came back and goes again. */
export const isAlive = (one: Pick<Parcel, 'state' | 'got'>) => one.state !== 'off' && !(one.state === 'back' && one.got)

/** Our own driver is always there; the others the business writes down. */
export const OWN: Carrier = { id: 'own', name: '', by: 'own', days: 1 }
export const ownName = (lang: Lang, name?: string) => name || (lang === 'vi' ? 'Người giao của mình' : 'Our own driver')
export const carriersOf = (house: Pick<House, 'carriers'> | undefined): Carrier[] => { const said = house?.carriers ?? []; return said.some((one) => one.id === 'own') ? said : [OWN, ...said] }
export const carrierOf = (house: Pick<House, 'carriers'> | undefined, id: string): Carrier => carriersOf(house).find((one) => one.id === id) ?? { id, name: id, by: 'hand', days: 7 }
/** How a carrier writes a number: letters, figures, points and dashes. */
export const isCode = (text: string) => /^[A-Za-z0-9][A-Za-z0-9._-]{3,59}$/.test(text)
/** Where to follow it, when the carrier has a page for that. Only a web address is ever opened. */
export const trackOf = (carrier: Pick<Carrier, 'track'>, code: string | undefined): string | undefined => { if (!code || !carrier.track?.includes('{code}')) return undefined; const url = carrier.track.replace('{code}', encodeURIComponent(code)); return /^https:\/\/[^\s"'<>]+$/.test(url) ? url : undefined }

/** Why something may not be done to a parcel. `say.ts` has the words. */
export type No = 'gone' | 'road' | 'ahead' | 'before' | 'code' | 'coded' | 'taken' | 'alive' | 'closed' | 'much' | 'name' | 'place' | 'answered' | 'why' | 'shelf' | 'unseen' | 'unpaid' | 'shipping' | 'site' | 'other'
export const stepOf = (parcel: Pick<Parcel, 'steps'>, to: ParcelState): ParcelStep | undefined => parcel.steps.findLast((one) => one.to === to)
/** The day it began: a step cannot be older. */
export const bornOn = (parcel: Pick<Parcel, 'steps'>): string => parcel.steps[0]?.on ?? ''
export function mayStep(parcel: Pick<Parcel, 'state' | 'steps'>, to: ParcelState, on: string, today: string): No | undefined {
  return !mayMove(parcel.state, to) ? 'road' : on > today ? 'ahead' : on < bornOn(parcel) ? 'before' : undefined
}
/** What they take at the door: what is still to be paid, and never more. A paid one takes nothing. */
export const mayAsk = (cod: number, owes: number): No | undefined => (!Number.isSafeInteger(cod) || cod < 0 || cod > owes ? 'much' : undefined)
/** 1042-1, and 1042-2 when it goes out again. */
export const numberOf = (order: Pick<Order, 'number'>, before: readonly Pick<Parcel, 'number'>[]): string => `${order.number}-${Math.max(0, ...before.map((one) => Number(/-(\d+)$/.exec(one.number)?.[1] ?? 0))) + 1}`

/** Where these steps lead from there, or nowhere when one of them cannot follow. */
const goes = (from: ParcelState, steps: readonly ParcelStep[]): ParcelState | undefined => steps.reduce<ParcelState | undefined>((at, one) => (at && mayMove(at, one.to) ? one.to : undefined), from)
const FIXED = ['order', 'number', 'by', 'at', 'currency', 'part', 'cod', 'buyerFee', 'freeShip'] as const
/** Why a parcel may not turn from the one into the other: what happened stays, in the name of whoever wrote it, and what they take at the door was agreed. */
export function wrongParcel(was: Parcel | null, now: Parcel | null, me: string): 'fixed' | 'name' | undefined {
  if (!now) return 'fixed'
  const mine = now.steps.slice(was?.steps.length ?? 0).every((one) => one.by === me) && (!now.packed || same(now.packed, was?.packed) || now.packed.by === me) && (!now.got || same(now.got, was?.got) || now.got.by === me)
  if (!was) return now.by !== me || !mine ? 'name' : now.steps[0]?.to === 'made' && !now.got && goes('made', now.steps.slice(1)) === now.state ? undefined : 'fixed'
  if (FIXED.some((key) => !same(was[key], now[key]))) return 'fixed'
  if (was.state !== 'made' && (['carrier', 'to'] as const).some((key) => !same(was[key], now[key]))) return 'fixed'
  if ((was.code && was.state !== 'made' && now.code !== was.code) || (was.got && !same(was.got, now.got)) || (now.got && now.state !== 'back')) return 'fixed'
  if (!same(now.steps.slice(0, was.steps.length), was.steps)) return 'fixed'
  return goes(was.state, now.steps.slice(was.steps.length)) !== now.state ? 'fixed' : mine ? undefined : 'name'
}
