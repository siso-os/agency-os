// uihub: siso:bos-marks
// The mark of a block: a small two-tone drawing in the look's own colour, that moves once when somebody points at it. For where there is room:
// a wall of blocks, the head of a page, the place you are in. A button and a line of a list keep the line icons (../icons).
import type { CSSProperties, ReactElement, SVGProps } from 'react'
import { DRAWN, type Go, type Part } from './drawn.ts'
import './marks.css'

export type MarkName = keyof typeof DRAWN
export const MARKS = Object.keys(DRAWN) as MarkName[]
export const isMark = (name: string): name is MarkName => Object.hasOwn(DRAWN, name)
/** The line, in px on the screen: as thick as the words beside a small one, two where it stands alone, and in step with the size above that. */
export const lineAt = (size: number) => (size <= 24 ? 1.5 : size <= 32 ? 1.75 : size <= 48 ? 2 : size / 24)

const px = (n: number | undefined) => (n === undefined ? undefined : `${n}px`)
const goes = ({ x, y, turn, wide, tall, at }: Go) => ({ '--x': px(x), '--y': px(y), '--turn': turn === undefined ? undefined : `${turn}deg`, '--wide': wide, '--tall': tall, transformOrigin: at ? `${at[0]}px ${at[1]}px` : undefined }) as CSSProperties

export interface BlockMarkProps extends Omit<SVGProps<SVGSVGElement>, 'name' | 'children' | 'width' | 'height'> {
  name: MarkName
  /** Width and height in px: 20, 24, 32 and 48 are the ones it is drawn for. Under 28 the finest lines stay away. */
  size?: number
  /** One line, in the colour of the words beside it, nothing filled. */
  quiet?: boolean
  /** Never moves. In a menu (nav) it never does. */
  still?: boolean
}
/** Says nothing to a screen reader unless it is given a name (aria-label): the word stands beside it. */
export function BlockMark({ name, size = 24, quiet, still, className, style, ...rest }: BlockMarkProps): ReactElement {
  const drawn: readonly Part[] = DRAWN[name]
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} className={className ? `bos-mark ${className}` : 'bos-mark'} data-mark={name} data-small={size < 28 ? '' : undefined} data-quiet={quiet ? '' : undefined} data-still={still ? '' : undefined}
      aria-hidden={rest['aria-label'] ? undefined : true} role={rest['aria-label'] ? 'img' : undefined} style={{ '--mk-line': `${lineAt(size)}px`, ...style } as CSSProperties} {...rest}>
      {drawn.map(([ink, d, go], n) => <path key={n} d={d} data-ink={ink} data-go={go ? (go.write ? 'write' : '') : undefined} style={go && !go.write ? goes(go) : undefined} />)}
    </svg>
  )
}
