// origin: siso build. The tab of Home is a piece of the picture under it: its colours while no picture has said them, and when it is the page's again.
import { useLayoutEffect, type RefObject } from 'react'

/** The colours of the hour, until the picture says them itself. */
export const FOOT = 'linear-gradient(90deg, var(--h-deep) 30%, var(--h-top) 90%)'
/** Gives the tab the colours of the picture under it, and how much shade white words need on them. Until a picture has said that, enough for a bright day. */
export function wearFoot(frame: HTMLElement | undefined, foot: string, shade = .42): void { frame?.style.setProperty('--ws-sky-foot', foot); frame?.style.setProperty('--ws-tab-shade', String(shade)) }
/** Takes them off again, unless another picture has the tab by now. */
export function dropFoot(frame: HTMLElement | undefined, foot?: string): void { if (frame && (!foot || frame.style.getPropertyValue('--ws-sky-foot') === foot)) for (const name of ['--ws-sky-foot', '--ws-tab-shade']) frame.style.removeProperty(name) }
export const frameOf = (at: HTMLElement | null) => at?.closest<HTMLElement>('.ws-skied') ?? undefined
/** At rest the picture itself is seen in the tab. As soon as the page moves, the words on the picture would pass behind the tab's own: then only its
 *  colours stand there (`data-moved`), and once the picture is scrolled away the tab belongs to the page again (`data-past`). */
export function untilPast(at: HTMLElement, frame: HTMLElement | undefined): () => void {
  const gone = new IntersectionObserver(([one]) => { frame?.toggleAttribute('data-past', !!one && !one.isIntersecting && one.boundingClientRect.top < 0) }, { rootMargin: '-98px 0px 0px' })
  const page = at.closest<HTMLElement>('.ws-home, .ws-ol-big'), move = () => frame?.toggleAttribute('data-moved', (page?.scrollTop ?? 0) > 10)
  page?.addEventListener('scroll', move, { passive: true }); move()
  gone.observe(at); return () => { gone.disconnect(); page?.removeEventListener('scroll', move); frame?.removeAttribute('data-past'); frame?.removeAttribute('data-moved') }
}
/** For a picture that tells no colours (a painted ground, a thing on a plain colour): the tab is a piece of it at rest, and the page's as soon
 *  as the page moves. `side`: the picture is a light or a dark one, so how much shade the tab's white words need. */
export function useTabOn(at: RefObject<HTMLElement | null>, side: 'light' | 'dark' | undefined): void {
  useLayoutEffect(() => {
    const frame = frameOf(at.current)
    if (!frame || !side) return
    frame.dataset.tabOn = side; const here = untilPast(at.current!, frame)
    return () => { here(); delete frame.dataset.tabOn }
  }, [side])
}
