// uihub: siso:page-actions (a siso build on the kit's Button and the kit's DropdownMenu; the POS reference page, 14 Nov 2026)
// A page's secondary actions in its head (returns, held carts, the shift): never its one accent action, which lives in
// the work (Pay, Create). From 768 px (where the shell draws its side nav) they are quiet buttons beside the title.
// Under 768 px (where the shell draws the bottom tab bar) one menu button holds them all, so the head stays one row:
// the title and that button. Both forms are in the page and CSS shows one, so nothing jumps while the page loads.
// Every item is a real button; a count shows after its label. Pass it as PageHead's `actions`.
import type { ReactNode } from 'react'
import { Ellipsis } from 'lucide-react'
import { Button, buttonVariants } from '../button/button.tsx'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../menu/menu.tsx'
import { cn } from '../cn.ts'
import { useKitT } from '../i18n/kit.ts'
import './page-actions.css'

export interface PageAction {
  id: string
  label: ReactNode
  /** A lucide icon element, drawn before the label in both forms. */
  icon?: ReactNode
  onSelect: () => void
  disabled?: boolean
  /** A number after the label (held carts: 2). Left out at zero. */
  count?: number
}

export interface PageActionsProps {
  actions: PageAction[]
  /** The phone menu button's name for screen readers; defaults to the kit word "More actions". */
  label?: string
  className?: string
}

export function PageActions({ actions, label, className }: PageActionsProps) {
  const t = useKitT()
  if (!actions.length) return null
  const count = (action: PageAction) => action.count ? <span className="kit-pageactions-count">{action.count}</span> : null
  return (
    <div className={['kit-pageactions', className].filter(Boolean).join(' ')} data-count={actions.length}>
      <div className="kit-pageactions-row">
        {actions.map((action) => (
          <Button key={action.id} variant="outline" className="kit-pageactions-button" data-action={action.id} disabled={action.disabled} onClick={action.onSelect}>
            {action.icon}{action.label}{count(action)}
          </Button>
        ))}
      </div>
      {/* The wrapper is what CSS hides from 768 px: the trigger's own display is a Tailwind utility, which beats @layer kit. */}
      <span className="kit-pageactions-phone">
      <DropdownMenu>
        <DropdownMenuTrigger className={cn(buttonVariants({ variant: 'outline', size: 'icon' }), 'kit-pageactions-more')} aria-label={label ?? t('pageActions.more')}>
          <Ellipsis aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" sideOffset={6} className="kit-pageactions-menu w-auto min-w-52">
          {actions.map((action) => (
            <DropdownMenuItem key={action.id} className="kit-pageactions-item" data-action={action.id} disabled={action.disabled} onClick={action.onSelect}>
              {action.icon}<span className="kit-pageactions-label">{action.label}</span>{count(action)}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      </span>
    </div>
  )
}
