// uihub: siso:bos-cabinet
// A trophy cabinet: shelves with light from above. What was earned stands in it on a block of its own metal, the newest first; the next few
// stand beside it as an outline that fills from the foot up as somebody gets nearer. Pressing one hands it to the page (`onPick`), which
// lifts it out. It draws no order of people and knows none.
import type { CSSProperties, ReactNode } from 'react'
import { standOf } from './stands.ts'
import './cabinet.css'

export type CabinetFinish = 'bronze' | 'silver' | 'gold' | 'brand'
export interface CabinetItem {
  id: string; title: string; finish: CabinetFinish
  /** The thing itself: a clay object, a medal, any picture with nothing behind it. */ art: ReactNode
  /** Which clay thing it is: it then stands on its block exactly as the one that can be turned (TurningTrophy). */ thing?: string
  /** What stands under its name: the day it was earned, or how far it is. */ line?: string
  /** Theirs. */ got?: boolean
  /** How far it is, 0 to 1, when it is not theirs yet. */ progress?: number
}
export interface CabinetProps { items: CabinetItem[]; label: string; /** Said by each one that is not theirs yet: "Next". */ next: string; onPick?: (id: string, from: HTMLElement) => void; /** What stands on a shelf with nothing on it. */ empty?: ReactNode; /** The one that is out of it. */ picked?: string | null; className?: string }

export function Cabinet({ items, label, next, onPick, empty, picked, className }: CabinetProps) {
  if (!items.length) return empty ? <div className="aw-cab" data-empty="">{empty}</div> : null
  return (
    <ul className={className ? `aw-cab ${className}` : 'aw-cab'} aria-label={label}>
      {items.map((one) => (
        <li key={one.id} data-got={one.got ? '' : undefined} data-finish={one.finish} data-out={picked === one.id || undefined}>
          <button type="button" disabled={!onPick} onClick={(event) => onPick?.(one.id, event.currentTarget)} aria-label={[one.title, one.got ? one.line : [next, one.line].filter(Boolean).join(', ')].filter(Boolean).join('. ')}>
            <span className="aw-cab-stand"><TrophyArt art={one.art} thing={one.thing} got={one.got} progress={one.progress} /></span>
            <span className="aw-cab-plate"><b>{one.title}</b>{one.line ? <small>{one.line}</small> : null}</span>
          </button>
        </li>))}
    </ul>
  )
}
/** The thing on its block, as the studio sees it. Not theirs yet: its outline, with as much of it filled as they have done. */
export function TrophyArt({ art, thing, got, progress = 0, className }: Pick<CabinetItem, 'art' | 'thing' | 'got' | 'progress'> & { className?: string }) {
  const { art: at, pin } = standOf(thing)
  return (
    <span className={className ? `aw-trophy ${className}` : 'aw-trophy'} data-got={got ? '' : undefined} aria-hidden="true" style={{ '--aw-top': at.top, '--aw-art': at.size } as CSSProperties}>
      <span className="aw-trophy-block"><i /></span>
      {pin ? <i className="aw-trophy-pin" style={{ '--aw-top': pin.top, '--aw-high': pin.high, '--aw-wide': pin.wide } as CSSProperties} /> : null}
      <span className="aw-trophy-art">{got ? art : <><span className="aw-trophy-line">{art}</span><span className="aw-trophy-fill" style={{ '--aw-done': `${Math.round(progress * 100)}%` } as CSSProperties}>{art}</span></>}</span>
    </span>
  )
}
