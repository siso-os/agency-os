// origin: siso build. The outline a workspace page wears while its code or data is on its way: its real mark and name,
// then rows, columns, cards, calendar cells, a picture wall, a split pane or a big hero in the page's true positions.
import { useContext } from 'react'
import type { Module } from '../modules.tsx'
import { BarContext } from './bar.ts'
import { HourHead } from './sky/waits.tsx'
import { OUTLINE_DELAY_MS, TABBED, outlineFor, type Outline } from './outline.ts'
import { useOutlineShow } from './use-outline.ts'
import { words } from './words.ts'
import './page-outline.css'

const useT = words(
  { loading: 'Loading {page}', page: 'page' },
  { loading: 'Đang mở {page}', page: 'trang' },
)

type ModuleHead = Pick<Module, 'id' | 'label'> & Partial<Pick<Module, 'mark' | 'icon' | 'outline'>>

export interface PageOutlineProps {
  module?: ModuleHead
  outline?: Outline
  /** Set false when wrapping data loading; defaults true for Suspense fallback usage. */
  waiting?: boolean
  /** 0: it is there from the first draw. */
  delayMs?: number
}

export function PageOutline({ module, outline, waiting = true, delayMs = OUTLINE_DELAY_MS }: PageOutlineProps) {
  const shown = useOutlineShow(waiting, delayMs)
  const bar = useContext(BarContext)
  const t = useT()
  const kind = outline ?? outlineFor(module)
  const label = module?.label ?? t.page
  const tabbed = !!module && TABBED.has(module.id)
  const outer = kind === 'split' ? 'ws-ol ws-ol-split' : kind === 'big' ? 'ws-ol ws-ol-big ws-rise' : 'ws-sheet ws-ol'

  if (!shown) return <div className={outer} data-outline={kind} data-state="quiet" aria-busy="true" />

  const status = <span className="sr-only" role="status" aria-live="polite">{t.loading.replace('{page}', label)}</span>

  if (kind === 'split') {
    return (
      <div className={outer} data-outline="split" data-state="shown" aria-busy="true">
        {status}
        <div className="ws-ol-rail" aria-hidden="true">
          {[0, 1, 2, 3, 4, 5, 6].map((n) => <i key={n} className="ws-ol-bar" />)}
        </div>
        <div className="ws-ol-pane" aria-hidden="true">
          {!bar ? <header className="ws-head"><div><h1>{label}</h1></div></header> : null}
          <i className="ws-ol-bar" />
          <i className="ws-ol-bar" />
          <i className="ws-ol-bar" />
          <i className="ws-ol-bar" />
        </div>
      </div>
    )
  }

  if (kind === 'big') {
    // Home opens with a picture of this hour, so its place has that light from the start. The other big pages are pale, and wait so.
    const inHead = <>
      {!bar ? <h1>{label}</h1> : null}
      <i className="ws-ol-bar" style={{ inlineSize: '28%' }} />
    </>
    return (
      <div className={outer} data-outline="big" data-state="shown" aria-busy="true">
        {status}
        <div aria-hidden="true">
          {module?.id === 'home' ? <HourHead className="ws-ol-hero">{inHead}</HourHead> : <div className="ws-ol-hero">{inHead}</div>}
          <div className="ws-ol-big-body">
            <Cards count={4} />
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className={outer} data-outline={kind} data-state="shown" aria-busy="true">
      {status}
      <div className="ws-ol-in" aria-hidden="true">
        {!bar ? (
          <header className="ws-head">
            <div>
              <h1>{label}</h1>
            </div>
            <div className="ws-head-do"><i className="ws-ol-bar ws-ol-act" /></div>
          </header>
        ) : null}
        {tabbed ? <div className="ws-ol-tabs"><i className="ws-ol-bar" /><i className="ws-ol-bar" /><i className="ws-ol-bar" /></div> : null}
        <Body kind={kind} />
      </div>
    </div>
  )
}

function Body({ kind }: { kind: Exclude<Outline, 'split' | 'big'> }) {
  if (kind === 'board') {
    return (
      <div className="ws-ol-board">
        {[0, 1, 2].map((col) => (
          <div key={col} className="ws-ol-col">
            <i className="ws-ol-bar" />
            {[0, 1, 2].map((row) => <div key={row} className="ws-ol-card"><i className="ws-ol-bar" /><i className="ws-ol-bar" /></div>)}
          </div>
        ))}
      </div>
    )
  }
  if (kind === 'cards') return <Cards count={6} />
  if (kind === 'days') {
    return (
      <div className="ws-ol-days">
        {Array.from({ length: 14 }, (_, n) => (
          <div key={n} className="ws-ol-day">
            <i className="ws-ol-bar" />
            {n % 2 === 0 ? <i className="ws-ol-bar" /> : null}
          </div>
        ))}
      </div>
    )
  }
  if (kind === 'wall') {
    return (
      <div className="ws-ol-wall">
        {[0, 1, 2, 3, 4, 5, 6, 7].map((n) => <i key={n} className="ws-ol-bar ws-ol-frame" />)}
      </div>
    )
  }
  return (
    <div className="ws-ol-list">
      {[0, 1, 2, 3, 4, 5].map((n) => (
        <div key={n} className="ws-ol-row">
          <i className="ws-ol-bar ws-ol-face" />
          <div className="ws-ol-lines"><i className="ws-ol-bar" /><i className="ws-ol-bar" /></div>
          <i className="ws-ol-bar ws-ol-end" />
        </div>
      ))}
    </div>
  )
}

function Cards({ count }: { count: number }) {
  return (
    <div className="ws-ol-cards">
      {Array.from({ length: count }, (_, n) => (
        <div key={n} className="ws-ol-tile">
          <i className="ws-ol-bar ws-ol-cover" />
          <div className="ws-ol-tile-in"><i className="ws-ol-bar" /><i className="ws-ol-bar" /></div>
        </div>
      ))}
    </div>
  )
}
