// uihub: siso:bos-stage
// One thing you can almost pick up: the still picture stands there at once, and where the screen and the person allow it the solid thing takes its place, turns
// in once and then looks after the pointer. Ours (a cup, a gift, a key) are made of a few lines in the look's own colours; `src` shows any plain .glb.
import { useRef, type CSSProperties, type ReactNode } from 'react'
import { Scene, type SceneName } from '../art/scenes.tsx'
import type { ThingName } from './things.ts'
import { useStage, type Rest } from './use-stage.ts'
import './stage.css'

/** The drawn scene each of ours stands in, and where in it: the middle of the thing and how much room it takes, in the scene's own measure (160 by 116). */
const OURS: Record<ThingName, { scene: SceneName; x: number; y: number; size: number; rest: Rest }> = {
  cup: { scene: 'win', x: 80, y: 56, size: 112, rest: { round: -14, tip: 12 } },
  gift: { scene: 'gift', x: 80, y: 57, size: 122, rest: { round: 20, tip: 22 } },
  key: { scene: 'key', x: 84, y: 58, size: 108, rest: { round: -24, tip: 6 } },
}
const SIDE: Rest = { round: -28, tip: 14 }

export type StageProps = { width?: number; className?: string } & (
  | { thing: ThingName }
  | { /** Where the model is: a .glb of 6 MB at most. */ src: string; /** What it is, for whoever cannot see it. */ alt: string; /** Its picture, there from the first moment. */ still: ReactNode; rest?: Rest })

export function Stage(props: StageProps) {
  const host = useRef<HTMLSpanElement>(null), { width = 200, className } = props, ours = 'thing' in props ? OURS[props.thing] : undefined, given = 'src' in props ? props : undefined
  const live = useStage(host, ours && 'thing' in props ? { thing: props.thing, rest: ours.rest } : { src: given!.src, rest: given!.rest ?? SIDE, turnable: true })
  return <span ref={host} className={['bos-solid', className].filter(Boolean).join(' ')} data-live={live || undefined} data-given={given ? '' : undefined} style={{ '--wide': `${width}px`, ...(ours ? { '--x': ours.x, '--y': ours.y, '--size': ours.size } : {}) } as CSSProperties} {...(given ? { role: 'img', 'aria-label': given.alt, ...(live ? { tabIndex: 0 } : {}) } : { 'aria-hidden': true })}>
    {ours ? <Scene name={ours.scene} width={width} /> : <span className="bos-solid-still">{given!.still}</span>}<canvas />
  </span>
}
