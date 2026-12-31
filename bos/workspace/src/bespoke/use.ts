// origin: siso build. What the pages of things made to order read, anew when something of it changes, and how a finished piece gets from the camera into it.
import { useMemo, useRef, useState } from 'react'
import { useNow } from '@siso-blocks/bos'
import { useAll, useBox } from '../base/box.ts'
import type { Box } from '../base/box.ts'
import { newId, type Commission } from '../base/model.ts'
import { dayIn, zoneOf } from '../calendar/times.ts'
import { useKept } from '../files/use-kept.ts'
import { tillOf } from '../order-rules/pay.ts'
import { outHref } from '../doors/keys.ts'
import { moneyOf, show, type Money } from './piece.ts'

export function usePieces() {
  const box = useBox(), all = useAll('commission'), orders = useAll('order'), payments = useAll('payment'), bills = useAll('bill'), today = dayIn(useNow(60_000), zoneOf(box))
  const money = useMemo(() => { const till = tillOf(box); return new Map<string, Money>(all.map((one) => [one.id, moneyOf(box, one, till)])) }, [box, all, orders, payments, bills])
  return { all, money, today }
}
export type Pieces = ReturnType<typeof usePieces>
/** So much of it is paid, from 0 to 1; nothing where there is no sum to speak of. */
export const paidPart = (money: Money | undefined): number | undefined => (money?.is === 'known' && money.worth > 0 ? Math.max(0, Math.min(1, money.paid / money.worth)) : undefined)
/** The address their page has for them, whole. */
export const linkOf = (box: Box, key: string) => { const at = outHref(key, !!box.source.rules); return at.startsWith('/') ? `${location.origin}${at}` : `${location.origin}${location.pathname}${at}` }
export const useFile = (id: string | undefined) => { const box = useBox(), one = box.one('file', id); return useKept(id ? one ?? { id } : undefined) }
const MOST = 50_000_000
/** A picture or a film becomes a file of ours, and the newest version of the piece. */
export function usePutUp(one: Commission) {
  const box = useBox(), input = useRef<HTMLInputElement>(null), [busy, setBusy] = useState(false)
  const put = async (files: FileList | null): Promise<'big' | 'off' | 'read' | 'done' | undefined> => {
    const file = files?.[0]; if (!file) return
    const film = file.type.startsWith('video/'); if (file.size > MOST) return 'big'
    if (!box.source.keepFile) return 'off'
    setBusy(true)
    try { const id = newId(); await box.source.keepFile(id, file); box.put('file', { id, name: file.name || one.title, folder: null, type: file.type, size: file.size, by: box.me, at: Date.now() }); return show(box, one.id, { file: id, film }) ? 'read' : 'done' } catch { return 'read' } finally { setBusy(false) }
  }
  return { input, busy, put, ask: () => input.current?.click() }
}
/** The film on the page: which moment it stands at, and back to one. */
export function useFilm() { const film = useRef<HTMLVideoElement>(null); return { film, at: () => { film.current?.pause(); return Math.floor(film.current?.currentTime ?? 0) }, goTo: (sec: number) => { const one = film.current; if (!one) return; one.currentTime = sec; one.pause(); one.scrollIntoView({ block: 'nearest' }) } } }
