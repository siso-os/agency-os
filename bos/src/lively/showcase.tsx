// uihub: siso:bos-showcase
// People, products or places one at a time, the one in the middle large and its neighbours waiting at its sides. Arrows,
// keys, a swipe or a press on a neighbour turn it.
import { useRef, type CSSProperties, type ReactNode } from 'react'
import { useFollowing } from '../hooks/page.ts'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { BosFrame, Trunc } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { Scene } from '../art/index.ts'
import './lively.css'

export interface ShowcaseItem { id: string; name: string; line?: string; picture?: string; /** Where there is no picture. */ art?: ReactNode; tag?: string }
export interface ShowcaseProps extends BosCommon {
  items: ShowcaseItem[]
  /** The one in the middle; leave it out and the part keeps it. */
  current?: string
  onCurrent?: (id: string) => void
  onOpen?: (item: ShowcaseItem) => void
  /** After the last one comes the first. */
  round?: boolean
  'aria-label'?: string
}
export function Showcase({ items, current, onCurrent, onOpen, round = true, status, why, onRetry, className, ...rest }: ShowcaseProps) {
  const t = useBosT(), from = useRef<number | null>(null), given = items.findIndex((item) => item.id === current)
  const [own, setOwn] = useFollowing(Math.max(0, given), given)
  const count = items.length, at = Math.min(Math.max(0, given >= 0 ? given : own), Math.max(0, count - 1)), loops = round && count > 2
  const go = (to: number) => { const next = loops ? (to + count) % count : Math.min(count - 1, Math.max(0, to)); if (next === at) return; setOwn(next); onCurrent?.(items[next]!.id) }
  /** How far each one stands from the middle, the short way round. */
  const far = (i: number) => { const plain = i - at; return !loops ? plain : plain > count / 2 ? plain - count : plain < -count / 2 ? plain + count : plain }
  const near = items.length <= 5 ? items.map((_, i) => i) : Array.from({ length: 5 }, (_, i) => (loops ? (at + i - 2 + count) % count : at + i - 2)).filter((i) => i >= 0 && i < count)
  const here = items[at]
  return (
    <BosFrame status={status ?? (count ? 'ready' : 'empty')} why={why} onRetry={onRetry} label={t('show.label')} height={380}>{() => (
      <section className={['bos bos-show', className].filter(Boolean).join(' ')} aria-roledescription={t('show.roll')} aria-label={rest['aria-label'] ?? t('show.label')} onKeyDown={(event) => { if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') { event.preventDefault(); go(at + (event.key === 'ArrowRight' ? 1 : -1)) } }}>
        <div className="bos-show-stage" onPointerDown={(event) => { from.current = event.clientX }} onPointerUp={(event) => { const moved = event.clientX - (from.current ?? event.clientX); from.current = null; if (Math.abs(moved) > 40) go(at + (moved < 0 ? 1 : -1)) }} onPointerCancel={() => { from.current = null }}>
          {near.map((i) => { const item = items[i]!, place = far(i), middle = place === 0; return (
            <button key={item.id} type="button" className="bos-show-one" data-middle={middle || undefined} data-out={Math.abs(place) > 1 || undefined} style={{ '--place': place } as CSSProperties} tabIndex={middle ? 0 : -1} aria-hidden={middle ? undefined : true} aria-label={middle ? item.name : undefined} onClick={() => (middle ? onOpen?.(item) : go(i))}>
              {item.picture ? <img src={item.picture} alt="" draggable={false} decoding="async" /> : <span>{item.art ?? <Scene name="calm" width={180} />}</span>}{item.tag ? <em>{item.tag}</em> : null}
            </button>) })}
        </div>
        <div className="bos-show-foot">
          {count > 1 ? <button type="button" aria-label={t('show.back')} disabled={!loops && at === 0} onClick={() => go(at - 1)}><ArrowLeft aria-hidden="true" /></button> : null}
          <p aria-live="polite" key={here?.id}><Trunc>{here?.name ?? ''}</Trunc>{here?.line ? <Trunc lines={2} className="bos-show-line">{here.line}</Trunc> : null}<span className="sr-only">{t('show.place', { place: at + 1, count })}</span></p>
          {count > 1 ? <button type="button" aria-label={t('show.next')} disabled={!loops && at === count - 1} onClick={() => go(at + 1)}><ArrowRight aria-hidden="true" /></button> : null}
        </div>
      </section>
    )}</BosFrame>
  )
}
