// origin: siso build. Cards in columns: dragged from one to the next, or moved by a press where nothing can be dragged. What a card shows is the page's own.
import { useState, type ReactNode } from 'react'
import { ArrowRight } from 'lucide-react'
import { exact } from './type-over.tsx'
import { Pop } from './pop.tsx'
import './board.css'

export interface BoardCard { id: string; /** It stands too long. */ stale?: boolean; /** It stays where it is. */ still?: boolean; shows: ReactNode }
export interface BoardCol { id: string; name: string; line?: string; cards: BoardCard[]; total?: number; controls?: ReactNode }
export function Board({ label, cols, move, empty, onMove, onOpen }: { label: string; cols: BoardCol[]; /** "Move to". */ move: string; empty: string; onMove: (card: string, col: string) => void; onOpen: (card: string) => void }) {
  const [held, setHeld] = useState<string | null>(null), [over, setOver] = useState<string | null>(null)
  return (
    <div className="ws-sboard" role="region" aria-label={label}>
      {cols.map((col) => (
        <section key={col.id} className="ws-sboard-col" data-over={over === col.id || undefined}
          onDragOver={(event) => { event.preventDefault(); if (over !== col.id) setOver(col.id) }}
          onDragLeave={() => { if (over === col.id) setOver(null) }}
          onDrop={(event) => { event.preventDefault(); setOver(null); const id = held || event.dataTransfer.getData('text/plain'); if (id) onMove(id, col.id); setHeld(null) }}>
          <header><h3>{col.name} <small>{exact(col.total ?? col.cards.length)}</small></h3>{col.line === undefined ? null : <span>{col.line || '\u00a0'}</span>}</header>
          <ul>
            {col.cards.length ? col.cards.map((one) => (
              <li key={one.id} className="ws-sboard-card" data-stale={one.stale || undefined} draggable={!one.still} onDragStart={(event) => { setHeld(one.id); event.dataTransfer.setData('text/plain', one.id) }} onDragEnd={() => { setHeld(null); setOver(null) }}>
                <button type="button" className="ws-sboard-open" onClick={() => onOpen(one.id)}>{one.shows}</button>
                {one.still ? null : (
                  <div className="ws-sboard-move">
                    <Pop label={move} align="end" trigger={<button type="button" className="ws-quiet" aria-label={move}><ArrowRight aria-hidden="true" /></button>}>
                      {(close) => <div className="ws-sboard-picks">{cols.filter((each) => each.id !== col.id).map((next) => <button key={next.id} type="button" onClick={() => { onMove(one.id, next.id); close() }}>{next.name}</button>)}</div>}
                    </Pop>
                  </div>
                )}
              </li>
            )) : <li className="ws-sboard-empty">{empty}</li>}
          </ul>
          {col.controls}
        </section>
      ))}
    </div>
  )
}
