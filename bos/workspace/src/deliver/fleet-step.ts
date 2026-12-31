// origin: siso build. One press on a page about the fleet: the rules are asked, the step is sent, and only when the server has it does the page say so. What
// was typed stays where it is while it goes and when it is refused.
import { useCallback, useState } from 'react'
import { useToast } from '@siso-blocks/bos/ui'
import { useBox, useHouse } from '../base/box.ts'
import { readNumber } from '../base/number.ts'
import type { FleetNo, FleetWhy } from './fleet.ts'
import { fleetNoSays } from './fleet-no.ts'
import { useF } from './fleet-say.ts'
import { took } from './took.ts'

export interface Step<T> { /** What is done; a no when the rules will not have it. */ act: () => T | FleetNo | Promise<T | FleetNo>; /** It is still there once the server answered. */ stands: (made: T) => boolean; says: string | ((made: T) => string); then?: (made: T) => void }
export interface Stop { is?: FleetWhy; says: string }
export function useStep() {
  const box = useBox(), { lang } = useHouse(), t = useF(), { toast } = useToast(), [busy, setBusy] = useState(false), [stop, setStop] = useState<Stop>()
  const run = useCallback(async <T,>({ act, stands, says, then }: Step<T>) => {
    setBusy(true); setStop(undefined)
    try {
      const made = await act()
      if (made && typeof made === 'object' && 'is' in made) { setStop({ is: (made as FleetNo).is, says: fleetNoSays(lang, made as FleetNo) }); return false }
      const end = await took(box, () => stands(made as T))
      if (end.is === 'refused') { setStop({ says: end.why || t.refused }); return false }
      toast({ type: end.is === 'saved' ? 'success' : 'info', title: end.is === 'waits' ? t.waits : typeof says === 'string' ? says : says(made as T) })
      then?.(made as T)
      return true
    } catch (error) {
      setStop({ says: error instanceof Error && error.message ? error.message : t.refused }); return false
    } finally { setBusy(false) }
  }, [box, lang, t, toast])
  return {
    busy, stop, run, clear: () => setStop(undefined), say: (says: string, is?: FleetWhy) => setStop({ says, ...(is ? { is } : {}) }),
    /** The words for one field, when that field is what stopped it. */
    wrong: (...of: FleetWhy[]) => (stop?.is && of.includes(stop.is) ? stop.says : undefined),
    /** The words that belong to no field on the page. */
    rest: (...of: FleetWhy[]) => (stop && !(stop.is && of.includes(stop.is)) ? stop.says : undefined),
  }
}
/** Whole kilometres as somebody writes them: "45.180", "45,180", "45180". NaN when it is not one number. */
export const kmOf = (text: string): number => { const n = readNumber(text); return Number.isSafeInteger(n) ? n : NaN }
/** Litres to the thousandth. */
export const mlOf = (text: string): number => { const n = readNumber(text); return Number.isFinite(n) ? Math.round(n * 1000) : 0 }
