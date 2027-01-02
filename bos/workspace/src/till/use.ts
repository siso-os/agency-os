// origin: siso build. What the pages of the till share while somebody stands there: the sale on the counter, what waits for a connection, and
// whether this person may change a price.
import { recut } from '../goods-prices/promos.ts'
import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import { useToast } from '@siso-blocks/ui'
import { printOn } from '@siso-blocks/bos'
import { useAll, useBox, useHouse, useMe, type Box } from '../base/box.ts'
import { worked } from '../base/worked.ts'
import type { Bill, Drawer, Person } from '../base/model.ts'
import { allowance } from '../order-rules/selling.ts'
import { limitsOf, stopped } from '../roles/rights.ts'
import { drawerHere, HERE, tillHere } from './acts.ts'
import { emptyBasket, type Basket } from './basket.ts'
import type { Part } from './pay.ts'
import { checkout, heard as heardKept, keptFor, keptAll, looseMany, sendKept, type Kept } from './kept.ts'
import { goodsOf, ownGoods, type Good } from './goods.ts'
import { useTurn } from '../goods/clock.ts'

/** The sale on the counter and what was paid of it so far. It outlives a page that is loaded again. */
export interface Counter { basket: Basket; parts: Part[] }
const KEY = 'ws-till-basket', hears = new Set<() => void>()
let now: Counter | undefined, whose = ''
const read = (who: string, tab = false): Counter | undefined => { try { const said = JSON.parse((tab ? sessionStorage : localStorage).getItem(`${KEY} ${who}`) ?? 'null') as Counter | null; return said && Array.isArray(said.basket?.lines) && Array.isArray(said.parts) ? said : undefined } catch { return undefined } }
// Only the claiming tab can restore a recalled bill. If the acknowledgement is lost,
// a reload matches its ticket against the committed draft before showing any lines.
export function rememberClaim(basket: Basket) {
  try { sessionStorage.setItem(`${KEY} ${whose}`, JSON.stringify({ basket, parts: [] })) } catch { /* memory only */ }
}
export const setCounter = (next: Counter) => {
  now = next
  const key = `${KEY} ${whose}`
  try {
    if (next.basket.lines.length && !next.basket.claim) localStorage.setItem(key, JSON.stringify(next))
    else localStorage.removeItem(key)
    if (next.basket.claim) sessionStorage.setItem(key, JSON.stringify(next))
    else sessionStorage.removeItem(key)
  } catch { /* it stands on the page */ }
  for (const hear of hears) hear()
}
const taxIn = (box: Box) => box.one('house', 'house')?.till?.taxIn !== false
/** The next customer. */
export const fresh = (box: Box): void => setCounter({ basket: emptyBasket(taxIn(box)), parts: [] })
function counterOf(box: Box): Counter {
  const who = JSON.stringify([box.source.installationId, box.one('house', 'house')?.id, box.me])
  if (!now || whose !== who) { whose = who; const tab = read(who, true), claimed = tab && box.one('order', tab.basket.id)
    const had = claimed?.state === 'draft' && claimed.claim && claimed.claim === tab?.basket.claim ? tab : read(who), sold = had && box.one('order', had.basket.id)
    now = had && (!sold || (sold.state === 'draft' && sold.claim === had.basket.claim && (!sold.parked || !!sold.claim))) ? had : { basket: emptyBasket(taxIn(box)), parts: [] } }
  return now
}
const listen = (hear: () => void) => { hears.add(hear); return () => { hears.delete(hear) } }
/** A code takes its share of what lies on the counter now, not of what lay there when it was typed. */
function withCode(box: Box, next: Counter): Counter {
  const { basket } = next, had = basket.promo; if (!had) return next
  const { off, promo } = recut(box, had, { lines: basket.lines, customer: [basket.row], taxIn: basket.taxIn })
  return promo?.cents === had.cents ? next : { ...next, basket: { ...basket, off, promo } }
}
export function useCounter(): [Counter, (next: Counter | ((was: Counter) => Counter)) => void] {
  const box = useBox(), counter = useSyncExternalStore(listen, () => counterOf(box))
  return [counter, (next) => setCounter(withCode(box, typeof next === 'function' ? next(counterOf(box)) : next))]
}

const EMPTY: Kept[] = []
/** What is written down here and not in the book. What an earlier page left is sent when the till opens. */
export function useKept(): Kept[] {
  const box = useBox(), all = useSyncExternalStore(heardKept, () => (box.source.rules ? keptAll() : EMPTY))
  useEffect(() => { if (box.source.rules) sendKept(box) }, [box])
  return useMemo(() => keptFor(box, all), [box, box.me, all])
}
/** How many of them the browser could not write down. */
export const useLoose = (): number => useSyncExternalStore(heardKept, looseMany)
export function useGoods(): Good[] { const box = useBox(), rows = useAll('row'), tables = useAll('table'), pieces = useAll('piece'), trips = useAll('trip'), house = useHouse(), turn = useTurn(rows); const by = [box.me, rows, tables, pieces, trips, house, turn]; return useMemo(() => worked(box, 'till', by, () => [...goodsOf(box), ...ownGoods(box)].filter((one) => !one.foreign)), [box, ...by]) }
/** Which till this machine stands at, and how it moves to another. */
export function useHere(): [string, (till: string) => void] { const box = useBox(); useHouse(); return [useSyncExternalStore(listen, () => tillHere(box)), (till) => { try { localStorage.setItem(HERE, till) } catch { /* it stays the first one */ } for (const hear of hears) hear() }] }
export function useDrawer(): Drawer | undefined { const box = useBox(); useHere(); useAll('drawer'); return drawerHere(box) }
/** May this person change a price or take something off? Without a role they may. */
export function useMayCut(): boolean { const box = useBox(), me = useMe(); useAll('role'); useHouse(); const cap = allowance(box, box.me); return (cap.owner || cap.limit > 0) && limitsOf(box, me).every(({ roles }) => roles.some((role) => role.cuts)) }
/** May this person write the invoice for a sale? Asked of the rule that the server keeps: a tick they may not make would refuse the whole sale. */
export const mayBill = (box: Box, me: Person): boolean => !stopped(box, me, limitsOf(box, me), 'bill', null, { id: '', way: 'in', state: 'sent', lines: [], by: me.id } as unknown as Bill, () => true)
export function useMayBill(): boolean { const box = useBox(), me = useMe(); useAll('role'); return mayBill(box, me) }
/** The last line stands in sight when something is added. */
export function useFollow(key: unknown) { const at = useRef<HTMLUListElement>(null); useEffect(() => { const list = at.current; if (list) list.scrollTop = list.scrollHeight }, [key]); return at }
/** Enter goes on to the next customer, unless something else on the page has it. */
export function useEnter(on: boolean, run: () => void) {
  const latest = useRef(run); latest.current = run
  useEffect(() => { if (!on) return; const hear = (event: KeyboardEvent) => { if (event.key === 'Enter' && !event.defaultPrevented && document.activeElement === document.body) latest.current() }; window.addEventListener('keydown', hear); return () => window.removeEventListener('keydown', hear) }, [on])
}
/** The receipt on the glass, alone on the paper of a receipt printer. */
export function printSlip(): void {
  const slip = document.querySelector('.ws-till-slip')
  if (!slip) return
  const paper = document.createElement('div')
  paper.className = 'ws-till-paper'; paper.append(slip.cloneNode(true)); document.body.append(paper)
  window.addEventListener('afterprint', () => paper.remove(), { once: true })
  printOn('80mm')
}

/** Keep navigation and clearing the counter on the committed side of checkout. */
export function useTillAction() {
  const box = useBox(), { toast } = useToast()
  return async <T>(stage: (draft: Box) => T, done: (result: T) => void | Promise<void> = () => {}, mode?: 'online') => {
    try { await done(await checkout(box, stage, mode)) }
    catch (error) { toast({ type: 'error', title: error instanceof Error ? error.message : String(error) }) }
  }
}
/** A row that is one wide button, for `Button`: what it is on the left, its price on the right, and as many lines as the name needs. Said in classes, because the button's own classes win over a sheet. */
export const ROW = 'h-auto max-sm:h-auto min-w-0 shrink justify-between px-1 py-2 text-start whitespace-normal'
