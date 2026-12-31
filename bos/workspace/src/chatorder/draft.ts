// origin: a partner's screen, taken over as code and set on the box. The order somebody is typing while they chat. It is kept as it is typed, on this
// machine and for this person, so another page or a closed window loses nothing; and one can be set aside while another chat comes in between.
import { useSyncExternalStore } from 'react'
import { useBox, type Box } from '../base/box.ts'
import type { Off, OrderLine } from '../base/model.ts'
import { newId } from '../base/model.ts'

export const PAYS = ['none', 'cash', 'transfer', 'brought', 'split'] as const
/** They pick it up, or we bring it. */
export type Way = 'pick' | 'bring'
export interface Draft { id: string; who?: string; row?: string; phone?: string; /** The chat it came from. */ thread?: string; /** Sales channel (defaults to 'chat'). */ channel?: string; /** Sub-source within the channel (e.g. chat OA, page, branch). */ subSource?: string; /** Seller attributed to the sale. */ seller?: string; lines: OrderLine[]; off?: Off; discountReason?: string; pay: (typeof PAYS)[number]; split: { cash: number; transfer: number; card: number }; /** Said by somebody; read it with `wayOf`. */ way?: Way; place: string; day: string; time: string; heard: string; note: string }
export const emptyDraft = (): Draft => ({ id: newId(), lines: [], discountReason: '', pay: 'none', split: { cash: 0, transfer: 0, card: 0 }, place: '', day: '', time: '', heard: '', note: '' })
/** An address that was read from their words says it too, and so does paying when it comes. */
export const wayOf = (one: Pick<Draft, 'way' | 'place' | 'pay'>): Way => (one.place.trim() || one.pay === 'brought' ? 'bring' : one.way ?? 'pick')
export const hasAny = (one: Draft) => !!(one.lines.length || one.who || one.place.trim())
export interface Kept { now: Draft; aside: Draft[] }
const KEY = 'ws-chat-order', hears = new Set<() => void>()
let kept: Kept | undefined, whose = ''
const keyOf = (box: Box) => `${KEY} ${box.one('house', 'house')?.id ?? ''} ${box.me}`
const isDraft = (one: unknown): one is Draft => !!one && Array.isArray((one as Draft).lines) && typeof (one as Draft).id === 'string'
function read(key: string): Kept { try { const said = JSON.parse(localStorage.getItem(key) ?? 'null') as Kept | null; if (said && isDraft(said.now) && Array.isArray(said.aside)) return { now: { ...emptyDraft(), ...said.now }, aside: said.aside.filter(isDraft) } } catch { /* it starts empty */ } return { now: emptyDraft(), aside: [] } }
export function keptOf(box: Box): Kept { const key = keyOf(box); if (!kept || whose !== key) { whose = key; kept = read(key) } return kept }
export function keepDraft(box: Box, next: Kept): void {
  keptOf(box); kept = next
  try { if (hasAny(next.now) || next.aside.length) localStorage.setItem(whose, JSON.stringify(next)); else localStorage.removeItem(whose) } catch { /* it stands on the page */ }
  for (const hear of hears) hear()
}
export function useDraft(): [Kept, (part: Partial<Draft>) => void, (next: Kept) => void] {
  const box = useBox(), all = useSyncExternalStore((hear) => { hears.add(hear); return () => { hears.delete(hear) } }, () => keptOf(box))
  return [all, (part) => { const was = keptOf(box); keepDraft(box, { ...was, now: { ...was.now, ...part } }) }, (next) => keepDraft(box, next)]
}
/** Set aside, and an empty one in its place. */
export const setAside = ({ now, aside }: Kept): Kept => ({ now: emptyDraft(), aside: hasAny(now) ? [now, ...aside] : aside })
/** Taken up again. What stood on the page goes aside in its place. */
export const takeUp = ({ now, aside }: Kept, id: string): Kept => { const one = aside.find((each) => each.id === id); if (!one) return { now, aside }; const rest = aside.filter((each) => each.id !== id); return { now: one, aside: hasAny(now) ? [now, ...rest] : rest } }
