// uihub: siso:bos-route-stops
// A delivery route as the driver works it: numbered stops in order, each with the address, ETA, what to collect on
// delivery, and done / next / not yet / failed. The total to collect and the progress sit on top. No map library.
import { Money, formatNumber } from '@siso-blocks/ui'
import { BosFrame, MoreRow, Trunc, useWindow } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import './ops.css'

export type StopState = 'done' | 'next' | 'todo' | 'failed'

export interface RouteStop {
  id: string
  name: string
  address: string
  /** HH:mm estimate. */
  eta?: string
  state: StopState
  /** Cash on delivery, integer đồng. */
  cod?: number
}

export interface RouteStopsProps extends BosCommon {
  stops: RouteStop[]
  onOpen?: (stop: RouteStop) => void
}

const TONES = { done: 'ok', next: 'info', todo: 'quiet', failed: 'crit' } as const

export function RouteStops({ stops, onOpen, status, why, onRetry, className }: RouteStopsProps) {
  const t = useBosT()
  const win = useWindow(stops, 50)
  const effective = (status ?? 'ready') === 'ready' && !stops.length ? 'empty' : status
  return (
    <BosFrame status={effective} why={why} onRetry={onRetry} label={t('route.label')} height={260}>
      {() => {
        const done = stops.filter((stop) => stop.state === 'done').length
        const cod = stops.reduce((sum, stop) => sum + (stop.state === 'failed' ? 0 : stop.cod ?? 0), 0)
        return (
          <div className={['bos bos-route', className].filter(Boolean).join(' ')}>
            <div className="bos-head">
              <span className="bos-sub bos-num">{t('route.progress', { done: formatNumber(done), total: formatNumber(stops.length) })}</span>
              <span className="bos-route-total"><span className="bos-muted">{t('route.totalCod')}</span> <Money value={cod} tone="auto" /></span>
            </div>
            <ol className="bos-list" aria-label={t('route.caption')}>
              {win.shown.map((stop, index) => {
                const body = (
                  <>
                    <span className="bos-route-n bos-num" data-state={stop.state} aria-label={t('route.stop', { n: index + 1 })}>{index + 1}</span>
                    <span className="bos-route-body">
                      <span className="bos-route-name"><Trunc>{stop.name}</Trunc></span>
                      <span className="bos-sub"><Trunc>{stop.address}</Trunc></span>
                    </span>
                    <span className="bos-route-side">
                      <span className="bos-chip" data-tone={TONES[stop.state]}>{t(`route.${stop.state}`)}</span>
                      {stop.eta ? <span className="bos-sub bos-num">{t('route.eta', { time: stop.eta })}</span> : null}
                      {stop.cod ? <span className="bos-sub"><span className="sr-only">{t('route.cod')} </span><Money value={stop.cod} tone="auto" /></span> : null}
                    </span>
                  </>
                )
                return (
                  <li key={stop.id} className="bos-route-row" data-state={stop.state}>
                    {onOpen ? <button type="button" className="bos-row-btn" onClick={() => onOpen(stop)}>{body}</button> : <div className="bos-row-btn" data-static="">{body}</div>}
                  </li>
                )
              })}
            </ol>
            {win.hasMore ? <MoreRow shown={win.shown.length} total={win.total} step={win.step} onMore={win.showMore} /> : null}
          </div>
        )
      }}
    </BosFrame>
  )
}
