// origin: siso build. How moving a business in stands, asked again as long as something runs, and the file sent up piece by piece.
import { useCallback, useEffect, useRef, useState } from 'react'
import { useBox } from '../base/box.ts'
import { Away, Unsure } from '../base/model.ts'
import { PIECE, type MovingNow, type MovingSource } from './names.ts'

const OFTEN = 1_200
/** The same file chosen twice goes on where it stopped. */
const markOf = (file: File) => `${file.name.slice(0, 120)}|${file.size}|${file.lastModified}`
export function useMoving() {
  const { source } = useBox(), desk = source.moving, [now, setNow] = useState<MovingNow | null>(null), [away, setAway] = useState(false), [up, setUp] = useState<{ name: string; done: number; size: number } | null>(null), [wrong, setWrong] = useState(''), [asks, setAsks] = useState<{ none: boolean; on: () => void } | null>(null)
  const ran = useRef(''), stop = useRef(false), there = useRef(true)
  useEffect(() => { there.current = true; return () => { there.current = false; stop.current = true } }, [])
  const take = useCallback((next: MovingNow | null) => {
    if (!there.current) return
    const wrote = ran.current; ran.current = next?.doing && next.doing.what !== 'look' && next.doing.what !== 'changes' ? next.doing.what : ''
    setNow(next); setAway(false)
    // Everything on this page was read from the business as it was: it is read again, and this place says how it went.
    if (wrote && !next?.doing && next?.last?.ok) location.reload()
  }, [])
  const load = useCallback(async () => { try { take(desk ? await desk.look() : null) } catch (error) { if (error instanceof Away) setAway(true); else if (there.current) setWrong((error as Error).message) } }, [desk, take])
  useEffect(() => { void load() }, [load])
  useEffect(() => { if (!now?.doing && !away) return; const every = setInterval(() => { void load() }, OFTEN); return () => clearInterval(every) }, [!!now?.doing, away, load])
  /** Does one thing. Asked who they are first, it goes on by itself after that. */
  const does = useCallback(async (run: (desk: MovingSource) => Promise<MovingNow>, then?: () => void): Promise<void> => {
    if (!desk) return
    setWrong('')
    try { const next = await run(desk); setAsks(null); take(next); then?.() } catch (error) { if (error instanceof Unsure) setAsks({ none: !!error.none, on: () => { void does(run, then) } }); else { setAsks(null); setWrong((error as Error).message) } }
  }, [desk, take])
  const send = async (file: File) => {
    if (!desk) return
    const of = { name: file.name.slice(0, 200), mark: markOf(file), size: file.size }, had = now?.file, begins = had && had.mark === of.mark && had.bytes < had.size ? had.bytes : 0
    stop.current = false; setWrong(''); setUp({ name: of.name, done: begins, size: of.size })
    try {
      let next: MovingNow | null = null
      for (let at = begins; at < file.size && !stop.current; at += PIECE) {
        // A line that breaks for a moment costs a piece, not the file.
        for (let tries = 0; ; tries++) try { next = await desk.piece(of, at, file.slice(at, at + PIECE)); break } catch (error) { if (!(error instanceof Away) || tries >= 4 || stop.current) throw error; await new Promise((done) => setTimeout(done, 1000 * 2 ** tries)) }
        if (there.current) setUp({ name: of.name, done: Math.min(file.size, at + PIECE), size: of.size })
      }
      if (next) take(next)
      if (next && !stop.current) await does((desk) => desk.would('in', {}))
    } catch (error) { if (there.current) setWrong((error as Error).message) } finally { if (there.current) setUp(null) }
  }
  return { now, away, up, wrong, asks, does, send, halt: () => { stop.current = true }, forget: () => setAsks(null), file: desk?.file ?? '' }
}
