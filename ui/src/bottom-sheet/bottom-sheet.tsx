// uihub: arc:bottom-sheet
// Detail in place on a phone (house rule 5): a sheet that rests at a peek or at full height and follows the finger,
// rebuilt on Base UI's Drawer (its snap points and swipe, which the kit already carries) with the look of Arc's bottom
// sheet (uiarc.dev, MIT; the copy in siso-ui-hub app/src/arc/bottom-sheet): a grab handle, the backdrop dimming with the
// sheet's position, a title, a body that scrolls, and one row of actions held at the bottom. On a desk it is a panel
// centred at the bottom, no wider than 40 rem; for a whole record on a desk use Drawer. Under reduced motion it
// appears and goes without sliding. Not a port: Arc's copy is built on Radix Dialog, which the kit does not carry.
import type { ReactNode } from 'react'
import { kitT, useKitT } from '../i18n/kit.ts'
import { useHost } from '../use-host.ts'
import { Drawer as BaseDrawer } from '@base-ui/react/drawer'
import { X } from 'lucide-react'
import './bottom-sheet.css'

export type SheetDetent = number | string

export interface BottomSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: ReactNode
  description?: ReactNode
  children: ReactNode
  /** One row held at the bottom: the sheet's actions. */
  footer?: ReactNode
  /** Heights it rests at: 0-1 a share of the screen, a number above 1 pixels, or '22rem'. One value: a fixed sheet. */
  detents?: SheetDetent[]
  /** The close button's name. */
  closeLabel?: string
  className?: string
}

export function BottomSheet({
  open, onOpenChange, title, description, children, footer, detents = [0.5, 1], closeLabel = kitT('close'), className,
}: BottomSheetProps) {
  useKitT()
  const { home, came } = useHost(), snaps = detents.length > 1 ? detents : undefined
  return (
    <BaseDrawer.Root open={open} onOpenChange={(next) => onOpenChange(next)} snapPoints={snaps} defaultSnapPoint={snaps?.[0]}>
      <BaseDrawer.Portal container={home}>
        <BaseDrawer.Backdrop className="bs-backdrop" />
        <BaseDrawer.Viewport className="bs-viewport">
          <BaseDrawer.Popup ref={came} className={['bs', className].filter(Boolean).join(' ')} data-snaps={snaps ? '' : undefined}>
            <div className="bs-grab" aria-hidden="true"><span /></div>
            <div className="bs-head">
              <div className="bs-titles">
                <BaseDrawer.Title className="bs-title">{title}</BaseDrawer.Title>
                {description ? <BaseDrawer.Description className="bs-desc">{description}</BaseDrawer.Description> : null}
              </div>
              <BaseDrawer.Close className="bs-close" aria-label={closeLabel}><X size={18} strokeWidth={1.75} aria-hidden="true" /></BaseDrawer.Close>
            </div>
            <BaseDrawer.Content className="bs-body">{children}</BaseDrawer.Content>
            {footer ? <div className="bs-foot">{footer}</div> : null}
          </BaseDrawer.Popup>
        </BaseDrawer.Viewport>
      </BaseDrawer.Portal>
    </BaseDrawer.Root>
  )
}
