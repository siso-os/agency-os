// uihub: arc:tabs (Arc's tabs look: a sliding underline, rebuilt on Base UI's Tabs instead of Radix, which we do not ship)
// Tabs switch between views of the same thing in place (an invoice's lines / payments / history). The underline slides
// to the chosen tab (Base UI's indicator variables); counts sit beside a label. For a filter over one list (Tất cả /
// Tạm / Hoàn thành) use SegmentedControl: tabs change the view, a segment narrows the rows.
// Any data-* prop goes on the row of tabs (.kit-tabs-list) in the first markup, so a tour can point at the row
// (`data-tour="inv-tabs"`).
import type { ReactNode } from 'react'
import { Tabs as TabsPrimitive } from '@base-ui/react/tabs'
import './tabs.css'
import { formatNumber } from '../format/format.ts'
import { useStrip } from './use-strip.ts'

/** data-* attributes for the row of tabs, or for one tab. */
type DataAttributes = { [attribute: `data-${string}`]: string | number | boolean | undefined }

export { watchStrip } from './watch-strip.ts'
export interface TabItem { value: string; label: ReactNode; count?: number; disabled?: boolean; attributes?: DataAttributes }

export function Tabs({ value, defaultValue, onValueChange, items, label, children, className, ...rest }: {
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  items: TabItem[]
  label: string
  /** TabPanel elements. */
  children?: ReactNode
  className?: string
} & DataAttributes) {
  // Only data-* reach the row; any other prop outside the type is dropped, as before.
  const rowAttributes = Object.fromEntries(Object.entries(rest).filter(([name]) => name.startsWith('data-'))) as DataAttributes
  const strip = useStrip<HTMLDivElement>(value ?? defaultValue ?? items[0]?.value)
  return (
    <TabsPrimitive.Root
      className={['kit-tabs', className].filter(Boolean).join(' ')}
      value={value}
      defaultValue={defaultValue ?? items[0]?.value}
      onValueChange={(next) => onValueChange?.(String(next))}
    >
      <TabsPrimitive.List ref={strip} {...rowAttributes} className="kit-tabs-list" aria-label={label}>
        {items.map((item) => (
          <TabsPrimitive.Tab key={item.value} {...item.attributes} value={item.value} disabled={item.disabled} className="kit-tabs-tab">
            {item.label}
            {item.count != null ? <span className="kit-tabs-count">{formatNumber(item.count)}</span> : null}
          </TabsPrimitive.Tab>
        ))}
        <TabsPrimitive.Indicator className="kit-tabs-indicator" />
      </TabsPrimitive.List>
      {children}
    </TabsPrimitive.Root>
  )
}

export function TabPanel({ value, children, className }: { value: string; children: ReactNode; className?: string }) {
  return <TabsPrimitive.Panel value={value} className={['kit-tabs-panel', className].filter(Boolean).join(' ')}>{children}</TabsPrimitive.Panel>
}
