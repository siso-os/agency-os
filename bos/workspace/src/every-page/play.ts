// origin: siso build. The round that goes by itself: what the page is for, its three steps with the light on each, and on to the next page. Whoever presses
// something on the page has it back at once.
import { useEffect, useRef, useSyncExternalStore } from 'react'
import { howIs, howOver, showHow } from './how.ts'
import { talks } from './voice.ts'

let on = false
const hears = new Set<() => void>()
export const play = (next: boolean) => { if (next !== on) { on = next; for (const run of [...hears]) run() } }
export const usePlays = () => useSyncExternalStore((run) => { hears.add(run); return () => { hears.delete(run) } }, () => on, () => false)

/** As long as it takes to read it in peace. */
export const readIn = (text: string) => Math.min(9_000, Math.max(2_600, 1_000 + text.trim().split(/\s+/).length * 260))
const lamp = () => document.querySelector<HTMLElement>('.driver-popover')

/** `said`: what the card of this page says, once it is there. */
export function usePlay(at: string, said: string | undefined, next: () => void): boolean {
  const plays = usePlays(), way = useRef(next); way.current = next
  useEffect(() => {
    if (!plays || said === undefined) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const wait = (ms: number, run: () => void) => { timer = setTimeout(run, ms) }, on = () => { howOver(); way.current() }
    const step = (tries = 0): void => {
      const here = lamp()
      if (!here) return howIs() === at && tries < 14 ? wait(150, () => step(tries + 1)) : on()
      wait(readIn(here.querySelector('.driver-popover-description')?.textContent ?? ''), () => { lamp()?.querySelector<HTMLElement>('.driver-popover-next-btn')?.click(); wait(420, step) })
    }
    if (howIs() === at) step(); else {
      // What the card says is heard to its end, also where it is read sooner.
      const heard = (): void => (talks() ? wait(250, heard) : (showHow(at), wait(300, step)))
      wait(700 + readIn(said), heard)
    }
    return () => clearTimeout(timer)
  }, [plays, at, said])
  useEffect(() => {
    if (!plays) return
    const theirs = (event: PointerEvent) => { if (!(event.target as Element).closest?.('.ws-every, .ws-every-card, .driver-popover')) play(false) }
    addEventListener('pointerdown', theirs, true); return () => removeEventListener('pointerdown', theirs, true)
  }, [plays])
  return plays
}
