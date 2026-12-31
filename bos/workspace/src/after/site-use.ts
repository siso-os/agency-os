// origin: siso build. The photos of a place, read for a page: how one order's check stands, which orders wait, and one press that says "saved" only when the
// server has it. The pages only draw.
import { useMemo, useState } from 'react'
import { useNow } from '@siso-blocks/bos'
import { useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import type { Order } from '../base/model.ts'
import { day } from '../deliver/say.ts'
import { took } from '../deliver/took.ts'
import { dayKey } from '../fields/values.ts'
import type { SiteCheck, SiteCheckSlot } from './kinds.ts'
import { allPhotosIn, siteCheckBlocks, siteCheckFor } from './site-check.ts'
import { useSiteT } from './site-say.ts'

/** `ask`: nobody asked for photos. `photos`: some are missing. `look`: all are in, somebody has to look. `back`: sent back, new ones are awaited. `over`: the yes ran out. */
export type SiteState = 'ask' | 'photos' | 'look' | 'back' | 'good' | 'over'
export const dayOf = (at: number): string => day(dayKey(at))
export function stateOf(check: SiteCheck | undefined, now: number): SiteState {
  if (!check) return 'ask'
  if (check.rejected) return 'back'
  if (allPhotosIn(check).length) return 'photos'
  return !check.approved ? 'look' : check.approved.until <= now ? 'over' : 'good'
}
export interface Site { on: boolean; check?: SiteCheck; state: SiteState; missing: number; /** The order cannot go out because of it. */ holds: boolean; linkOver: boolean; items: { id: string; label: string; slots: (SiteCheckSlot & { src?: string })[] }[]; seen: boolean }
export function useSite(order: Order): Site {
  const box = useBox(), house = useHouse(), all = useAll('siteCheck'), now = useNow(60_000)
  return useMemo(() => {
    const check = siteCheckFor(box, order.id), on = !!house.siteCheck?.on, sold = order.state !== 'draft' && order.state !== 'cancelled'
    const items = (check?.items ?? []).map((item) => ({ id: item.id, label: item.label, slots: item.slots.map((slot) => ({ ...slot, ...(slot.photo ? { src: `/api/after/site-check-photo?id=${encodeURIComponent(check!.id)}&file=${encodeURIComponent(slot.photo)}` } : {}) })) }))
    return { on, ...(check ? { check } : {}), state: stateOf(check, now), missing: check ? allPhotosIn(check).length : 0, holds: siteCheckBlocks(box, order.id, now), linkOver: !!check && check.linkUntil <= now, items, seen: !!check || (on && sold && order.state !== 'over') }
  }, [box, house, all, order, now])
}

const FIRST: SiteState[] = ['look', 'over', 'back', 'photos', 'good']
export interface SiteLine { check: SiteCheck; order: Order; state: SiteState; missing: number }
/** The orders that have a check and are still to go out: the ones that wait for us first. */
export function useSites(): { lines: SiteLine[]; held: number; looks: number } {
  const box = useBox(), all = useAll('siteCheck'), orders = useAll('order'), house = useHouse(), now = useNow(60_000)
  return useMemo(() => {
    const lines = all.flatMap((check): SiteLine[] => { const order = box.one('order', check.order); return !order || order.state === 'over' || order.state === 'cancelled' ? [] : [{ check, order, state: stateOf(check, now), missing: allPhotosIn(check).length }] }).sort((a, z) => FIRST.indexOf(a.state) - FIRST.indexOf(z.state) || a.check.at - z.check.at)
    return { lines, held: lines.filter((one) => siteCheckBlocks(box, one.order.id, now)).length, looks: house.siteCheck?.on ? lines.filter((one) => one.state === 'look' || one.state === 'over').length : 0 }
  }, [box, all, orders, house, now])
}

/** One press: written, sent, and only then said. What was typed stays when it is refused. */
export function useSend() {
  const box = useBox(), t = useSiteT(), { toast } = useToast(), [busy, setBusy] = useState(false), [stop, setStop] = useState('')
  const send = async (write: () => void | Promise<unknown>, stands: () => boolean, says: string | (() => string), then?: () => void) => {
    setBusy(true); setStop('')
    try {
      await write()
      const end = await took(box, stands)
      if (end.is === 'refused') { setStop(end.why || t.refused); return }
      toast({ type: end.is === 'saved' ? 'success' : 'info', title: end.is === 'waits' ? t.waits : typeof says === 'string' ? says : says() })
      then?.()
    } catch (error) { setStop(error instanceof Error && error.message ? error.message : t.refused) } finally { setBusy(false) }
  }
  return { busy, stop, send, clear: () => setStop('') }
}
