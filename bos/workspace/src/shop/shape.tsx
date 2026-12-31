// origin: siso build. The drawing of a thing that has no photograph (`shapes.ts`). Its colours are the shop's: whoever places it says what `--shape` is.
import type { CSSProperties } from 'react'
import { DRAWN, lettersOf, shapeOf, tintFor } from './shapes.ts'

export function Shape({ id, name, group, className }: { id: string; name: string; group?: string; className: string }) {
  const is = shapeOf({ name, group }), { a, b, c, line, at: [x, y, size] } = DRAWN[is], much = tintFor(id)
  return <svg className={className} viewBox="0 0 120 120" aria-hidden="true" data-shape={is} style={{ '--shape-tint': `${much}%` } as CSSProperties}><path d="M18 106h84v3H18z" fill="var(--shape-b)" opacity=".18" />{line ? <path d={line} fill="none" stroke="var(--shape-b)" strokeWidth="6" /> : null}<path d={a} fill="var(--shape-a)" /><path d={b} fill="var(--shape-b)" />{c ? <path d={c} fill="var(--shape-c)" /> : null}<text x={x} y={y} fontSize={size} fontWeight="700" textAnchor="middle" fill={c ? 'var(--shape-b)' : much < 80 ? 'var(--shape-ink)' : 'var(--shape-c)'}>{lettersOf(name)}</text></svg>
}
