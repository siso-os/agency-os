// origin: another SISO product, redrawn neutral. One icon: lines as thick as the letters beside them, 1.5 px on the screen at every size, with round ends.
//   draw(line, solid?)               a mark: lines, and at most one small part filled in.
//   thing(body, cut?, line?, solid?, dot?) an object, in two tones: its body carries a light second tone (./icons.css: which colour,
//                                    how strong, is the house's to choose) and fills in on the current menu row, where the marks
//                                    inside it (`cut`, and `dot`, a small filled part) take the row's own colour.
// The colour is the text's own. An icon says nothing to a screen reader unless it is given a name (aria-label,
// aria-labelledby or a role).
import type { ReactElement, SVGProps } from 'react'
import './icons.css'

export interface IconProps extends SVGProps<SVGSVGElement> {
  /** Width and height, in px or any CSS length. */
  size?: number | string
  /** Not used: every icon has the one line. Kept so a call written for the old library still reads. */
  strokeWidth?: number | string
  /** Kebab name of the icon, set by the build for hover/focus/press moves. */
  'data-icon'?: string
}
export type Icon = (props: IconProps) => ReactElement
export type IconPartKind = 'body' | 'cut' | 'line' | 'solid' | 'dot'
export type IconPart = readonly [ic: string, d: string, kind?: IconPartKind]

/** The line, in px on the screen: the stem of a 13 px medium label is 1.48. */
export const LINE = 1.5
const pen = { strokeWidth: LINE, vectorEffect: 'non-scaling-stroke' } as const

const drawPart = ([ic, d, kind = 'line']: IconPart) =>
  kind === 'solid' || kind === 'dot'
    ? <path key={ic} d={d} data-ic={`${kind} ${ic}`} fill="currentColor" stroke="none" />
    : <path key={ic} d={d} data-ic={`${kind} ${ic}`} {...pen} />

export function thing(body: string, cut?: string, line?: string, solid?: string, dot?: string, parts?: readonly IconPart[]): Icon {
  const by = (kind: IconPartKind) => parts?.filter((p) => (p[2] ?? 'line') === kind).map(drawPart)
  return ({ size = 24, strokeWidth: _, children, ...rest }) => (
    <svg
      width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round"
      aria-hidden={rest['aria-label'] || rest['aria-labelledby'] || rest.role ? undefined : true}
      {...rest}
    >
      {body ? <path d={body} data-ic="body" {...pen} /> : null}
      {by('body')}
      {cut ? <path d={cut} data-ic="cut" {...pen} /> : null}
      {by('cut')}
      {line ? <path d={line} {...pen} /> : null}
      {by('line')}
      {solid ? <path d={solid} fill="currentColor" stroke="none" /> : null}
      {by('solid')}
      {dot ? <path d={dot} data-ic="dot" fill="currentColor" stroke="none" /> : null}
      {by('dot')}
      {children}
    </svg>
  )
}

export const draw = (line: string, solid?: string, parts?: readonly IconPart[]): Icon => thing('', '', line, solid, '', parts)

/** Gives an icon its kebab name (`data-icon`) so motion rules can hold on to it without hand-naming every export. */
export function named(slug: string, mark: Icon): Icon {
  return (props) => mark({ 'data-icon': slug, ...props })
}
