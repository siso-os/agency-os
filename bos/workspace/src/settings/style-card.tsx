// origin: siso build. One style, drawn small in the business's own colour: the frame, a heading in its letters, a button and three rows with
// the corners and the air they would have.
import type { MouseEvent } from 'react'
import { STYLES, worn, type Style } from '@siso-blocks/bos'
import './style-card.css'

export function StyleCard({ id, look, second, name, on, onPick }: { id: Style; look: string; second?: string; name: string; on: boolean; onPick: (event: MouseEvent<HTMLElement>) => void }) {
  const cut = STYLES[id]
  return (
    <button type="button" className="ws-style" data-style={id} aria-pressed={on} onClick={onPick}>
      <span aria-hidden="true" {...worn(look, cut.letters, { corners: cut.corners, sheet: cut.sheet, ...(second ? { second } : {}) })} data-frame={cut.frame} data-air={cut.spacing}>
        <i><i /><i /><i /></i>
        <span><b>{name}</b><em /><i><i /><i /></i><i><i /><i /></i><i><i /><i /></i></span>
      </span>
      {name}
    </button>
  )
}
