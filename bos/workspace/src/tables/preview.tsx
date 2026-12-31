// origin: siso build. The view supplies its actual unfolded order, including repeated group occurrences.
// The same grid or phone list stays mounted while the preview is open.
import { useLayoutEffect, useMemo, useRef, type MouseEvent, type ReactNode } from 'react'
import { LookFrame, PreviewFields, useLook, usePreviewAccess } from '../base/records.tsx'
import { useBox } from '../base/box.ts'
import { rowName } from '../base/links.ts'
import type { Row, Table, View } from '../base/model.ts'
import { standing, useShown } from './shown.ts'
import { to } from '../base/words.ts'

export function usePreview(table: Table, view: View, order: Row[], keys: string[], small: boolean | undefined, restore: (at: number) => void) {
  const box = useBox(), allowed = usePreviewAccess()
  useShown(table, view, small ? undefined : order)
  const { index, pick, close } = useLook(keys, restore, undefined, at => allowed(order[at]!)), row = order[index]
  function wrap(list: ReactNode, reveal?: (at: number) => void) {
    if (small) return list
    return <LookFrame key={box.me} view={view.name} detail={row && <PreviewFields key={row.id} table={table} row={row} />}
      title={row ? rowName(box, row.id) || table.one : ''} href={row ? to('tables', table.id, 'row', row.id) : ''}
      index={index} count={order.length} onPick={n => { pick(n); reveal?.(n) }} onClose={close}>{list}</LookFrame>
  }
  return { index, pick, wrap, close }
}

/** A board, a gallery, a calendar or a timeline: a press on one of its rows opens that row beside it, and the view stays where it is. With a key
 *  held, or for a row this person may not look into, the link does what a link does. */
export function Beside({ table, view, rows, children }: { table: Table; view: View; rows: Row[]; children: ReactNode }) {
  const box = useBox(), allowed = usePreviewAccess(), root = useRef<HTMLDivElement>(null), href = (row: Row) => to('tables', table.id, 'row', row.id)
  const order = useMemo(() => standing(box, table, view, rows), [box, table, view, rows]), keys = useMemo(() => order.map((row) => row.id), [order])
  const cardOf = (at: number) => (order[at] ? root.current?.querySelector<HTMLElement>(`a[href="${CSS.escape(href(order[at]))}"]`) : undefined)
  const { index, pick, wrap } = usePreview(table, view, order, keys, false, (at) => cardOf(at)?.focus({ preventScroll: true })), id = keys[index]
  // The mark is laid on the card from here, so no view has to be drawn again for it.
  useLayoutEffect(() => { const card = cardOf(index); card?.setAttribute('aria-current', 'true'); return () => card?.removeAttribute('aria-current') }, [id])
  const press = (event: MouseEvent) => {
    if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    const to = (event.target as Element).closest('a')?.getAttribute('href'), at = to ? order.findIndex((row) => href(row) === to) : -1
    if (at >= 0 && allowed(order[at]!)) { event.preventDefault(); pick(at) }
  }
  return wrap(<div ref={root} className="ws-row-beside" onClick={press}>{children}</div>, (at) => cardOf(at)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }))
}
