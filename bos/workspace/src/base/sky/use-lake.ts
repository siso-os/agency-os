// origin: siso build. The one canvas hung in the greeting that is on the page, and taken down again when the page goes: the tab of Home gets
// the colours of the sky it stands in, and gives them back once the picture is scrolled away.
import { useLayoutEffect, useReducer, useState, type RefObject } from 'react'
import { dayIn } from '../../calendar/clock.ts'
import { lakeOf, type Shown } from './draw.ts'
import { lightIn, lightVars } from './by-clock.ts'
import type { Mix } from './plates.ts'
import { wordsMove, wordsOn } from './said.ts'
import { FOOT, dropFoot, frameOf, untilPast, wearFoot } from './tab.ts'
import { shadeOn } from './use-own.ts'

export type Drawn = 'waits' | 'here' | 'never'
const SEEN = 'ws-sky-day'
/** True once a day on this device: then the sun comes to its place, and after that it simply stands there. */
const firstToday = (day: string) => { try { if (localStorage.getItem(SEEN) === day) return false; localStorage.setItem(SEEN, day); return true } catch { return false } }

// The complete Home can mount behind the opening screen. Give it the same painted canvas on release.
const waiting = new Set<() => void>()
function hang(at: HTMLElement, mix: Mix, brand: Shown['brand'], setDrawn: (now: Drawn) => void, retry: () => void): (() => void) | undefined {
  const lake = lakeOf(), frame = frameOf(at)
  if (!lake) { setDrawn('never'); return }
  if (lake.canvas.isConnected) {
    waiting.add(retry)
    return () => { waiting.delete(retry) }
  }
  lake.told = (painted, foot) => { setDrawn(painted ? 'here' : 'waits'); if (foot) wearFoot(frame, foot, shadeOn(foot)) }
  // The page before may have left the light of the hour here. Until the picture is painted, the tab has that too.
  if (frame && !lake.painted) { for (const [name, value] of Object.entries(lightVars(lightIn(mix), brand))) frame.style.setProperty(name, value); wearFoot(frame, FOOT) }
  const quiet = wordsMove(at, () => lake.again()), here = untilPast(at, frame)
  at.append(lake.canvas); if (lake.painted) setDrawn('here')
  return () => {
    quiet(); here(); lake.told = undefined; lake.canvas.remove(); dropFoot(frame)
    for (const next of [...waiting]) next()
  }
}

/** The canvas in this element for as long as it is on the page. It paints again when the minute, the place or the look turns. `still`: the sun does not come to its place, it stands there. */
export function useLake(host: RefObject<HTMLElement | null>, mix: Mix, shown: Omit<Shown, 'words'>, still: boolean): Drawn {
  const [drawn, setDrawn] = useState<Drawn>('waits'), { at: now, world, zone, dark, brand, spot } = shown
  const [turn, retry] = useReducer((n: number) => n + 1, 0)
  useLayoutEffect(() => hang(host.current!, mix, brand, setDrawn, retry), [turn])
  useLayoutEffect(() => {
    const lake = lakeOf(), at = host.current
    if (!lake || !at?.contains(lake.canvas)) return
    lake.show({ ...shown, words: () => wordsOn(at) }, !still && !lake.painted && firstToday(dayIn(now, zone)))
  }, [turn, now, world, zone, dark, brand?.join(), spot.join(), still])
  return drawn
}
