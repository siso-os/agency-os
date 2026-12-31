// origin: siso build. The parts of a screen where they stand: beside each other as wide as was asked, high enough to fill the window,
// under each other on a phone. A grip moves one, its edge makes it wider or higher; while a screen is made the whole part is the grip.
import { useMemo, useRef, useState, type CSSProperties } from 'react'
import { GripVertical, Unlink, X } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Catch } from '../base/catch.tsx'
import type { Part } from '../base/model.ts'
import { GAP, useBoard } from '../numbers/use-board.ts'
import { highIn, useRoom } from './hooks.ts'
import { PartBody, PressButton } from './parts.tsx'
import { partsOf, saysPart } from './say.ts'
import { PicksContext, useLow, type Picks } from './use-parts.ts'
import { useT } from './words.ts'

const big = (words: string) => words.replace(/^./, (one) => one.toUpperCase())
export interface StageProps { id: string; /** All of it is seen at once. */ fits?: boolean; /** Whoever looks may move the parts. */ may?: boolean
  /** While it is made: a press on a part speaks of the part and not of what is in it. */ making?: { lit?: string; onLit: (part?: string) => void; onOff: (part: string) => void; onMoved: () => void } }
export function Stage({ id, fits, may, making }: StageProps) {
  const box = useBox(), t = useT(), { lang } = useHouse(), all = useAll('part'), parts = useLow(useMemo(() => partsOf(all, id).filter((one) => one.what.is !== 'press'), [all, id])), board = useRef<HTMLDivElement | null>(null), room = useRoom(board)
  const named = (one: Part) => big(saysPart(box, one.what, lang)), hands = useBoard(box, parts, (part, n, many, wide) => { making?.onMoved(); return t.place.replace('{name}', named(box.one('part', part)!)).replace('{n}', String(n)).replace('{all}', String(many)).replace('{wide}', String(wide)) }, 'part', highIn(room, fits))
  const { packed, held, width, row, said, grab, keys, dragged } = hands, flows = packed.cols === 1, cell = (width + GAP) / packed.cols, step = row + GAP, slot = held?.how === 'move' ? packed.places.get(held.id) : undefined
  // Two figures that follow each other share a line on a phone.
  const pairs = useMemo(() => { const out = new Set<string>(); if (flows) for (let n = 1; n < parts.length; n += 1) { const [a, z] = [parts[n - 1]!, parts[n]!]; if (!out.has(a.id) && [a, z].every(({ what }) => what.is === 'number' && what.as === 'number')) { out.add(a.id); out.add(z.id) } } return out }, [parts, flows])
  const [at, setAt] = useState<Record<string, string>>({}), shows = useMemo(() => new Set(parts.flatMap(({ what }) => (what.is === 'picked' ? [what.table] : []))), [parts]), from = useMemo(() => new Map(parts.flatMap(({ what }) => (what.is === 'rows' ? [[what.table, what] as const] : [])).reverse()), [parts]), picks = useMemo<Picks>(() => ({ at, shows, from, few: flows, pick: (table, one) => setAt((was) => ({ ...was, [table]: one })) }), [at, shows, from, flows])
  return (
    <PicksContext value={picks}>
      <div ref={(on) => { board.current = on; hands.board.current = on }} className="ws-scr-parts" data-flows={flows || undefined} data-held={held?.how} data-making={making ? '' : undefined} style={flows ? undefined : { blockSize: Math.max(0, packed.rows * step - GAP) }} onClickCapture={(event) => { if (dragged()) { event.preventDefault(); event.stopPropagation() } }}>
        {width ? parts.map((one, n) => { const spot = packed.places.get(one.id)!, up = held?.id === one.id && held.how === 'move'; return (
          <article key={one.id} data-part={one.id} data-is={one.what.is} data-as={'as' in one.what ? one.what.as : undefined} data-half={pairs.has(one.id) || undefined} data-up={up || undefined} data-sized={(held?.id === one.id && held.how === 'size') || undefined} data-lit={making?.lit === one.id || undefined} aria-label={named(one)}
            style={{ '--i': n, ...(flows ? {} : { inlineSize: spot.w * cell - GAP, blockSize: spot.h * step - GAP, transform: up ? `translate(${held.x}px, ${held.y}px)` : `translate(${spot.x * cell}px, ${spot.y * step}px)` }) } as CSSProperties}
            onPointerEnter={making && (() => making.onLit(one.id))} onPointerLeave={making && (() => making.onLit(undefined))}>
            <div className="ws-scr-part" inert={!!making}><Catch at={JSON.stringify(one.what)} notice={(again) => <p className="ws-scr-empty"><Unlink aria-hidden="true" />{t.broke}<Button size="sm" variant="outline" onClick={again}>{t.again}</Button></p>}><PartBody part={one} /></Catch></div>
            {making ? <><span className="ws-scr-whole" aria-hidden="true" onPointerDown={(event) => { if (!flows) grab(event, one.id, 'move') }} /><button type="button" className="ws-scr-off" aria-label={`${t.off}: ${named(one)}`} title={t.off} onKeyDown={(event) => keys(event, one.id)} onClick={() => making.onOff(one.id)}><X aria-hidden="true" /></button></> : null}
            {may && !making && !flows ? <button type="button" className="ws-scr-grip" aria-label={`${t.move}: ${named(one)}`} title={t.move} onKeyDown={(event) => keys(event, one.id)} onPointerDown={(event) => grab(event, one.id, 'move')}><GripVertical aria-hidden="true" /></button> : null}
            {may && !flows ? <span className="ws-scr-edge" aria-hidden="true" title={t.size} onPointerDown={(event) => { event.stopPropagation(); event.preventDefault(); grab(event, one.id, 'size') }} /> : null}
          </article>) }) : null}
        {slot ? <i className="ws-scr-slot" style={{ inlineSize: slot.w * cell - GAP, blockSize: slot.h * step - GAP, transform: `translate(${slot.x * cell}px, ${slot.y * step}px)` }} /> : null}
      </div>
      <p className="sr-only" aria-live="polite">{said}</p>
    </PicksContext>
  )
}
/** What one press does here, as large buttons. */
export function Presses({ id, still }: { id: string; still?: boolean }) {
  const all = useAll('part'), some = useMemo(() => partsOf(all, id).flatMap(({ id, what }) => (what.is === 'press' ? [{ id, what }] : [])), [all, id])
  return some.length ? <div className="ws-scr-presses" inert={still}>{some.map((one) => <PressButton key={one.id} words={one.what.words} does={one.what.does} />)}</div> : null
}
