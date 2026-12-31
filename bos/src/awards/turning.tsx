// uihub: siso:bos-turning-trophy
// A trophy in the hand: it leans to the pointer, turns all the way round when it is dragged or flicked, and has its day and what it is for
// cut into the back of its block. How large it is says the page (`--aw-turning`). Drawn only while it moves. Without a graphics card the still picture stands there and turns no further.
import { useContext, type ReactNode } from 'react'
import type { Cut } from './turning-clay.ts'
import { Arrives } from './use-lift.ts'
import { useTurning } from './use-turning.ts'
import './turning.css'

export interface TurningTrophyProps {
  /** One of the clay things that can be turned. Any other one stays as `still`. */ name: string
  /** What is cut into its block. The front has its name, the back what it is for. */ cut: Omit<Cut, 'font'>
  /** The picture that stands there until it is drawn, and where it cannot be. */ still: ReactNode
  /** For whoever does not see it: what it is, and what is on its back. */ label: string
  /** "Turn it round" and "To the front". */ turn: string; back: string
  className?: string
}
/** Its metal is `data-finish` (bronze, silver, gold, brand) on whatever stands around it: without it, the colour of the look. */
export function TurningTrophy({ name, cut, still, label, turn, back, className }: TurningTrophyProps) {
  const { stage, canvas, ready, behind, flip, hands } = useTurning(name, cut, useContext(Arrives))
  return (
    <div ref={stage} className={['aw-turning', className].filter(Boolean).join(' ')} data-ready={ready ? '' : undefined}>
      <div className="aw-turning-stage" role="img" aria-label={label} tabIndex={ready ? 0 : undefined} {...hands}>
        <span className="aw-turning-still" aria-hidden="true">{still}</span><canvas ref={canvas} aria-hidden="true" />
      </div>
      <button type="button" className="aw-turning-flip" disabled={!ready} onClick={flip}>{behind ? back : turn}</button>
    </div>
  )
}
