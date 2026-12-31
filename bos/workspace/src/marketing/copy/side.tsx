// origin: siso build. One product large, the others quiet at the left, the next one with a key. On a phone the list is the page, and the one picked a page of
// its own that the bar on top goes back from. The address says which one is open.
import type { ReactNode } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { Ground } from '../../base/art.tsx'
import { useKeys } from '../../base/keys.ts'
import { Picture } from '../../base/picture.tsx'
import { groundFor } from '../ground.ts'
import { fill } from '../said.ts'
import { useCopyWords } from './said.ts'

export interface Line { id: string; name: string; hint: ReactNode; picture?: string; wrong?: boolean }
export function Side({ label, tools, after, lines, open, picked, onPick, keys, children }: { label: string; tools?: ReactNode; after?: ReactNode; lines: Line[]; open?: string; /** Somebody chose it: a phone shows it alone. */ picked: boolean; onPick: (id: string) => void; keys?: Record<string, () => void>; children?: ReactNode }) {
  const t = useCopyWords(), at = lines.findIndex((one) => one.id === open), step = (by: number) => { const next = lines[at + by]; if (next) onPick(next.id) }
  useKeys({ ArrowDown: () => step(1), ArrowUp: () => step(-1), j: () => step(1), k: () => step(-1), ...keys })
  return (
    <div className="ws-mk-side" data-picked={picked || undefined}>
      <nav aria-label={label}>{tools}
        <ul>{lines.map((one) => <li key={one.id}><button type="button" aria-current={one.id === open || undefined} onClick={() => onPick(one.id)}><Picture {...(one.picture ? { src: one.picture } : {})} /><b>{one.name}</b><small data-wrong={one.wrong || undefined}>{one.hint}</small></button></li>)}</ul>{after}
      </nav>
      <section aria-label={lines[at]?.name}>{children}
        {at < 0 || lines.length < 2 ? null : <footer className="ws-mk-steps"><Button variant="ghost" size="icon" disabled={!at} aria-label={t.before} onClick={() => step(-1)}><ChevronUp aria-hidden="true" /></Button><Button variant="ghost" size="icon" disabled={at === lines.length - 1} aria-label={t.after} onClick={() => step(1)}><ChevronDown aria-hidden="true" /></Button><span>{fill(t.place, { n: at + 1, all: lines.length })}</span><small>{keys ? t.keysRead : t.keysSay}</small></footer>}
      </section>
    </div>
  )
}
/** The product with its picture, and beside it whatever is written or read. */
export function Large({ id, name, picture, says, children }: { id?: string; name: string; picture?: string; says: ReactNode; children: ReactNode }) {
  const init = [...name.trim()][0] ?? ''
  return <div className="ws-mk-large">{picture ? <Picture key={picture} src={picture} soon /> : <div className="ws-mk-large-cover" aria-hidden="true"><Ground name={groundFor('letter', id || name)} quiet still /><span>{init}</span></div>}<div className="ws-mk-text"><header><h2>{name}</h2><p>{says}</p></header>{children}</div></div>
}
