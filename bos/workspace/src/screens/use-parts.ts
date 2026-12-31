// origin: siso build. What the parts of a screen listen to and how they move.
import { createContext, use, useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import { useAll, useBox } from '../base/box.ts'
import type { Part, PartOf, Row, Table } from '../base/model.ts'
import { dayStart } from '../base/words.ts'
import { DAY, timesOf, zoneOf } from '../calendar/times.ts'
import { owed } from '../inbox/owe.ts'
import { pack } from '../numbers/pack.ts'
import { rowsIn } from './say.ts'

type Rows = Extract<PartOf, { is: 'rows' }>
/** The row that is picked in each table, for the part that shows it in full. */
export interface Picks { at: Record<string, string>; pick: (table: string, row: string) => void; /** Tables with a part that shows the picked row. */ shows: Set<string>; /** The rows it is picked from. */ from?: ReadonlyMap<string, Rows>; /** One column: a long list is cut short, so the next part is not a mile away. */ few?: boolean }
export const PicksContext = createContext<Picks>({ at: {}, pick: () => {}, shows: new Set() })
export const usePicks = () => use(PicksContext)

export function useRows(what: Rows, table: Table | undefined): Row[] {
  const box = useBox(), all = useAll('row')
  return useMemo(() => (table ? rowsIn(box, what, table, all) : []), [box, table, what, all])
}

/** A line of lists with a row or two on them takes half the height, until there is more. One that somebody has drawn stays as it was drawn. */
export function useLow(parts: Part[]): Part[] {
  const box = useBox(), all = useAll('row'), threads = useAll('thread'), days = useAll('day')
  return useMemo(() => {
    const many = (what: PartOf): number => { if (what.is === 'waits') return owed(box, Date.now(), threads).length; if (what.is === 'today') return timesOf(days, dayStart(Date.now()), dayStart(Date.now()) + DAY, zoneOf(box)).length; const table = what.is === 'rows' && what.as === 'queue' ? box.one('table', what.table) : undefined; return table ? rowsIn(box, what as Rows, table, all).length : Infinity }
    const low = new Set(parts.flatMap(({ id, tall, set, what }) => (tall && !set && many(what) <= 2 ? [id] : [])))
    if (!low.size) return parts
    const lines = pack(parts, 12).bands.filter((band) => band.every((id) => low.has(id) || !parts.find((one) => one.id === id)!.tall)).flat()
    return parts.map((one) => (low.has(one.id) && lines.includes(one.id) ? { ...one, tall: undefined } : one))
  }, [box, parts, all, threads, days])
}

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
/** Things in a list go to their new place, and what is finished shrinks away instead of being gone. Each carries `data-id`. */
export function useFlow(list: RefObject<HTMLElement | null>, key: string) {
  const was = useRef(new Map<string, { at: HTMLElement; x: number; y: number; w: number; h: number }>())
  useLayoutEffect(() => {
    const box = list.current; if (!box) return
    const now = new Map<string, { at: HTMLElement; x: number; y: number; w: number; h: number }>()
    for (const at of box.querySelectorAll<HTMLElement>(':scope > [data-id]')) now.set(at.dataset.id!, { at, x: at.offsetLeft, y: at.offsetTop, w: at.offsetWidth, h: at.offsetHeight })
    if (was.current.size && !calm()) {
      for (const [id, one] of now) { const old = was.current.get(id); if (old && (old.x !== one.x || old.y !== one.y)) one.at.animate([{ transform: `translate(${old.x - one.x}px, ${old.y - one.y}px)` }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2, .85, .25, 1)' }) }
      const gone = [...was.current].filter(([id]) => !now.has(id)); if (gone.length < 6) for (const [, one] of gone) {
        const ghost = one.at.cloneNode(true) as HTMLElement; delete ghost.dataset.id; ghost.setAttribute('aria-hidden', 'true'); ghost.inert = true
        Object.assign(ghost.style, { position: 'absolute', insetInlineStart: `${one.x}px`, insetBlockStart: `${one.y}px`, inlineSize: `${one.w}px`, blockSize: `${one.h}px`, margin: '0', zIndex: '2', pointerEvents: 'none' }); box.append(ghost)
        ghost.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.86) translateY(-10px)' }], { duration: 260, easing: 'ease-in', fill: 'forwards' }).finished.then(() => { ghost.remove() }, () => { ghost.remove() })
      }
    }
    was.current = now
  }, [list, key])
}
