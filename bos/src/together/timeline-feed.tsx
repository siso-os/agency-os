// uihub: siso:bos-timeline-feed
// Everything that happened to one record: people, agents and the system clearly told apart, field changes rendered as
// before -> after, filter pills, and inline comments using the shared Composer. Extends ui/src/timeline's static rail.
import { useMemo, useState, type ReactNode } from 'react'
import { ArrowRight } from 'lucide-react'
import { StatusBadge } from '@siso-blocks/ui'
import { BosFrame, MoreRow, useWindow } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { Composer, type ComposerMention } from './composer.tsx'
import { rankActivityFeed, type PriorityTag } from './safety-rules.ts'
import { ActorMark, formatClock, formatDayShort, joinCls, type TogetherActor } from './shared.tsx'
import './together.css'

export type TimelineEventKind = 'comment' | 'change' | 'agent' | 'system'

export interface TimelineDiffItem {
  field: string
  before: string | null
  after: string | null
}

export interface TimelineFeedEntry {
  id: string
  kind: TimelineEventKind
  actor: TogetherActor
  at: string
  summary: string
  body?: string
  projectFacts?: string
  changes?: TimelineDiffItem[]
  /** Optional priority tag that promotes VIPs, first big buyers, and limited offers. (#138) */
  priorityTag?: PriorityTag
}

export interface TimelineFeedProps extends BosCommon {
  entries: TimelineFeedEntry[]
  onComment?: (text: string) => void
  mentions?: ComposerMention[]
  title?: string
  /** A controlled, newest-first history with its own composer and a health mark per entry. */
  projectUpdate?: (entry: TimelineFeedEntry) => ReactNode
}

type FeedFilter = 'all' | 'comment' | 'change' | 'agent'

export function TimelineFeed({
  entries,
  onComment,
  projectUpdate,
  mentions = [],
  title,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: TimelineFeedProps) {
  const t = useBosT()
  const [filter, setFilter] = useState<FeedFilter>('all')
  const [localEntries, setLocalEntries] = useState<TimelineFeedEntry[]>([])

  const all = useMemo(() => projectUpdate ? entries : rankActivityFeed([...localEntries, ...entries]), [projectUpdate, localEntries, entries])
  const filtered = useMemo(() => {
    if (projectUpdate || filter === 'all') return all
    if (filter === 'agent') return all.filter((e) => e.kind === 'agent' || e.actor.kind === 'agent')
    return all.filter((e) => e.kind === filter)
  }, [all, filter, projectUpdate])

  const win = useWindow(filtered, 30)

  const submitComment = (text: string) => {
    if (!text.trim() || readOnly) return
    onComment?.(text.trim())
    setLocalEntries((prev) => [
      {
        id: `local-${Date.now()}`,
        kind: 'comment',
        actor: { id: 'me', name: t('tl.you'), kind: 'person' },
        at: new Date().toISOString(),
        summary: t('tl.commented'),
        body: text.trim(),
      },
      ...prev,
    ])
  }

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('tl.label')} height={360}>
      {() => (
        <section className={joinCls('bos bos-tfeed', className)} aria-label={title ?? t('tl.label')}>
          <header className="bos-tfeed-head">
            <h2>{title ?? t('tl.label')}</h2>
            {!projectUpdate ? <div className="bos-tfeed-filters" role="tablist" aria-label={t('tl.filter')}>
              {(['all', 'comment', 'change', 'agent'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  role="tab"
                  aria-selected={filter === f}
                  onClick={() => setFilter(f)}
                >
                  {t(`tl.filter.${f}`)}
                </button>
              ))}
            </div> : null}
          </header>

          {!projectUpdate && !readOnly ? (
            <div className="bos-tfeed-compose">
              <Composer
                compact
                mentions={mentions}
                placeholder={t('tl.commentPlaceholder')}
                onSubmit={({ text }) => submitComment(text)}
              />
            </div>
          ) : null}

          {!win.shown.length ? (
            <p className="bos-tfeed-empty bos-muted">{t('tl.empty')}</p>
          ) : (
            <ol className="bos-tfeed-rail">
              {win.shown.map((entry, idx) => {
                const actorKind = entry.actor.kind ?? (entry.kind === 'agent' ? 'agent' : entry.kind === 'system' ? 'system' : 'person')
                return (
                  <li key={entry.id} className="bos-tfeed-item" data-kind={entry.kind} data-actor={actorKind}>
                    <div className="bos-tfeed-marker-col">
                      <ActorMark actor={{ ...entry.actor, kind: actorKind }} size={28} />
                      {idx < win.shown.length - 1 ? <span className="bos-tfeed-line" aria-hidden="true" /> : null}
                    </div>
                    <div className="bos-tfeed-content">
                      <div className="bos-tfeed-meta">
                        <b>{entry.actor.name}</b>
                        {entry.priorityTag ? (
                          <StatusBadge tone={entry.priorityTag === 'repeat-vip' ? 'ok' : entry.priorityTag === 'first-big-buyer' ? 'warn' : 'info'}>
                            {t(`tl.priority.${entry.priorityTag}`)}
                          </StatusBadge>
                        ) : null}
                        {actorKind === 'agent' ? <StatusBadge tone="info">{t('tl.agent')}</StatusBadge> : null}
                        {actorKind === 'system' ? <StatusBadge tone="quiet">{t('tl.system')}</StatusBadge> : null}
                        <span className="bos-tfeed-summary">{projectUpdate ? projectUpdate(entry) : entry.summary}</span>
                        <time className="bos-num bos-muted">{formatDayShort(entry.at)} · {formatClock(entry.at)}</time>
                      </div>

                      {entry.body || entry.projectFacts ? (
                        <p className="bos-tfeed-body" dir="auto">{entry.body}{entry.projectFacts ? <small>{entry.projectFacts}</small> : null}</p>
                      ) : null}

                      {entry.changes?.length ? (
                        <dl className="bos-tfeed-diffs">
                          {entry.changes.map((chg, ci) => (
                            <div key={`${entry.id}-c-${ci}`} className="bos-tfeed-diff">
                              <dt>{chg.field}</dt>
                              <dd>
                                <span className="bos-tfeed-before">{chg.before ?? '—'}</span>
                                <ArrowRight size={12} aria-hidden="true" className="bos-tfeed-arrow" />
                                <span className="bos-tfeed-after">{chg.after ?? '—'}</span>
                              </dd>
                            </div>
                          ))}
                        </dl>
                      ) : null}
                    </div>
                  </li>
                )
              })}
            </ol>
          )}

          {win.hasMore ? (
            <MoreRow shown={win.shown.length} total={win.total} step={win.step} onMore={win.showMore} />
          ) : null}
        </section>
      )}
    </BosFrame>
  )
}
