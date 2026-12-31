// origin: workspace Home. The sections of the first page in the order somebody puts them, by the hand, the keys or a button.
import type { ReactNode } from 'react'
import { ArrowDown, ArrowUp, GripVertical } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { useBox } from '../base/box.ts'
import { useBoard } from '../numbers/use-board.ts'
import { usePersonal } from './use-personal.ts'
import { useWords } from './words.ts'

export type Pieces = Record<string, { name: string; content: ReactNode }>
export type Board = { ids: string[]; pieces: Pieces }

export function Order({ ids, pieces }: Board) {
  const box = useBox(), t = useWords(), { change, screen } = usePersonal()
  const move = (id: string, at: number) => {
    const next = ids.filter((other) => other !== id)
    next.splice(at, 0, id)
    change(`home.order.${screen}`, next)
  }
  const hands = useBoard(box, ids.map((id, order) => ({ id, order, wide: 12 })), (id, n, total) => `${pieces[id]?.name} · ${n}/${total}`, move, () => 26)
  return <>
    <div ref={hands.board} className="ws-personal-board">
      {ids.map((id, i) => {
        const name = pieces[id]!.name, held = hands.held?.id === id
        return <div key={id} data-held={held || undefined} style={{ order: hands.packed.places.get(id)?.y }}>
          <button type="button" onPointerDown={(e) => hands.grab(e, id, 'move')} onKeyDown={(e) => hands.keys(e, id)} aria-label={`${t.arrange} · ${name}`}><GripVertical aria-hidden="true" /><span>{name}</span></button>
          <Button variant="ghost" aria-label={`${t.up} · ${name}`} disabled={!i} onClick={() => move(id, i - 1)}><ArrowUp aria-hidden="true" /></Button>
          <Button variant="ghost" aria-label={`${t.down} · ${name}`} disabled={i === ids.length - 1} onClick={() => move(id, i + 1)}><ArrowDown aria-hidden="true" /></Button>
        </div>
      })}
    </div>
    <span className="sr-only" role="status">{hands.said}</span>
  </>
}
