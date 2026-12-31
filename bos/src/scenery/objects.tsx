// origin: siso build
// Renders any of the 18 machined isometric objects (12 studio hardware + 6 business objects) using CSS tokens.
import { useId, type CSSProperties, type ReactElement, type SVGProps } from 'react'
import { BIZ_OBJECT_BODIES, type BizObjectName } from './objects-biz.ts'
import { OBJECT_LIST, type MachinedObjectName } from './objects-list.ts'
import { S1_OBJECT_BODIES, type S1ObjectName } from './objects-s1.ts'
import './objects.css'

export { OBJECT_LIST, type MachinedObjectMeta, type MachinedObjectName } from './objects-list.ts'
export const OBJECT_NAMES: readonly MachinedObjectName[] = OBJECT_LIST.map((o) => o.name)
export const isMachinedObject = (value: string): value is MachinedObjectName =>
  Object.hasOwn(S1_OBJECT_BODIES, value) || Object.hasOwn(BIZ_OBJECT_BODIES, value)

export interface MachinedObjectProps extends Omit<SVGProps<SVGSVGElement>, 'name' | 'width' | 'height' | 'children'> {
  name: MachinedObjectName
  size?: number
  /** Mute the glowing accent indicator for inactive or empty states. */
  quiet?: boolean
  /** Accessible description; omit when words stand beside it. */
  label?: string
  style?: CSSProperties
}

export function MachinedObject({
  name,
  size = 96,
  quiet = false,
  label,
  className,
  style,
  ...rest
}: MachinedObjectProps): ReactElement {
  const raw = useId()
  const prefix = `ob${raw.replace(/[^a-zA-Z0-9_-]/g, '')}`
  const body = Object.hasOwn(BIZ_OBJECT_BODIES, name)
    ? BIZ_OBJECT_BODIES[name as BizObjectName]
    : S1_OBJECT_BODIES[name as S1ObjectName]
  const markup = body.replaceAll('__P__', prefix)

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      className={['ob-root', className].filter(Boolean).join(' ')}
      data-object={name}
      data-quiet={quiet || undefined}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      style={style}
      {...rest}
      dangerouslySetInnerHTML={{ __html: markup }}
    />
  )
}
