// origin: siso build. The pages as they will be printed: the same strokes the file is written with, drawn on the screen.
import type { Op, Page } from './flow.ts'
import type { Shown } from './use-print.ts'
import { words } from '../base/words.ts'

const useT = words({ page: 'Page', of: 'of' }, { page: 'Trang', of: '/' })
const FACE = { plain: { fontWeight: 400 }, bold: { fontWeight: 600 }, slant: { fontStyle: 'italic' } } as const
function Stroke({ op, urls }: { op: Op; urls: Shown['urls'] }) {
  switch (op.t) {
    case 'text': return <text x={op.x} y={op.y} fontSize={op.size} fill={op.ink} style={FACE[op.as]} xmlSpace="preserve">{op.text}</text>
    case 'line': return <line x1={op.x} x2={op.to} y1={op.y} y2={op.y} stroke={op.ink} strokeWidth={op.w} />
    case 'box': return <rect x={op.x} y={op.y} width={op.wide} height={op.tall} fill={op.ink ?? 'none'} stroke={op.edge} strokeWidth={op.w} />
    case 'path': return <path d={op.d} transform={`translate(${op.x} ${op.y}) scale(${op.by})`} fill={op.w ? 'none' : op.ink} stroke={op.w ? op.ink : undefined} strokeWidth={op.w} strokeLinecap="round" />
    case 'picture': { const url = urls.get(op.url); return url ? <image href={url} x={op.x} y={op.y} width={op.wide} height={op.tall} preserveAspectRatio="none" /> : null }
    case 'link': return <a href={op.href} target="_blank" rel="noopener noreferrer"><rect x={op.x} y={op.y} width={op.wide} height={op.tall} fill="transparent" /></a>
  }
}
export function Pages({ pages, urls, name }: { pages: Page[]; urls: Shown['urls']; name: string }) {
  const t = useT(), first = pages[0], roll = !!first && first.wide <= 260, compact = !!first && !roll && first.wide <= 440
  return <div translate="no" className="ws-print-pages notranslate" data-size={roll ? '80mm' : compact ? 'A5' : undefined}>{pages.map((page, n) => <svg key={n} viewBox={`0 0 ${page.wide} ${page.tall}`} role="img" aria-label={pages.length > 1 ? `${name}, ${t.page} ${n + 1} ${t.of} ${pages.length}` : name}>{page.ops.map((op, k) => <Stroke key={k} op={op} urls={urls} />)}</svg>)}</div>
}
