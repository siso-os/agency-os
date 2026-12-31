// origin: siso build. Tells the customer's screen what stands on the counter, and gets back what they see. A counter that never had a screen says
// nothing: it costs a shop without one no traffic at all.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useBox, useHouse } from '../base/box.ts'
import { prepareTransferQr } from '../base/country-pack.ts'
import { AGAIN, checkedQr, shownOf, type Showing, type Shown } from './shown.ts'
import { useHere } from './use.ts'

const KEY = 'ws-till-screen', hears = new Set<() => void>()
/** Long enough that a figure typed in one go is one message, short enough that it feels at once. */
const WAITS = 160
const read = (till: string) => { try { return localStorage.getItem(`${KEY} ${till}`) === '1' } catch { return false } }
const listen = (hear: () => void) => { hears.add(hear); return () => { hears.delete(hear) } }
/** Whether this machine tells a screen, and the switch for it. Switched off, it takes what it said off the screen: from then on it says nothing there. */
export function useScreenOn(): [boolean, (on: boolean) => void] {
  const [here] = useHere(), { screen } = useBox().source, on = useSyncExternalStore(listen, () => read(here))
  return [on, (next) => { try { if (next) localStorage.setItem(`${KEY} ${here}`, '1'); else localStorage.removeItem(`${KEY} ${here}`) } catch { /* it stays as it was */ } for (const hear of hears) hear(); if (on && !next) void screen?.(here, NOTHING).catch(() => { /* A screen nobody speaks to goes empty by itself. */ }) }]
}
/** Can a code to pay by transfer be drawn here at all? */
export const useCodes = (): boolean => { const box = useBox(), { payto, currency } = useHouse(); return currency === 'VND' && !!payto && payto !== 'cash' && !!payto.number && !!(box.pack?.transferQr || box.localPack?.transferQr) }

/** What a screen is told while the switch is off: nothing of the sale. Its address comes back all the same. */
export const NOTHING: Showing = { stage: 'idle', basket: { lines: [] } }
export interface Told { shown?: Shown; url?: string; failed?: boolean }
/** `said` left out: somebody else is speaking. `always`: the answer is needed here, screen or not (the code beside the cashier); with the switch off no screen gets to see it. 'once': only the
 *  address is wanted, so it is asked for until it came and not said again every minute. */
export function useShown(said: Showing | undefined, always: boolean | 'once' = false): Told {
  const box = useBox(), house = useHouse(), [here] = useHere(), [on] = useScreenOn(), [told, setTold] = useState<Told & { of?: string }>({}), text = said ? JSON.stringify(said) : '', send = box.source.screen, turn = useRef(0), looks = !!box.still
  // Without a server the same is worked out on the spot.
  const local = useMemo((): Told | undefined => {
    if (send || !text) return undefined
    const one = JSON.parse(text) as Showing, shown = shownOf(one, house.currency, house.till?.round), qr = box.localPack?.transferQr, account = house.payto && house.payto !== 'cash' ? house.payto.number : ''
    const code = qr && account && one.transfer && one.number && shown.stage === 'pay' ? checkedQr(prepareTransferQr(qr, house, 'receipt', one.number, one.transfer, house.currency), one.transfer, account.trim()) : undefined
    return { shown: code ? { ...shown, qr: code } : shown }
  }, [send, text, house, box])
  useEffect(() => {
    if (!send || !text || looks || !(on || always)) return
    const mine = ++turn.current; let came = false
    const tell = () => { if (!came || always !== 'once') void send(here, { ...(JSON.parse(text) as Showing), ...(on ? {} : { aside: true as const }) }).then((back) => { came = true; if (turn.current === mine) setTold({ shown: back.shown, url: back.url, of: text }) }, () => { if (turn.current === mine) setTold({ failed: true, of: text }) }) }
    const first = setTimeout(tell, WAITS), again = setInterval(tell, AGAIN)
    // A phone that was put away says nothing meanwhile, and the code left the customer's screen: back in the hand it says so at once.
    const back = () => { if (!document.hidden) tell() }; document.addEventListener('visibilitychange', back)
    return () => { clearTimeout(first); clearInterval(again); document.removeEventListener('visibilitychange', back) }
  }, [send, text, here, on, always, looks])
  // An answer to what was said before is no answer: an old code must not stand beside a new sum.
  return local ?? (told.of === text ? told : { url: told.url })
}
