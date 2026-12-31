// uihub: siso:page-actions
// The kit's menu look, on Base UI's Popover and Menu.
// The two places a screen keeps what is not needed at first sight, one look everywhere:
//   FilterMenu  "Lọc": every way to narrow a list, behind one button that says how many are on. Its body is any controls;
//               FilterGroup is the usual one, a short titled list to pick from, with counts.
//   MoreMenu    "…": the screen's other actions and links. The one main action stays a button beside it.
// Both are 44 px targets on a phone, close on Escape and outside, and hand the focus back. Inside a drawer or a sheet (a
// <dialog> in the browser's top layer) they are drawn in it: on the page they would open behind it, where nobody sees them.
// RowMenu   the "…" at the end of a row: quiet until pointed at, and a press on it never opens the row.
import { useCallback, useId, useRef, useState, type ReactNode } from 'react'
import { Popover } from '@base-ui/react/popover'
import { Check, Ellipsis, ListFilter } from '../icons/index.ts'
import { ActionMenu, Button, buttonVariants, formatNumber, type MenuEntry } from '@siso-blocks/ui'
import { usePartT } from './words.ts'
import './more.css'

/** The dialog a trigger stands in, or nothing: where its popup is drawn. */
function useHost() {
  const [host, setHost] = useState<HTMLElement | undefined>(undefined)
  const trigger = useCallback((el: HTMLElement | null) => { if (el) setHost(el.closest('dialog') ?? undefined) }, [])
  return { host, trigger }
}

export function FilterMenu({ count = 0, onClear, label, align = 'start', children }: {
  /** How many filters are on: shown on the button, and "Xoá lọc" appears. */
  count?: number
  onClear?: () => void
  /** The button's word; "Lọc" when left out. */
  label?: string
  align?: 'start' | 'center' | 'end'
  children: ReactNode
}) {
  const t = usePartT(), text = label ?? t('more.filter')
  const box = useRef<HTMLDivElement | null>(null) // the box takes the focus, not its first field: a list that opens on focus would cover the others
  const { host, trigger } = useHost()
  return (
    <Popover.Root>
      <Popover.Trigger ref={trigger} className={buttonVariants({ variant: 'outline' })} data-filter-menu="" data-on={count > 0 || undefined} aria-label={count > 0 ? `${text} (${formatNumber(count)})` : text} title={text}>
        <ListFilter aria-hidden="true" /><span className="ds-more-word dk-more-word">{text}</span>{count > 0 ? <span className="ds-more-n dk-more-n" aria-hidden="true">{formatNumber(count)}</span> : null}
      </Popover.Trigger>
      <Popover.Portal container={host}>
        <Popover.Positioner side="bottom" align={align} sideOffset={6} collisionPadding={12} className="ds-more-place dk-more-place">
          <Popover.Popup ref={box} initialFocus={box} data-over="" className="ds-more-box dk-more-box" aria-label={text}>
            {children}
            {count > 0 && onClear ? <div className="ds-more-foot dk-more-foot"><Button variant="ghost" size="sm" onClick={onClear}>{t('dt.clear')}</Button></div> : null}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}

export interface FilterOption { value: string; label: ReactNode; count?: number }

/** One way to narrow the list: pick one row, tap it again to let go. `all`: a first row for no choice. */
export function FilterGroup({ name, options, value, onValueChange, all }: {
  name: string; options: readonly FilterOption[]; value: string; onValueChange: (value: string) => void; all?: string
}) {
  const rows: FilterOption[] = all ? [{ value: '', label: all }, ...options] : [...options]
  return (
    <div className="ds-more-group dk-more-group" role="radiogroup" aria-label={name}>
      <p>{name}</p>
      {rows.map((o) => {
        const on = o.value === value
        return (
          <button key={o.value} type="button" role="radio" aria-checked={on} onClick={() => onValueChange(on ? '' : o.value)}>
            <Check aria-hidden="true" data-on={on || undefined} /><span>{o.label}</span>{o.count === undefined ? null : <small>{formatNumber(o.count)}</small>}
          </button>
        )
      })}
    </div>
  )
}

/** What a menu's row may be: a mark, a name, a line of help, its keys, a menu inside it. */
export type MoreItem = MenuEntry

export function MoreMenu({ items, label }: { items: readonly (MoreItem | false | null | undefined)[]; label?: string }) {
  const t = usePartT()
  const shown = items.filter((x): x is MoreItem => !!x)
  if (!shown.length) return null
  const waiting = shown.reduce((sum, x) => sum + (x.count ?? 0), 0)
  return (
    <ActionMenu align="end" items={shown} label={label} trigger={
      <button type="button" className={buttonVariants({ variant: 'outline', size: 'icon' })} aria-label={label ?? t('more.more')} title={label ?? t('more.more')} data-more-menu="">
        <Ellipsis aria-hidden="true" />{waiting > 0 ? <span className="ds-more-dot dk-more-dot" aria-hidden="true">{formatNumber(waiting)}</span> : null}
      </button>
    } />
  )
}

export function RowMenu({ items, label }: { items: readonly (MoreItem | false | null | undefined)[]; /** "Việc khác với đơn HD000123". */ label?: string }) {
  const id = useId()
  return <span className="ds-rowmenu" data-row-menu={id} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}><MoreMenu items={items} label={label} /></span>
}
