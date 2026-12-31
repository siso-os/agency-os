// origin: siso build. The ear of the panel, as React sees it: one for as long as the panel is open, quiet again when it closes, and the line that moves with the voice.
import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react'
import { useBox, useHouse, type Box } from '../base/box.ts'
import { useKeep } from '../goods/use.ts'
import { earsOf, Hearing, openSound, type Lang } from './hear.ts'
import { spoken } from './spoken.ts'

/** Nothing may leave this business. A shop without a server keeps nothing at home but this page. */
export const keepsHome = async (box: Box) => { const rules = (await box.source.live?.between?.iceConfig?.())?.policy; return !!(rules?.zeroEgress || rules?.localOnly) }

/** Their own yes to being heard, on this device. */
export const useHears = () => useKeep<true>('hears')

export function useHearing(lang: Lang, onDone: (words: string) => void, fromSpace = true) {
  const box = useBox(), off = useHouse().hears === false, [allowed, allow] = useHears(), [own, setOwn] = useKeep<Lang>('hears-in'), at = useRef({ allowed, allow, off }); at.current = { allowed, allow, off }
  const [ear] = useState(() => new Hearing({
    makes: earsOf(), off: () => at.current.off, allowed: () => at.current.allowed === true, allow: (yes) => at.current.allow(yes ? true : undefined),
    home: () => keepsHome(box),
    // Pass the measured track straight to recognition. On older phones only the recognizer may hold the mic.
    ...(typeof globalThis.navigator?.mediaDevices?.getUserMedia === 'function' && typeof AudioContext !== 'undefined' ? { sound: openSound } : {}),
  }))
  useSyncExternalStore(ear.subscribe, ear.now); ear.onDone = onDone
  const into = own ?? lang, held = useSyncExternalStore(spoken.subscribe, spoken.now) && fromSpace, was = useRef(false)
  useEffect(() => { if (held && !was.current) void ear.hold(into); else if (!held && was.current) ear.release(); was.current = held }, [held, ear, into])
  useEffect(() => () => { ear.drop() }, [ear])
  // Switched off while somebody speaks: it stops hearing there and then.
  useEffect(() => { if (off) ear.drop() }, [off, ear])
  return { ear, into, turn: (next: Lang) => { setOwn(next); if (ear.on) { ear.drop(); ear.press(next) } } }
}

/** A line of the last seconds, newest at the end. It is drawn past React, and only from what was measured. */
export function useWave(at: RefObject<HTMLElement | null>, level: () => number) {
  useEffect(() => {
    const box = at.current; if (!box) return
    const bars = [...box.children] as HTMLElement[], had: number[] = bars.map(() => 0), every = matchMedia('(prefers-reduced-motion: reduce)').matches ? 240 : 55
    let frame = 0, last = 0, top = 0
    const go = (now: number) => { top = Math.max(top, level()); if (now - last >= every) { last = now; had.shift(); had.push(top); top = 0; for (const [n, one] of bars.entries()) one.style.setProperty('--loud', had[n]!.toFixed(2)) } frame = requestAnimationFrame(go) }
    frame = requestAnimationFrame(go); return () => cancelAnimationFrame(frame)
  }, [at, level])
}
