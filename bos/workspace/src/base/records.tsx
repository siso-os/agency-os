// origin: siso build. One window of the filtered records. Keep the full table available for column work.
import { useState, type ReactNode } from 'react'
import { SegmentedControl, Thing, type ThingProps, type ThingSize } from '@siso-blocks/bos/ui'
import { pageControls } from './list.tsx'
import { LookList, type LookContent } from './look.tsx'
import { words } from './words.ts'

export { PreviewFields, usePreviewAccess } from './record-fields.tsx'
export { LookFrame, LookList, LookTable, type LookContent } from './look.tsx'
export { useLook } from './use-look.ts'

const useWords = words(
  { view: 'View', row: 'Rows', card: 'Cards', open: 'Open', table: 'Table' },
  { view: 'Hiển thị', row: 'Dòng', card: 'Thẻ', open: 'Mở', table: 'Bảng' },
)
export type RecordContent = Omit<ThingProps, 'size' | 'onSize'>
type Style = ThingSize | 'table'
export function Records<T extends { id: string }>({ rows, label, table, content, look, initial = 'row' }: {
  rows: T[]
  label: string
  table?: ReactNode
  look?: LookContent<T>
  content: (one: T, size: ThingSize) => RecordContent
  initial?: ThingSize
}) {
  const t = useWords(), [view, setView] = useState<Style>(initial), [focus, setFocus] = useState(''), [at, setPage] = useState(1)
  const count = 20, pages = Math.ceil(rows.length / count), page = Math.min(pages, at)
  const shown = rows.slice((page - 1) * count, page * count)
  const lead = shown.some(one => one.id === focus) ? focus : shown[0]?.id
  const options: Style[] = table ? ['row', 'card', 'open', 'table'] : ['row', 'card', 'open']
  const list = (open?: (one: T) => void, active?: string) => {
    if (view === 'table') return table
    return <>
      <div className="kit-things" role="group" aria-label={label}>
        {shown.map((one, n) => {
          const size = view === 'open' && one.id !== lead ? 'card' : view
          const preview = look && open ? { at: (page - 1) * count + n, active: one.id === active, href: look.href(one), open: () => open(one) } : undefined
          return <Thing layout={view + lead} key={one.id} {...content(one, size)} preview={preview} size={size} onSize={next => { setFocus(one.id); setView(next) }} />
        })}
      </div>
      {pageControls(page, pages, setPage)}
    </>
  }
  return <>
    <div className="dk-tools"><SegmentedControl label={t.view} value={view} onValueChange={v => setView(v as Style)} options={options.map(value => ({ value, label: t[value] }))} /></div>
    {look && view !== 'table' ? <LookList {...look} rows={rows} label={label} reveal={n => setPage(Math.floor(n / count) + 1)}>{list}</LookList> : list()}
  </>
}
