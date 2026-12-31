// origin: siso build. Three small things the pages share: a card with a name, a page's head, and the page's own two columns.
import type { ReactNode } from 'react'
import { ArrowRight } from 'lucide-react'

export function Panel({ title, more, tool, bare, flat, className, children }: { title?: string; more?: { label: string; href: string }; tool?: ReactNode; /** No padding: a table or a board fills it. */ bare?: boolean; /** Only the name over it: what is inside is already cards. */ flat?: boolean; className?: string; children: ReactNode }) {
  return (
    <section className={['st-panel', className].filter(Boolean).join(' ')} data-bare={bare || undefined} data-flat={flat || undefined}>
      {title ? <header className="st-panel-head"><h2>{title}</h2>{tool}{more ? <a href={more.href}>{more.label}<ArrowRight aria-hidden="true" /></a> : null}</header> : null}
      {children}
    </section>
  )
}
export function Head({ title, note, children }: { title: string; note?: ReactNode; children?: ReactNode }) {
  return <header className="st-head"><div><h1>{title}</h1>{note ? <p>{note}</p> : null}</div>{children ? <div className="st-head-tools">{children}</div> : null}</header>
}
export function Two({ children, side }: { children: ReactNode; side: ReactNode }) {
  return <div className="st-two"><div className="st-col">{children}</div><div className="st-col">{side}</div></div>
}
