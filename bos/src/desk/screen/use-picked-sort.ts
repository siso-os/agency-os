// origin: siso build. Hears the order a person picks in the kit's table (./data-table.tsx). The kit keeps the sort inside the
// table; its headers say it (aria-sort), so a change of that attribute is the person's pick.
import { useEffect, useRef, type RefObject } from 'react'
import type { SortState } from '@siso-blocks/ui'

const sameSort = (a: SortState, b: SortState) => a?.id === b?.id && a?.dir === b?.dir

/** `expands`: how many cells stand before the first column (1 when rows open in place). */
export function usePickedSort(root: RefObject<HTMLElement | null>, columns: readonly { id: string }[], start: SortState, { sorts, expands }: { sorts: boolean; expands: number }, onPick: (next: SortState) => void): void {
  const shown = useRef<SortState>(start)
  const columnsRef = useRef(columns)
  columnsRef.current = columns
  const pick = useRef(onPick)
  pick.current = onPick
  useEffect(() => {
    const el = root.current
    if (!el || !sorts) return
    const read = (): SortState => {
      const heads = [...el.querySelectorAll('thead th')]
      const at = heads.findIndex((th) => th.hasAttribute('aria-sort'))
      const column = at < 0 ? undefined : columnsRef.current[at - expands]
      return column ? { id: column.id, dir: heads[at]!.getAttribute('aria-sort') === 'descending' ? 'desc' : 'asc' } : null
    }
    const seen = new MutationObserver(() => {
      const next = read()
      if (sameSort(next, shown.current)) return
      shown.current = next
      pick.current(next)
    })
    seen.observe(el, { attributes: true, attributeFilter: ['aria-sort'], subtree: true })
    return () => seen.disconnect()
  }, [root, sorts, expands])
}
