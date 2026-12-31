// origin: siso build. An honest refusal for a the desk screen, said once.
// A role the server refuses sees one notice in the kit's forbidden look: the page is not for its role, why (the server's
// own words when it gave them), and the way back to Today. Never "Thử lại": asking the server the same thing again
// cannot help a role it refuses (MDN, 403: "repeating the request without modification will fail"). Research and the
// walk's rules (refusal-dishonest, refusal-twice, refusal-retry, refusal-controls, refusal-hid-open):
// tools/livecheck/README.md.
//   RefusedNotice  the refusal itself.
//   LoadFailed     a failed read told with the one action that can help: Thử lại where the server did not answer or
//                  broke; the refusal for a 403; the kit's words alone for a missing page or an ended session.
//   RefusalScope   around a page (the shell's outlet): when several bands of one page are refused, only the first says so,
//                  and a refused page draws its title and that notice only: no search, filter, create button or table
//                  that the server would refuse too (the walk's rule refusal-controls). A page is refused only when no
//                  read of its own answered (`answered`, told by the shell): one refused band, a 403 that comes late or
//                  a grant taken away while the page is open never empties a page that drew what the role may see.
//   RefusalRegion  a part of a page with its own way in and out (the kit's Drawer and TabPanel set it): on a page that
//                  drew what the role may see, a refusal inside is said in that region, once, and hides nothing else
//                  (the page behind a drawer, the tab bar above a tab). On a page where nothing answered it is the
//                  page's one refusal, as any other. Primer's "degraded experiences" and Next.js's error.js (the layout
//                  above a failed segment stays): lanes/walk/NOTES.md, slice 4.
//   `part`         on RefusedNotice or LoadFailed: this band only; the page keeps its other bands and controls.
import { useId, useMemo, useSyncExternalStore, type ReactNode } from 'react'
import { Button, StateNotice, buttonVariants, noticeForStatus } from '@siso-blocks/ui'
import { useLayerT } from './layer-words.ts'
import { AnsweredContext, RegionContext, ScopeContext, pageRefused, useFirstRefusal, type Scope } from './use-refusal.ts'

function createScope(): Scope {
  const scope: Scope = {
    ids: [], listeners: new Set(),
    subscribe: (fn) => { scope.listeners.add(fn); return () => scope.listeners.delete(fn) },
    set: (ids) => { scope.ids = ids; for (const fn of scope.listeners) fn() },
  }
  return scope
}

/** The class on the one refusal a page draws; the hiding rule below keeps it, its parents and the page's title. */
export const REFUSAL_CLASS = 'desk-refusal'
/**
 * A refused page: everything inside it but the title (h1), the refusal and the boxes that hold them is not drawn. Added
 * to the page only while it is refused, so an open page never pays for the :has() test.
 */
export const REFUSED_PAGE_CSS = `[data-refused-page] :not(h1, h1 *, .${REFUSAL_CLASS}, .${REFUSAL_CLASS} *, :has(h1, .${REFUSAL_CLASS})) { display: none !important; }`

/**
 * One page: inside it, a refusal is drawn once, by the first refused band; the others draw nothing. `answered`: a read
 * of this page's own answered (the shell counts them; the walk's rule refusal-hid-open checks it). While it is true the
 * page is never hidden as refused, whatever is refused on it.
 */
export function RefusalScope({ children, answered = false }: { children: ReactNode; answered?: boolean }) {
  const scope = useMemo(createScope, [])
  const refused = useSyncExternalStore(scope.subscribe, () => pageRefused(scope.ids, answered), () => false)
  return (
    <ScopeContext.Provider value={scope}>
      <AnsweredContext.Provider value={answered}>
        <RegionContext.Provider value={null}>
          <div className="contents" data-refusal-scope="" data-refused-page={refused ? '' : undefined}>
            {refused ? <style>{REFUSED_PAGE_CSS}</style> : null}
            {children}
          </div>
        </RegionContext.Provider>
      </AnsweredContext.Provider>
    </ScopeContext.Provider>
  )
}

/** A drawer's body or a tab's panel: on a page that drew, its refusal is said in it, once, apart from the page's. */
export function RefusalRegion({ children }: { children: ReactNode }) {
  return <RegionContext.Provider value={useId()}>{children}</RegionContext.Provider>
}

/**
 * The refusal: the page is not for this role, why, and the way back (Today, or `home`). `part` for one band of a page
 * the role may otherwise use: the page keeps its other bands and controls. Inside a drawer or a tab (RefusalRegion) it
 * is said there on a page that drew, and is the page's refusal on a page where nothing answered.
 */
export function RefusedNotice({ why, home = '/', className, part = false }: { why?: ReactNode; home?: string; className?: string; part?: boolean }) {
  const t = useLayerT()
  if (!useFirstRefusal(part)) return null
  const said = typeof why === 'string' ? why.trim() : why
  return (
    <StateNotice kind="forbidden" className={[REFUSAL_CLASS, className].filter(Boolean).join(' ')} title={t(part ? 'refusal.titlePart' : 'refusal.title')} why={said || t('refusal.why')}
      action={<a href={home} className={buttonVariants({ variant: 'outline' })} data-refusal-back="">{t('refusal.back')}</a>} />
  )
}

/**
 * A failed read, told once. `status` is the HTTP status (0: no answer). `why` is the server's own words. Thử lại only
 * where trying again can help: the server did not answer (0) or broke (500 and up), or another 4xx a page can retry.
 * `part`: a refusal here refuses this band only (RefusedNotice).
 */
export function LoadFailed({ status, why, onRetry, retryLabel, className, part }: {
  status: number; why?: ReactNode; onRetry?: () => void; retryLabel?: string; className?: string; part?: boolean
}) {
  const t = useLayerT()
  if (status === 403) return <RefusedNotice why={why} className={className} part={part} />
  const n = noticeForStatus(status)
  const canRetry = onRetry && status !== 401 && status !== 404
  return (
    <StateNotice kind={n.kind} className={className} title={n.title} why={why || n.why}
      action={canRetry ? <Button variant="outline" size="sm" onClick={onRetry}>{retryLabel ?? t('refusal.retry')}</Button> : undefined} />
  )
}
