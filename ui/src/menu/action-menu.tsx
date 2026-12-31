// origin: siso build on Base UI's Menu (MIT). A menu written as a list: a mark, a name, a line of help, the keys that do the same, a second menu inside.
// Drawn like the drop-down's rows (../pick), against what was pressed on a desk and from the foot of the glass on a phone.
import { useState, type ReactElement, type ReactNode } from 'react'
import { Menu } from '@base-ui/react/menu'
import { Check, ChevronRight } from 'lucide-react'
import { formatNumber } from '../format/format.ts'
import { usePhoneWidth } from '../pick/phone.ts'
import { keysOf } from '../tooltip/tips.ts'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator } from './menu.tsx'

export interface MenuEntry {
  id: string
  label: ReactNode
  icon?: ReactNode
  /** A line of help: what it does, or why it cannot be pressed now. */
  hint?: ReactNode
  /** "Mod+D": the keys that do the same. Hidden on a phone. */
  keys?: string
  /** It takes something away. */
  danger?: boolean
  /** On or off: a tick stands before it, and the menu stays open. */
  checked?: boolean
  disabled?: boolean
  count?: number
  /** A line above it, or the heading of the group it starts. */
  separated?: boolean | string
  onSelect?: () => void
  /** A link instead of an action: the element that navigates. */
  render?: ReactElement
  /** The menu inside it. */
  items?: readonly (MenuEntry | false | null | undefined)[]
}
export type MenuEntries = readonly (MenuEntry | false | null | undefined)[]

function Inside({ one, phone }: { one: MenuEntry; phone: boolean }) {
  return (
    <>
      {one.icon ? <span className="kit-pick-mark" aria-hidden="true">{one.icon}</span> : null}
      <span className="kit-pick-text"><span className="kit-pick-name">{one.label}</span>{one.hint ? <small>{one.hint}</small> : null}</span>
      {one.count ? <span className="kit-menu-n">{formatNumber(one.count)}</span> : null}
      {one.keys && !phone ? <span className="kit-menu-keys" aria-hidden="true">{keysOf(one.keys).map((key) => <kbd key={key}>{key}</kbd>)}</span> : null}
    </>
  )
}
/** The rows of a menu, for a popup that is drawn elsewhere. */
export function MenuRows({ items }: { items: MenuEntries }) {
  const phone = usePhoneWidth(), all = items.filter((one): one is MenuEntry => !!one)
  return all.map((one, n) => {
    const line = one.separated && n ? <DropdownMenuSeparator key={`${one.id}-line`} /> : null, over = typeof one.separated === 'string' ? <p key={`${one.id}-over`} className="kit-pick-group">{one.separated}</p> : null
    const same = { 'data-action': one.id, disabled: one.disabled, 'aria-keyshortcuts': one.keys?.replace(/\bMod\b/i, 'Control') }
    const row = one.items ? (
      <Menu.SubmenuRoot key={one.id}>
        <Menu.SubmenuTrigger {...same} data-slot="dropdown-menu-item"><Inside one={one} phone={phone} /><ChevronRight className="kit-menu-into" size={15} strokeWidth={1.75} aria-hidden="true" /></Menu.SubmenuTrigger>
        <DropdownMenuContent side="right" align="start" sideOffset={-2} alignOffset={-6}><MenuRows items={one.items} /></DropdownMenuContent>
      </Menu.SubmenuRoot>
    ) : one.checked !== undefined ? (
      <Menu.CheckboxItem key={one.id} {...same} data-slot="dropdown-menu-item" checked={one.checked} onCheckedChange={() => one.onSelect?.()}><Inside one={one} phone={phone} /><Check className="kit-pick-tick" size={16} strokeWidth={2.25} aria-hidden="true" data-on={one.checked || undefined} /></Menu.CheckboxItem>
    ) : (
      <DropdownMenuItem key={one.id} {...same} variant={one.danger ? 'destructive' : 'default'} onClick={one.onSelect} render={one.render}><Inside one={one} phone={phone} /></DropdownMenuItem>
    )
    return [line, over, row]
  })
}
export interface ActionMenuProps {
  items: MenuEntries
  /** What opens it: one button. */
  trigger: ReactElement
  /** Its title on a phone. */
  label?: string
  align?: 'start' | 'center' | 'end'
  side?: 'top' | 'bottom' | 'left' | 'right'
  className?: string
}
export function ActionMenu({ items, trigger, label, align = 'start', side = 'bottom', className }: ActionMenuProps) {
  if (!items.some(Boolean)) return null
  return (
    <DropdownMenu>
      <Menu.Trigger data-slot="dropdown-menu-trigger" render={trigger} />
      <DropdownMenuContent align={align} side={side} sideOffset={6} className={className} title={label}><MenuRows items={items} /></DropdownMenuContent>
    </DropdownMenu>
  )
}
/** The same menu under the right button of the mouse, or a long press: at the very point that was pressed. */
export function RightMenu({ items, children, className }: { items: MenuEntries; children: ReactNode; className?: string }) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null), [open, setOpen] = useState(false)
  if (!items.some(Boolean)) return children
  return (
    <div className={className} style={className ? undefined : { display: 'contents' }} onContextMenu={(event) => { if (event.shiftKey || (event.target as Element).closest?.('input, textarea, [contenteditable=true]')) return; event.preventDefault(); setAt({ x: event.clientX, y: event.clientY }); setOpen(true) }}>
      {children}
      <DropdownMenu open={open} onOpenChange={setOpen}>
        <DropdownMenuContent align="start" sideOffset={2} anchor={at ? { getBoundingClientRect: () => DOMRect.fromRect({ x: at.x, y: at.y, width: 0, height: 0 }) } : undefined}><MenuRows items={items} /></DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
