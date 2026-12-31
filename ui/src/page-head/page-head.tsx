// uihub: 21st:asanshay__page-header
import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import './page-head.css'

export type PageHeadProps = Omit<ComponentPropsWithoutRef<'header'>, 'title' | 'children'> & {
  title: ReactNode
  lead?: ReactNode
  actions?: ReactNode
  children?: ReactNode
  [attribute: `data-${string}`]: unknown
}

/** One title per screen, with actions beside it and tabs or filters in the next row. Under 768 px the lead is not
 *  drawn (a phone shows the title only); pass a PageActions as `actions` to keep them on the title's row there. */
export function PageHead({ title, lead, actions, children, className, ...attributes }: PageHeadProps) {
  return (
    <header data-band="" {...attributes} className={['kit-pagehead', className].filter(Boolean).join(' ')}>
      <div className="kit-pagehead-row">
        <div className="kit-pagehead-copy">
          <h1 className="kit-pagehead-title">{title}</h1>
          {lead != null && <p className="kit-pagehead-lead">{lead}</p>}
        </div>
        {actions != null && <div className="kit-pagehead-actions">{actions}</div>}
      </div>
      {children != null && <div className="kit-pagehead-children">{children}</div>}
    </header>
  )
}
