// origin: siso build
// Small wrapper that stamps data-icon on a kit icon when used outside the Vite plugin.
import type { ComponentType, ReactElement, SVGProps } from 'react'
import { iconSlug } from './moves-data.ts'

export interface MoveIconProps extends SVGProps<SVGSVGElement> {
  /** Kit icon component (e.g. Bell, Truck, Printer). */
  icon: ComponentType<SVGProps<SVGSVGElement> & { size?: number | string }>
  /** Export name of the icon, used to derive data-icon slug. */
  name: string
  /** Width and height in px. */
  size?: number | string
}

/** Stamps `data-icon` and `data-im-move` on a kit icon so hover/focus/press moves work right away. */
export function MoveIcon({ icon: Icon, name, size = 18, className, ...rest }: MoveIconProps): ReactElement {
  const slug = iconSlug(name)
  return (
    <Icon
      size={size}
      data-icon={slug}
      className={className ? `im-icon ${className}` : 'im-icon'}
      {...rest}
    />
  )
}
