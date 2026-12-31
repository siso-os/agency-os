// uihub: siso:bos-emblem
// An emblem: a badge, a rank, a medal or a business's own mark, as SVG code. Pick a shape, a mark and a tone; a higher tier
// adds pips, then a branch of laurel, then rays. Every colour is a token, so it follows the look and light or dark, and one
// drawing serves every business. Locked, it is the same drawing in outline, and `progress` fills its edge.
import { useId, type ReactElement, type ReactNode, type SVGProps } from 'react'
import { GLYPHS, type Glyph, type GlyphName } from './glyphs.ts'
import { EMBLEM_SHAPES, LAUREL, RAYS, starAt, type EmblemShape } from './shapes.ts'
import './art.css'

export const EMBLEM_TONES = ['action', 'ok', 'warn', 'crit', 'info', 'bronze', 'silver', 'gold', 'platinum', 'ruby', 'violet', 'ink'] as const
export type EmblemTone = (typeof EMBLEM_TONES)[number]
export { GLYPHS, type GlyphName } from './glyphs.ts'
export { EMBLEM_SHAPES, type EmblemShape } from './shapes.ts'

export interface EmblemProps extends Omit<SVGProps<SVGSVGElement>, 'mark' | 'name' | 'children'> {
  shape?: EmblemShape
  /** A mark by name, or up to three characters: "30", "XN". */
  mark?: GlyphName | (string & {})
  tone?: EmblemTone
  /** 1 plain, 2 and 3 pips, 4 laurel, 5 laurel and rays. */
  tier?: 1 | 2 | 3 | 4 | 5
  /** Not earned yet: the same drawing in outline. */
  locked?: boolean
  /** 0 to 1: how much of the edge is filled while locked. */
  progress?: number
  size?: number
  /** Says what it is to a screen reader. Leave out when the words stand beside it. */
  label?: string
}

const scaled = (k: number) => `translate(48 48) scale(${k}) translate(-48 -48)`

export function Mark({ glyph, size = 24, ...rest }: { glyph: GlyphName; size?: number } & SVGProps<SVGSVGElement>): ReactElement {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>{glyphPaths(GLYPHS[glyph])}</svg>
}
function glyphPaths(g: Glyph, color = 'currentColor'): ReactNode {
  return <>
    {g.fill ? <path d={g.hole ? `${g.fill}${g.hole}` : g.fill} fill={color} fillRule="evenodd" /> : null}
    {g.line ? <path d={g.line} fill="none" stroke={color} strokeWidth={g.fill ? 2.2 : 4} strokeLinecap="round" strokeLinejoin="round" /> : null}
  </>
}

export function Emblem({ shape = 'hex', mark = 'star', tone = 'action', tier = 1, locked, progress, size = 64, label, className, ...rest }: EmblemProps) {
  const clip = `e${useId().replace(/[^\w-]/g, '')}`
  const d = EMBLEM_SHAPES[shape], glyph = (GLYPHS as Record<string, Glyph>)[mark], high = !locked && tier >= 4
  // A crest's weight sits high and a gem's higher: the mark follows it, so it looks centred.
  const lift = shape === 'crest' ? -4 : shape === 'gem' ? -8 : shape === 'shield' ? -1 : shape === 'star' ? 1.5 : 0
  const room = shape === 'star' ? .74 : shape === 'diamond' ? .84 : shape === 'gem' ? .86 : 1, glyphSize = 42 * room
  const place = `translate(${48 - glyphSize / 2} ${48 + lift - glyphSize / 2}) scale(${glyphSize / 24})`
  const body = high ? .8 : 1
  return (
    <svg width={size} height={size} viewBox="0 0 96 96" className={['bos-emblem', className].filter(Boolean).join(' ')} data-tone={tone} data-locked={locked || undefined}
      role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} {...rest}>
      {!locked && tier === 5 ? <path d={RAYS} className="bos-emblem-rays" /> : null}
      {high ? <g className="bos-emblem-laurel"><path d={LAUREL} /><path d={LAUREL} transform="matrix(-1 0 0 1 96 0)" /></g> : null}
      <g transform={high ? `translate(0 ${tier === 5 ? 0 : -2}) ${scaled(body)}` : undefined}>
        {locked ? <>
          <path d={d} className="bos-emblem-blank" transform={scaled(.96)} />
          {progress ? <path d={d} className="bos-emblem-progress" transform={scaled(.96)} pathLength={1} strokeDasharray={`${Math.min(1, Math.max(0, progress))} 1`} /> : null}
        </> : <>
          <clipPath id={clip}><path d={d} transform={scaled(.87)} /></clipPath>
          <path d={d} className="bos-emblem-rim" />
          <path d={d} className="bos-emblem-plate" transform={scaled(.87)} />
          <path d="M-4-4H70L22 100H-4Z" className="bos-emblem-light" clipPath={`url(#${clip})`} />
          <path d={d} className="bos-emblem-line" transform={scaled(.76)} />
        </>}
        {glyph ? <>
          {locked ? null : <g transform={`translate(0 1.8) ${place}`} className="bos-emblem-under">{glyphPaths(glyph)}</g>}
          <g transform={place} className="bos-emblem-mark">{glyphPaths(glyph)}</g>
        </> : <text x="48" y={48 + lift} className="bos-emblem-mark bos-emblem-text" data-long={mark.length > 2 || undefined} textAnchor="middle" dominantBaseline="central">{mark}</text>}
        {!locked && (tier === 2 || tier === 3) ? <g className="bos-emblem-pips">{(tier === 2 ? [40, 56] : [32, 48, 64]).map((x) => <path key={x} d={starAt(x, 88, 6.6)} />)}</g> : null}
      </g>
      {!locked && tier === 5 ? <g className="bos-emblem-pips"><path d={starAt(48, 89, 7)} /></g> : null}
    </svg>
  )
}
