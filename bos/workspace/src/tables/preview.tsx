// origin: siso build. The view supplies its actual unfolded order, including repeated group occurrences.
// The same grid or phone list stays mounted while the preview is open.
import type { ReactNode } from 'react'
import { LookFrame, PreviewFields, useLook, usePreviewAccess } from '../base/records.tsx'
import { useBox } from '../base/box.ts'
import { rowName } from '../base/links.ts'
import type { Row, Table, View } from '../base/model.ts'
import { to } from '../base/words.ts'

export function usePreview(table: Table, view: View, order: Row[], keys: string[], small: boolean | undefined, restore: (at: number) => void) {
  const box = useBox(), allowed = usePreviewAccess()
  const { index, pick, close } = useLook(keys, restore, undefined, at => allowed(order[at]!)), row = order[index]
  function wrap(list: ReactNode, reveal?: (at: number) => void) {
    if (small) return list
    return <LookFrame key={box.me} view={view.name} detail={row && <PreviewFields key={row.id} table={table} row={row} />}
      title={row ? rowName(box, row.id) || table.one : ''} href={row ? to('tables', table.id, 'row', row.id) : ''}
      index={index} count={order.length} onPick={n => { pick(n); reveal?.(n) }} onClose={close}>{list}</LookFrame>
  }
  return { index, pick, wrap, close }
}
