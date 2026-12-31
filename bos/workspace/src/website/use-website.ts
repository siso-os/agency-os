// origin: siso build. A website while it is read: what has come of it so far, one thing after the other so an eye can follow, and the
// business that tries it on.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useBox } from '../base/box.ts'
import type { Source } from '../base/model.ts'
import { bring, type Found } from './bring.ts'
import { isSample, reachSample } from './samples.ts'
import { tryOn, type Trying, type Ways, type Worn } from './try-on.ts'

export interface Reading { found: Found | null; /** All of it is here. */ done: boolean; /** Why nothing came. */ wrong: string }
const NONE: Reading = { found: null, done: false, wrong: '' }
/** The three made-up websites are here; any other is fetched by whoever stands behind this page. */
export const reaches = (source: Source, alone: string): NonNullable<Source['reach']> => async (address) => { if (isSample(address)) return reachSample(address); if (!source.reach) throw new Error(alone); return source.reach(address) }

/** How long one kind of thing is looked at before the next comes, ms. */
const LOOKED = 420
/** `run` draws what came: the first colour runs out over the page, the rest is simply there. */
export function useReading(address: string | undefined, turn: number, alone: string, run: (change: () => void, dressed: boolean) => void): Reading {
  const { source } = useBox(), [now, setNow] = useState<Reading>(NONE), draw = useRef(run); draw.current = run
  useEffect(() => {
    setNow(NONE); if (!address) return
    let off = false, last: Found | null = null
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches, wait = () => new Promise<void>((over) => { setTimeout(over, still ? 0 : LOOKED) })
    // The field is still on its way here.
    let line = wait()
    const tell = (found: Found) => { line = line.then(async () => {
      if (off) return
      const dressed = found.colours[0] !== last?.colours[0], fresh = !last || dressed || !last.photos.length !== !found.photos.length; last = found
      draw.current(() => { setNow({ found, done: false, wrong: '' }) }, dressed); if (fresh) await wait()
    }) }
    bring(address, reaches(source, alone), tell).then(() => line).then(() => { if (!off) setNow((one) => ({ ...one, done: true })) }, (error: Error) => { if (!off) setNow({ found: null, done: true, wrong: error.message }) })
    return () => { off = true }
  }, [address, turn, source, alone])
  return now
}
/** The business with all of it on, made again only when it begins as something else. */
export function useTrying(trade: string | undefined, rows: boolean, worn: Worn, ways: Ways): Trying | null {
  const box = useBox(), [copy, setCopy] = useState<Trying | null>(null), on = useRef({ worn, ways }); on.current = { worn, ways }
  useEffect(() => { let off = false; void tryOn(box, trade, rows, worn.currency).then((one) => { if (off) return; one.wear(on.current.worn, on.current.ways); setCopy(one) }); return () => { off = true } }, [box, trade, rows, worn.currency])
  const said = JSON.stringify([worn.name, worn.line, worn.look, worn.logo?.url, worn.letters, worn.ground?.length, worn.ground?.slice(-40), ways])
  // Before it is drawn, so a colour that runs out over the page has it on already.
  useLayoutEffect(() => { copy?.wear(on.current.worn, on.current.ways) }, [copy, said])
  return copy
}
