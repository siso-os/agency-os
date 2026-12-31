// origin: siso build. Small things that open beside what was pressed, or on a phone from the foot of the glass: a panel, and a list to pick from (people, choices, rows).
import { createContext, useContext, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react'
import { Popover } from '@base-ui/react/popover'
import { pulledDown } from '@siso-blocks/bos'
import { PICK_FIND_OVER as FIND_OVER, OptionList, type OptionListRow } from '@siso-blocks/bos/ui'
import { usePhone } from './turn.ts'
import './pop.css'

/** Around a control that was asked for by name (a cell, on Enter): its panel stands open at once, and this hears it shut. */
export const OpenNow = createContext<(() => void) | null>(null)

export function Pop({ trigger, children, align = 'start', side = 'bottom', className, label, open, onOpen, quietFocus }: { trigger: ReactElement; children: ReactNode | ((close: () => void) => ReactNode); align?: 'start' | 'center' | 'end'; side?: 'top' | 'bottom' | 'left' | 'right'; className?: string; /** What it is, for a screen reader. */ label: string; open?: boolean; onOpen?: (open: boolean) => void; /** Focus the panel itself instead of its first button. */ quietFocus?: boolean }) {
  const shut = useContext(OpenNow), [own, setOwn] = useState(!!shut), on = open ?? own, set = (next: boolean) => { setOwn(next); onOpen?.(next); if (!next) shut?.() }
  // On a phone it rises from the foot of the glass (workspace.css), and a finger pulls it down again.
  const latest = useRef(set); latest.current = set
  const box = useRef<HTMLDivElement>(null)
  const pull = useMemo(() => pulledDown(() => latest.current(false)), [])
  const setRef = useMemo(() => (node: HTMLDivElement | null) => { box.current = node; return pull(node) }, [pull])
  return (
    <Popover.Root modal={usePhone()} open={on} onOpenChange={set}>
      <Popover.Trigger render={trigger} />
      <Popover.Portal><Popover.Backdrop className="ws-pop-behind" /><Popover.Positioner className="ws-pop-at" align={align} side={side} sideOffset={6} collisionPadding={10}>
        <Popover.Popup ref={setRef} initialFocus={quietFocus ? box : undefined} className={['ws-pop', className].filter(Boolean).join(' ')} aria-label={label}><OpenNow value={null}>{typeof children === 'function' ? children(() => set(false)) : children}</OpenNow></Popover.Popup>
      </Popover.Positioner></Popover.Portal>
    </Popover.Root>
  )
}

/** A field that takes the focus brings up a phone's keyboard, over the very list it is for. */
export const byFinger = () => !!window.matchMedia?.('(pointer: coarse)').matches
export interface Pickable { id: string; label: string; line?: string; mark?: ReactNode; group?: string; /** Only when it is looked for. */ deep?: boolean }
/** The kit's one list, as the workspace's pages name their rows: a search over eight of them, or when `onMake` can add what was typed. */
export function PickList({ items, chosen = NONE, onPick, onMake, find = true, placeholder, label }: { items: Pickable[]; chosen?: string[]; onPick: (id: string) => void; onMake?: (words: string) => void; find?: boolean; placeholder?: string; label: string }) {
  const [asked, setAsked] = useState(false), searches = find && (!!onMake || items.length > FIND_OVER)
  const options = useMemo(() => items.filter((one) => asked || !one.deep).map((one): OptionListRow => ({ value: one.id, label: one.label, hint: one.line, mark: one.mark, group: one.group })), [items, asked])
  return <div className="ws-pick"><OptionList label={label} options={options} chosen={chosen} onPick={onPick} onMake={onMake} find={searches} still={!searches} placeholder={placeholder} onQuery={(typed) => setAsked(!!typed.trim())} /></div>
}
const NONE: string[] = []
