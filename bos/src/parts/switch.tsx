// origin: siso build. The on/off switch: a role="switch" button whose target is the full 44 px a phone needs, with the
// shared track drawn inside it. The off track and thumb show against the card, so off never reads as disabled.
// SwitchRow is one bordered cell holding a name, On / Off and its switch: a press anywhere in the cell switches it, so in a
// two-column list nobody flips the neighbour's switch by mistake.
import { useId, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Switch as KitSwitch } from './kit.ts'
import { usePartT } from './words.ts'

export type SwitchProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick' | 'role' | 'type' | 'aria-checked' | 'onChange'> & {
  checked: boolean
  /** Called with the state asked for (the other one). */
  onCheckedChange: (next: boolean) => void
  /** What it switches, for a screen reader: "Bật hoặc tắt: Lark". */
  label: string
}

export function Switch({ className, ...props }: SwitchProps) {
  return <KitSwitch {...props} asButton
    className={['inline-flex h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-full outline-none disabled:cursor-not-allowed', className].filter(Boolean).join(' ')} />
}

export type SwitchRowProps = SwitchProps & {
  /** The name drawn on the left of the cell (a position, a screen). The switch's `label` stays its spoken name. */
  children: ReactNode
}

/**
 * One cell for one switch in a list or a grid: the name on the left, "Bật" or "Tắt" and the switch on the right, inside
 * one border, so no switch can read as belonging to its neighbour. The cell is a <label>: pressing the name or the cell
 * switches it, exactly as pressing the switch does.
 */
export function SwitchRow({ children, id, className, ...sw }: SwitchRowProps) {
  const t = usePartT()
  const own = useId()
  const sid = id ?? own
  return (
    <label htmlFor={sid} data-switch-row="" data-checked={sw.checked ? 'true' : 'false'}
      className={['flex min-h-11 min-w-0 cursor-pointer items-center justify-between gap-3 rounded-lg border border-border bg-card px-3 has-[:disabled]:cursor-not-allowed', className].filter(Boolean).join(' ')}>
      <span className="min-w-0 break-words">{children}</span>
      <span className="flex shrink-0 items-center gap-2">
        <span aria-hidden="true" data-switch-word="" className={`w-8 text-right text-xs text-foreground ${sw.checked ? 'font-semibold' : ''}`}>
          {sw.checked ? t('switch.on') : t('switch.off')}
        </span>
        <Switch {...sw} id={sid} />
      </span>
    </label>
  )
}
