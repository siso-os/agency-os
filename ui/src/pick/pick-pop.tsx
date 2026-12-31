// origin: siso build on Base UI's Popover (MIT, @base-ui/react). Where a chooser opens: against the very thing that was pressed on a desk, from the foot
// of the glass on a phone. It is drawn in the browser's top layer, so no table, drawer or dialog cuts it off.
import { useRef, useState, type ReactNode, type RefObject } from 'react'
import { Popover } from '@base-ui/react/popover'
import { X } from 'lucide-react'
import { useKitT } from '../i18n/kit.ts'
import { hostDialog } from '../top-layer.ts'
import { usePhoneWidth } from './phone.ts'
import { pullDown } from './pull-down.ts'
import { rise } from './rise.ts'
import './pick.css'

export interface PickPopProps {
  /** What was pressed. */
  anchor: RefObject<HTMLElement | null>
  open: boolean
  onClose: () => void
  /** What it is for: read aloud, and the title on a phone. */
  label: string
  align?: 'start' | 'center' | 'end'
  className?: string
  children: ReactNode
  /** Where the focus goes back to; what was pressed when left out. false: leave it where it is. */
  back?: RefObject<HTMLElement | null> | false
  /** Leave the focus where it is as it opens (the field above it is being typed in). */
  still?: boolean
}

export function PickPop(props: PickPopProps) {
  // Nothing of it stands on the page until it is opened once: a table may hold a hundred of these.
  const [there, setThere] = useState(props.open)
  if (props.open && !there) setThere(true)
  return there ? <Opened {...props} onGone={() => setThere(false)} /> : null
}

function Opened({ anchor, open, onClose, label, align = 'start', className, children, back, still, onGone }: PickPopProps & { onGone: () => void }) {
  const t = useKitT(), phone = usePhoneWidth(), latest = useRef(onClose)
  latest.current = onClose
  const [pull] = useState(() => pullDown(() => latest.current()))
  const [home] = useState(() => hostDialog(anchor.current) ?? document.body)
  const [width] = useState(() => anchor.current?.getBoundingClientRect().width ?? 0)
  const shuts = (next: boolean, why: { reason?: string; event?: Event; cancel?: () => void }) => {
    if (next) return
    // The press that opened it ends on the thing that was pressed: that one does not shut it.
    if (why.reason === 'outside-press' && why.event?.target instanceof Node && anchor.current?.contains(why.event.target)) return why.cancel?.()
    onClose()
  }
  return (
    <Popover.Root modal={phone} open={open} onOpenChange={shuts} onOpenChangeComplete={(on) => { if (!on) onGone() }}>
      <Popover.Portal container={home}>
        <Popover.Positioner anchor={anchor} positionMethod="fixed" side="bottom" align={align} sideOffset={6} collisionPadding={8} className="kit-pick-at" data-phone={phone || undefined}
          render={<div popover="manual" ref={rise} />} onPointerDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
          <Popover.Popup data-over="" data-raised="" ref={phone ? pull : undefined} className={['kit-pick', className].filter(Boolean).join(' ')} aria-label={label} style={phone ? undefined : { minInlineSize: width }}
            initialFocus={false} finalFocus={back === false || still ? false : back ?? anchor}>
            {phone ? <header className="kit-pick-head"><b>{label}</b><button type="button" aria-label={t('pick.close')} onClick={onClose}><X size={18} strokeWidth={1.75} aria-hidden="true" /></button></header> : null}
            {children}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}
