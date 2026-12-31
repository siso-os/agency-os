// origin: siso build. Shared RecordPreview (Ant Design SplitBar, MIT) and the desk's phone sheet.
import { useRef, type ReactNode } from 'react'
import { ArrowUpRight, ChevronDown, ChevronUp } from 'lucide-react'
import { RecordPreview, type RecordPreviewProps } from '@siso-blocks/bos'
import { DataTable, Sheet, usePhone, type DeskTableProps } from '@siso-blocks/bos/desk'
import { useBox } from './box.ts'
import { words } from './words.ts'
import { editingInside, useLook, useLookBack } from './use-look.ts'
import './look.css'

const useWords = words(
  { prev: 'Previous', next: 'Next', of: 'of', full: 'Full page' },
  { prev: 'Trước', next: 'Tiếp', of: 'trên', full: 'Mở toàn trang' },
)
export function LookFrame(props: RecordPreviewProps) {
  const phone = usePhone(), t = useWords(), key = 'ws-preview-width/' + useBox().me
  const { detail, title, view, index, count, href, onPick, onClose, children } = props
  const open = index >= 0 && index < count && detail != null
  useLookBack(phone && open, onClose)
  if (!phone) return <RecordPreview {...props} store={{
    get: () => { try { return Number(localStorage.getItem(key)) || undefined } catch { return undefined } },
    set: n => { try { localStorage.setItem(key, String(n)) } catch { /* Storage is optional. */ } },
  }} />
  return <>{children}{open && <Sheet open className="ws-look-sheet" onClose={onClose}
    title={<span aria-live="polite" aria-atomic="true">{title}</span>}
    description={<span aria-live="polite">{view} · {index + 1} {t.of} {count}</span>}
    aside={<div className="ws-look-actions">
      <button type="button" aria-label={t.prev} disabled={!index} onClick={() => onPick(index - 1)}><ChevronUp /></button>
      <button type="button" aria-label={t.next} disabled={index + 1 === count} onClick={() => onPick(index + 1)}><ChevronDown /></button>
      <a href={href} aria-label={t.full}><ArrowUpRight /></a>
    </div>}>
    <div key={index} className="ws-look-body">{detail}</div>
  </Sheet>}</>
}

export interface LookContent<T> {
  allowed?: (row: T) => boolean
  title: (row: T) => string
  href: (row: T) => string
  detail: (row: T, close: () => void) => ReactNode
}
interface ListProps<T> extends LookContent<T> {
  rows: T[]
  label: string
  reveal?: (at: number) => void
  children: (open: (row: T) => void, active: string | undefined, index: number) => ReactNode
}
export function LookList<T extends { id: string }>({ rows, label, title, href, detail, reveal, allowed, children }: ListProps<T>) {
  const root = useRef<HTMLDivElement>(null)
  function find(at: number) { return root.current?.querySelector<HTMLElement>(`[data-look-at="${at}"]`) }
  const { index, pick, close } = useLook(rows.map(one => one.id), at => {
    const target = find(at)
    const button = target?.matches('button,a') ? target : target?.querySelector<HTMLElement>('.kit-dt-open, .kit-thing-name, .gd-name, button')
    button?.focus({ preventScroll: true })
    target?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, reveal, at => !allowed || allowed(rows[at]!))
  const row = rows[index]
  const move = (at: number) => {
    pick(at)
    requestAnimationFrame(() => find(at)?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }))
  }
  return <div className="ws-look-list" ref={root} onKeyDown={event => {
    if (!row || event.key !== 'Escape' || event.defaultPrevented || event.nativeEvent.isComposing || !event.currentTarget.contains(event.target as Node)) return
    if (editingInside(event.target as Element)) return
    event.stopPropagation()
    close()
  }}>
    <LookFrame title={row ? title(row) : ''} view={label} index={index} count={rows.length}
      href={row ? href(row) : ''} detail={row && <div key={row.id}>{detail(row, close)}</div>} onPick={move} onClose={close}>
      {children(one => pick(rows.indexOf(one)), row?.id, index)}
    </LookFrame>
  </div>
}

/** The kit owns sorting and pagination. Pass its complete filtered order to the preview. */
export function LookTable<T extends { id: string }>({ look, ...table }: DeskTableProps<T> & { look: LookContent<T> }) {
  return <DataTable<T> {...table} rowHref={look.href} renderWindow={(rows, reveal, render) =>
    <LookList {...look} rows={rows} label={table.label} reveal={reveal}>{(open, active) => render(open, active ?? table.activeKey)}</LookList>
  } />
}
