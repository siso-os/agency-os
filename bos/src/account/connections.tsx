// uihub: siso:bos-connections
// Other services joined to the business: what each can read and change in plain words, working or broken since when,
// connect, repair, and remove. Service marks are passed in as nodes, with a drawn letter mark as default.
import { useMemo, useState, type ReactNode } from 'react'
import { Plug, Search, Unplug, Wrench } from 'lucide-react'
import { Button, ConfirmDialog, StatusBadge, fold } from '@siso-blocks/ui'
import { BosFrame, MoreRow, Trunc, useWindow } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { ServiceMark, formatAcctDate } from './shared.tsx'
import './account.css'

export type ConnectionState = 'working' | 'broken' | 'available'

export interface ServiceConnection {
  id: string
  name: string
  /** Optional custom logo node; defaults to a drawn letter mark. */
  mark?: ReactNode
  category?: string
  state: ConnectionState
  /** When connected (ISO yyyy-mm-dd). */
  since?: string
  /** When it broke (ISO yyyy-mm-dd). */
  brokenSince?: string
  /** Plain error reason when broken. */
  brokenReason?: string
  /** Plain-word summary of what it can read. */
  reads: readonly string[]
  /** Plain-word summary of what it can change. */
  changes: readonly string[]
}

export interface ConnectionsProps extends BosCommon {
  services: readonly ServiceConnection[]
  onConnect?: (id: string) => void
  onRepair?: (id: string) => void
  onRemove?: (id: string) => void
}

type Filter = 'all' | ConnectionState

export function Connections({
  services,
  onConnect,
  onRepair,
  onRemove,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: ConnectionsProps) {
  const t = useBosT()
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const [removing, setRemoving] = useState<ServiceConnection | null>(null)

  const counts = useMemo(() => {
    const c = { all: services.length, working: 0, broken: 0, available: 0 }
    for (const s of services) c[s.state]++
    return c
  }, [services])

  const filtered = useMemo(() => {
    const q = fold(query.trim())
    return services.filter((s) => {
      if (filter !== 'all' && s.state !== filter) return false
      if (!q) return true
      const hay = fold([s.name, s.category, ...s.reads, ...s.changes].filter(Boolean).join(' '))
      return q.split(/\s+/).every((word) => hay.includes(word))
    })
  }, [services, filter, query])

  const win = useWindow(filtered, 24)
  const effectiveStatus = status && status !== 'ready' ? status : services.length ? 'ready' : 'empty'

  return (
    <BosFrame status={effectiveStatus} why={why} onRetry={onRetry} label={t('acctConn.label')} height={460}>
      {() => (
        <div className={['bos bos-acct-page bos-conn', className].filter(Boolean).join(' ')}>
          <header className="bos-acct-page-head">
            <h1 className="bos-acct-h1">{t('acctConn.title')}</h1>
            <div className="bos-set-search bos-conn-search">
              <Search size={16} aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('acctConn.search')}
                aria-label={t('acctConn.search')}
              />
            </div>
          </header>

          <div className="bos-conn-filters" role="group" aria-label={t('acctConn.label')}>
            {(['all', 'working', 'broken', 'available'] as const).map((key) => {
              const label = key === 'all' ? t('acctConn.all') : key === 'working' ? t('acctConn.connected') : key === 'broken' ? t('acctConn.broken') : t('acctConn.available')
              return (
                <button
                  key={key}
                  type="button"
                  data-filter={key}
                  aria-pressed={filter === key}
                  onClick={() => setFilter(key)}
                >
                  <span>{label}</span>
                  <span className="bos-num">{counts[key]}</span>
                </button>
              )
            })}
          </div>

          {filtered.length ? (
            <>
              <ul className="bos-conn-grid">
                {win.shown.map((s) => (
                  <li key={s.id} className="bos-conn-card" data-state={s.state}>
                    <div className="bos-conn-head">
                      <ServiceMark name={s.name} mark={s.mark} size={42} />
                      <div className="bos-conn-title">
                        <b><Trunc>{s.name}</Trunc></b>
                        <div className="bos-conn-meta">
                          <StatusBadge tone={s.state === 'working' ? 'ok' : s.state === 'broken' ? 'crit' : 'quiet'}>
                            {s.state === 'working' ? t('acctConn.working') : s.state === 'broken' ? t('acctConn.needsRepair') : t('acctConn.notConnected')}
                          </StatusBadge>
                          {s.state === 'broken' && s.brokenSince ? (
                            <span className="bos-conn-since" data-broken="">{t('acctConn.brokenSince', { date: formatAcctDate(s.brokenSince) })}</span>
                          ) : s.state === 'working' && s.since ? (
                            <span className="bos-conn-since">{t('acctConn.since', { date: formatAcctDate(s.since) })}</span>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    {s.state === 'broken' && s.brokenReason ? (
                      <p className="bos-conn-err">{s.brokenReason}</p>
                    ) : null}

                    <dl className="bos-conn-perms">
                      {s.reads.length ? (
                        <div>
                          <dt>{t('acctConn.canRead')}</dt>
                          <dd>{s.reads.join(', ')}</dd>
                        </div>
                      ) : null}
                      {s.changes.length ? (
                        <div>
                          <dt>{t('acctConn.canChange')}</dt>
                          <dd>{s.changes.join(', ')}</dd>
                        </div>
                      ) : null}
                    </dl>

                    {!readOnly ? (
                      <div className="bos-conn-actions">
                        {s.state === 'available' ? (
                          <Button size="sm" onClick={() => onConnect?.(s.id)}>
                            <Plug size={14} aria-hidden="true" />
                            {t('acctConn.connect')}
                          </Button>
                        ) : s.state === 'broken' ? (
                          <>
                            <Button size="sm" onClick={() => onRepair?.(s.id)}>
                              <Wrench size={14} aria-hidden="true" />
                              {t('acctConn.repair')}
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => setRemoving(s)}>
                              <Unplug size={14} aria-hidden="true" />
                              {t('acctConn.remove')}
                            </Button>
                          </>
                        ) : (
                          <Button size="sm" variant="outline" onClick={() => setRemoving(s)}>
                            <Unplug size={14} aria-hidden="true" />
                            {t('acctConn.remove')}
                          </Button>
                        )}
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
              {win.hasMore ? <MoreRow shown={win.shown.length} total={win.total} step={win.step} onMore={win.showMore} /> : null}
            </>
          ) : (
            <p className="bos-acct-empty">{t('acctConn.noMatch')}</p>
          )}

          <ConfirmDialog
            open={Boolean(removing)}
            onOpenChange={(open) => { if (!open) setRemoving(null) }}
            variant="danger"
            title={removing ? t('acctConn.confirmRemove', { name: removing.name }) : ''}
            description={t('acctConn.removeWhy')}
            confirmLabel={t('acctConn.remove')}
            onConfirm={() => {
              if (removing) onRemove?.(removing.id)
              setRemoving(null)
            }}
          />
        </div>
      )}
    </BosFrame>
  )
}
