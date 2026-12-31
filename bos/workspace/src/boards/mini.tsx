// origin: siso build. A board as a small picture, drawn from what is kept and without the engine: a list of boards loads nothing, and no
// picture of one is ever out of date.
import { memo, useId, type SVGProps } from 'react'
import { usePageMode } from '@siso-blocks/bos'
import type { Board } from '../base/model.ts'
import { letters } from './fonts.ts'
import { baseline, corner, diamondOf, edges, faceOf, headOf, inOrder, lineOf, reach, shuts, strokeOf, type Thing } from './shapes.ts'
import { usePictures } from '../files/use-kept.ts'

letters()
/** How it is filled and lined. Dashes and dots are as long as the engine makes them. */
function inkOf(one: Thing): SVGProps<SVGPathElement> {
  const none = (colour: string) => !colour || colour === 'transparent', wide = one.strokeWidth
  return { fill: none(one.backgroundColor) ? 'none' : one.backgroundColor, fillOpacity: one.fillStyle === 'solid' ? undefined : .5, stroke: none(one.strokeColor) ? 'none' : one.strokeColor, strokeWidth: wide, strokeDasharray: one.strokeStyle === 'dashed' ? `8 ${8 + wide}` : one.strokeStyle === 'dotted' ? `1.5 ${6 + wide}` : undefined, strokeLinecap: 'round', strokeLinejoin: 'round' }
}
function Words({ one }: { one: Thing }) {
  const size = one.fontSize ?? 20, high = size * (one.lineHeight ?? 1.25), x = one.textAlign === 'center' ? one.width / 2 : one.textAlign === 'right' ? one.width : 0
  return <text fill={one.strokeColor} fontFamily={faceOf(one.fontFamily)[0]} fontSize={size} textAnchor={one.textAlign === 'center' ? 'middle' : one.textAlign === 'right' ? 'end' : 'start'} style={{ whiteSpace: 'pre' }}>{(one.text ?? '').split('\n').map((line, n) => <tspan key={n} x={x} y={n * high + baseline(one)}>{line}</tspan>)}</text>
}
function Picture({ one, url }: { one: Thing; url?: string }) {
  if (!url) return <rect width={one.width} height={one.height} rx={corner(Math.min(one.width, one.height), one.roundness)} fill="#e9ecef" />
  const [sx, sy] = one.scale ?? [1, 1], cut = one.crop, flip = sx < 0 || sy < 0 ? `translate(${sx < 0 ? one.width : 0} ${sy < 0 ? one.height : 0}) scale(${sx} ${sy})` : undefined
  return <g transform={flip}><svg width={one.width} height={one.height} viewBox={cut ? `${cut.x} ${cut.y} ${cut.width} ${cut.height}` : `0 0 ${one.width} ${one.height}`} preserveAspectRatio="none"><image className="ws-sketch-photo" href={url} width={cut?.naturalWidth ?? one.width} height={cut?.naturalHeight ?? one.height} preserveAspectRatio="none" /></svg></g>
}
function Shape({ one, url, hole }: { one: Thing; url?: string; /** The words on an arrow, which it stops for. */ hole?: string }) {
  const ink = inkOf(one), { width: w, height: h } = one
  if (one.type === 'text') return <Words one={one} />
  if (one.type === 'image') return <Picture one={one} url={url} />
  if (one.type === 'ellipse') return <ellipse cx={w / 2} cy={h / 2} rx={w / 2} ry={h / 2} {...(ink as object)} />
  if (one.type === 'diamond') return <path d={diamondOf(one)} {...ink} />
  if (one.type === 'freedraw') return <path d={strokeOf(one.points ?? [])} {...ink} fill={shuts(one.points) ? ink.fill : 'none'} strokeWidth={one.strokeWidth * 2.6} />
  if (one.points) return <g mask={hole}><path d={lineOf(one)} {...ink} fill={one.type === 'line' && shuts(one.points) ? ink.fill : 'none'} />{(['start', 'end'] as const).map((end) => { const head = headOf(one, end); return head ? <path key={end} d={head.path} {...ink} strokeDasharray={undefined} fill={head.full ? one.strokeColor : 'none'} /> : null })}</g>
  if (one.type.endsWith('frame') && one.type !== 'iframe') return <><rect width={w} height={h} rx={8} fill="none" stroke="#bbb" strokeWidth={2} /><text y={-8} fontSize={14} fill="#999">{one.name ?? ''}</text></>
  return <rect width={w} height={h} rx={corner(Math.min(w, h), one.roundness)} {...(ink as object)} />
}
export const Mini = memo(function Mini({ drawn, pictures, label }: { drawn: Board['drawn']; pictures?: Board['pictures']; /** Read out; without it the picture is only looked at. */ label?: string }) {
  const id = useId(), mode = usePageMode(), urls = usePictures(pictures), things = inOrder(drawn), all = reach(things), named = new Map(things.map((one) => [one.id, one]))
  if (!all) return <svg className="ws-sketch" aria-hidden="true" />
  const pad = Math.max(16, Math.max(all.width, all.height) * .035), arrowed = things.filter((one) => one.type === 'text' && named.get(one.containerId ?? '')?.points)
  const box = [all.x - pad, all.y - pad, all.width + pad * 2, all.height + pad * 2]
  return (
    <svg className="ws-sketch" data-dark={mode === 'dark' || undefined} viewBox={box.map((one) => Math.round(one * 10) / 10).join(' ')} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {arrowed.map((text) => { const line = named.get(text.containerId!)!, [x, y] = box as [number, number]; return <mask key={text.id} id={`${id}${text.id}`} maskUnits="userSpaceOnUse" x={x - line.x} y={y - line.y} width={box[2]} height={box[3]}><rect x={x - line.x} y={y - line.y} width={box[2]} height={box[3]} fill="#fff" /><rect x={text.x - line.x - 6} y={text.y - line.y - 2} width={text.width + 12} height={text.height + 4} fill="#000" /></mask> })}
      {things.map((one) => {
        const [a, b, c, d] = edges(one), turn = one.angle ? ` rotate(${one.angle * 180 / Math.PI} ${(a + c) / 2 - one.x} ${(b + d) / 2 - one.y})` : '', text = arrowed.find((other) => other.containerId === one.id)
        return <g key={one.id} transform={`translate(${one.x} ${one.y})${turn}`} opacity={one.opacity < 100 ? one.opacity / 100 : undefined}><Shape one={one} url={one.fileId ? urls[one.fileId] : undefined} hole={text ? `url(#${id}${text.id})` : undefined} /></g>
      })}
    </svg>
  )
})
