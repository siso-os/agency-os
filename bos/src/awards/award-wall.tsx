// origin: siso build
// <AwardWall />: architectural display shelf where a person's or team's earned and in-progress awards stand.
import { useMemo, useState, type CSSProperties } from 'react'
import { Award } from './award.tsx'
import { AwardCard } from './award-card.tsx'
import type { AwardWallItem, AwardWallProps } from './types.ts'
import './awards.css'

type Filter = 'all' | 'earned' | 'locked'

export function AwardWall({
  items,
  title,
  subtitle,
  showFilters = false,
  columns = 4,
  medalSize = 84,
  emptyLabel = 'No awards yet.',
  onSelect,
  preview = true,
  className,
  style,
  ...rest
}: AwardWallProps) {
  const [filter, setFilter] = useState<Filter>('all')
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const earnedCount = useMemo(() => items.filter((item) => !item.locked).length, [items])
  const totalCount = items.length
  const pct = totalCount ? Math.round((earnedCount / totalCount) * 100) : 0

  const visible = useMemo(() => {
    if (filter === 'earned') return items.filter((i) => !i.locked)
    if (filter === 'locked') return items.filter((i) => i.locked)
    return items
  }, [filter, items])

  const selected = useMemo<AwardWallItem | null>(
    () => (preview && selectedId ? items.find((i) => i.id === selectedId) ?? null : null),
    [items, preview, selectedId],
  )

  const shelves = useMemo(() => {
    const size = Math.max(1, columns)
    const rows: AwardWallItem[][] = []
    for (let i = 0; i < visible.length; i += size) rows.push(visible.slice(i, i + size))
    return rows
  }, [columns, visible])

  const handleClick = (item: AwardWallItem) => {
    onSelect?.(item)
    if (preview) setSelectedId((cur) => (cur === item.id ? null : item.id))
  }

  return (
    <section
      className={['aw-wall', className].filter(Boolean).join(' ')}
      style={{ '--aw-cols': columns, ...style } as CSSProperties}
      {...rest}
    >
      {title || totalCount > 0 ? (
        <header className="aw-wall-head">
          <div className="aw-wall-titles">
            {title ? <h2 className="aw-wall-title">{title}</h2> : null}
            {subtitle ? <p className="aw-wall-sub">{subtitle}</p> : null}
          </div>
          {totalCount > 0 ? (
            <div className="aw-wall-summary" aria-label={`${earnedCount} of ${totalCount} earned`}>
              <svg width="36" height="36" viewBox="0 0 36 36" className="aw-wall-ring" aria-hidden="true">
                <circle cx="18" cy="18" r="14.5" className="aw-wall-ring-track" />
                <circle
                  cx="18"
                  cy="18"
                  r="14.5"
                  className="aw-wall-ring-fill"
                  pathLength={1}
                  strokeDasharray={`${earnedCount / totalCount} 1`}
                  transform="rotate(-90 18 18)"
                />
              </svg>
              <div className="aw-wall-stats">
                <strong>
                  {earnedCount}/{totalCount}
                </strong>
                <span>{pct}%</span>
              </div>
            </div>
          ) : null}
        </header>
      ) : null}

      {showFilters && totalCount > 0 ? (
        <div className="aw-wall-filters" role="group" aria-label="Filter awards">
          {(['all', 'earned', 'locked'] as const).map((key) => (
            <button
              key={key}
              type="button"
              className="aw-wall-chip"
              data-active={filter === key || undefined}
              onClick={() => setFilter(key)}
            >
              {key === 'all' ? 'All' : key === 'earned' ? 'Earned' : 'In progress'}
            </button>
          ))}
        </div>
      ) : null}

      {selected ? (
        <div className="aw-wall-spotlight">
          <AwardCard
            name={selected.name}
            title={selected.title}
            tier={selected.tier}
            description={selected.description}
            earnedAt={selected.earnedAt}
            awardedBy={selected.awardedBy}
            serial={selected.serial}
            locked={selected.locked}
            progress={selected.progress}
            progressLabel={selected.progressLabel}
            won={!selected.locked}
            wonKey={selected.id}
          />
          <button
            type="button"
            className="aw-wall-close"
            onClick={() => setSelectedId(null)}
            aria-label="Close preview"
          >
            Close
          </button>
        </div>
      ) : null}

      {visible.length === 0 ? (
        <p className="aw-wall-empty">{emptyLabel}</p>
      ) : (
        <div className="aw-shelves">
          {shelves.map((row, rowIndex) => (
            <div key={rowIndex} className="aw-shelf">
              <div className="aw-shelf-row">
                {row.map((item) => {
                  const interactive = Boolean(onSelect || preview)
                  const isActive = selectedId === item.id
                  const pctItem =
                    item.progress === undefined ? undefined : Math.round(Math.min(1, Math.max(0, item.progress)) * 100)
                  const inner = (
                    <>
                      <span className="aw-plinth-medal">
                        <Award
                          name={item.name}
                          tier={item.tier}
                          locked={item.locked}
                          progress={item.progress}
                          size={medalSize}
                          sheen={!item.locked}
                        />
                        <i className="aw-plinth-shadow" aria-hidden="true" />
                      </span>
                      <span className="aw-plaque">
                        <b className="aw-plaque-title">{item.title}</b>
                        <small className="aw-plaque-meta">
                          {item.locked
                            ? (item.progressLabel ?? (pctItem !== undefined ? `${pctItem}%` : 'Locked'))
                            : (item.earnedAt ?? item.tier)}
                        </small>
                      </span>
                    </>
                  )
                  return interactive ? (
                    <button
                      key={item.id}
                      type="button"
                      className="aw-slot"
                      data-active={isActive || undefined}
                      data-locked={item.locked || undefined}
                      onClick={() => handleClick(item)}
                    >
                      {inner}
                    </button>
                  ) : (
                    <div key={item.id} className="aw-slot" data-locked={item.locked || undefined}>
                      {inner}
                    </div>
                  )
                })}
              </div>
              <div className="aw-ledge" aria-hidden="true" />
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
