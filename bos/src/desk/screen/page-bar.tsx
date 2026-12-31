// origin: siso build. One bar at the top of the app says where you are and holds the screen's buttons; the page below it is
// the work alone.
//   PageHead   the kit's PageHead, drawn into the shell's bar: the title, and from 768 px the actions beside it (on a
//              phone they stay in the page, under the bar). `menu` is the screen's "…" (MoreMenu): in the bar at every
//              width, so on a phone it never takes a row of the page. Its `lead` is a sentence about the screen, so it is drawn in
//              the help panel, never on the page.
//   HelpNote   words that explain (how something is counted, what a button will do later). In the app they are read in the
//              help panel; the page itself draws nothing.
//   HelpField  the same for a sentence that sat under one field: read in the panel under the field's own name.
// A page drawn with no bar around it (a test, a page inside another app) shows all three in place, as before.
import { createContext, useContext, useSyncExternalStore, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { PageHead as KitPageHead, type PageHeadProps } from '@siso-blocks/ui'

export interface PageBar {
  /** Where the title goes; null until the bar has drawn. */
  title: HTMLElement | null
  /** Where the actions go from 768 px. */
  actions: HTMLElement | null
  /** Where words that explain go; null while the help panel is shut. */
  notes: HTMLElement | null
}
const PageBarContext = createContext<PageBar | null>(null)
export const PageBarProvider = PageBarContext.Provider
/** Whether the page is inside the app's bar. */
export const usePageBar = () => useContext(PageBarContext)

const DESK = '(min-width: 768px)'
const canAsk = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function'
const useDesk = () => useSyncExternalStore((changed) => {
  if (!canAsk()) return () => {}
  const list = window.matchMedia(DESK)
  list.addEventListener?.('change', changed)
  return () => list.removeEventListener?.('change', changed)
}, () => !canAsk() || window.matchMedia(DESK).matches, () => true)

export function PageHead({ menu, ...props }: PageHeadProps & { menu?: ReactNode }) {
  const bar = useContext(PageBarContext)
  const desk = useDesk()
  if (!bar) return <KitPageHead {...props} actions={menu != null ? <>{props.actions}{menu}</> : props.actions} />
  const { title, lead, actions, children, className, ...attributes } = props
  const below = children != null || (!desk && actions != null)
  return <>
    {bar.title ? createPortal(<div {...attributes} className="dk-bar-title" data-page-title=""><h1>{title}</h1></div>, bar.title) : null}
    {bar.actions && ((desk && actions != null) || menu != null) ? createPortal(<div className="dk-bar-actions" data-page-actions="">{desk ? actions : null}{menu}</div>, bar.actions) : null}
    {lead != null && bar.notes ? createPortal(<p data-help-lead="">{lead}</p>, bar.notes) : null}
    {below ? <div className={['dk-page-head', className].filter(Boolean).join(' ')} data-band="">
      {!desk && actions != null ? <div className="kit-pagehead-actions">{actions}</div> : null}
      {children}
    </div> : null}
  </>
}

export function HelpNote({ children, className }: { children: ReactNode; className?: string }) {
  const bar = useContext(PageBarContext)
  if (!bar) return <p className={className ?? 'm-0 text-sm text-muted-foreground'}>{children}</p>
  return bar.notes ? createPortal(<p>{children}</p>, bar.notes) : null
}

export function HelpField({ name, children, className }: { name: ReactNode; children: ReactNode; className?: string }) {
  const bar = useContext(PageBarContext)
  if (!bar) return <p className={className ?? 'm-0 text-sm text-muted-foreground'}>{children}</p>
  return bar.notes ? createPortal(<p><b>{name}</b> {children}</p>, bar.notes) : null
}
