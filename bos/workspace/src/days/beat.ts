// origin: siso build. Says once a minute that somebody is at it: only while the window is in front of them and they touched something in
// the last two minutes. What they touched stays in this window: all that goes out is that there was one more minute.
import type { DaysSource } from './days.ts'

export const EVERY = 60_000, STILL = 120_000
const SIGNS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll'] as const
export function keepBeat(days: Pick<DaysSource, 'beat'>, page: Document = document, now: () => number = Date.now): () => void {
  let used = now(), said = -Infinity
  const say = () => { const at = now(); if (page.visibilityState !== 'visible' || at - used > STILL || at - said < EVERY - 1_000) return; said = at; days.beat() }
  // Whoever comes back after a while is counted from the moment they do.
  const sign = () => { const was = used; used = now(); if (used - was > STILL) say() }
  for (const one of SIGNS) page.addEventListener(one, sign, { passive: true, capture: true })
  const timer = setInterval(say, EVERY); page.addEventListener('visibilitychange', say); say()
  return () => { clearInterval(timer); page.removeEventListener('visibilitychange', say); for (const one of SIGNS) page.removeEventListener(one, sign, { capture: true }) }
}
