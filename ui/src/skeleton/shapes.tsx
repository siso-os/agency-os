// uihub: arc:skeleton (Arc's skeleton idea at the real size of what loads, on ./skeleton)
// Skeletons the size of the thing that is loading (house rule 10: the shell loads once, data streams in, nothing
// jumps): table rows at the table's row height and column widths, text lines at the text's line height. Screen readers
// hear one "Đang tải" instead of a pile of empty boxes.
import type { CSSProperties } from 'react'
import { Skeleton } from './skeleton.tsx'
import { kitT, useKitT } from '../i18n/kit.ts'

/** Lines of text; the last one shorter, like a paragraph. */
export function SkeletonText({ lines = 2, className, label = kitT('loading') }: { lines?: number; className?: string; label?: string }) {
  useKitT()
  return (
    <div className={['grid gap-2', className].filter(Boolean).join(' ')} role="status" aria-label={label}>
      {Array.from({ length: lines }, (_, index) => (
        <Skeleton key={index} className="h-3.5" style={{ width: index === lines - 1 && lines > 1 ? '62%' : '100%', '--index': index } as CSSProperties} />
      ))}
    </div>
  )
}

/** Table body rows: one <tr> per row, one bar per column, widths varied so it reads as data, not stripes. */
export function SkeletonRows({ rows = 6, columns, rowHeight = 44 }: { rows?: number; columns: number; rowHeight?: number }) {
  const widths = ['72%', '54%', '86%', '40%', '64%', '48%']
  return (
    <>
      {Array.from({ length: rows }, (_, row) => (
        <tr key={row} aria-hidden="true" style={{ height: rowHeight }}>
          {Array.from({ length: columns }, (_, column) => (
            <td key={column} className="px-3">
              <Skeleton className="h-3" style={{ width: widths[(row + column * 2) % widths.length], '--index': row } as CSSProperties} />
            </td>
          ))}
        </tr>
      ))}
    </>
  )
}

/** A whole table loading where the real table is not drawn yet: SkeletonRows inside their own <table> (a <tr> must
 *  live in a table body), one "Đang tải" for screen readers. */
export function SkeletonTable({ rows = 6, columns, rowHeight = 44, className, label = kitT('loading') }: { rows?: number; columns: number; rowHeight?: number; className?: string; label?: string }) {
  useKitT()
  return (
    <div role="status" aria-label={label} className={className}>
      <table className="w-full border-collapse"><tbody><SkeletonRows rows={rows} columns={columns} rowHeight={rowHeight} /></tbody></table>
    </div>
  )
}
