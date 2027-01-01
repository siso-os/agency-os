// origin: siso build. Presentational per-channel article coverage ("đã có / còn thiếu / cần sửa"),
// missing/needs-fix product lists, and bulk-paste link reporter calling the shared server route.
import { useState } from 'react'
import { Button, StatusBadge, Textarea } from '@siso-blocks/bos/ui'
import type { ChannelKind } from '../../base/model.ts'
import type { ChannelCoverage, ReportArticleLinksSummary } from './article-links.ts'
import type { CopyWords } from './said.ts'

export function ArticleLinksPanel({
  coverage,
  activeChannel,
  onSelectChannel,
  onPickGood,
  may,
  t,
  onSubmitBulk,
}: {
  coverage: readonly ChannelCoverage[]
  activeChannel: ChannelKind
  onSelectChannel: (channel: ChannelKind) => void
  onPickGood: (goodId: string) => void
  may: boolean
  t: CopyWords
  onSubmitBulk: (text: string, channel: ChannelKind) => Promise<ReportArticleLinksSummary | null>
}) {
  const [paste, setPaste] = useState('')
  const [busy, setBusy] = useState(false)
  const [summary, setSummary] = useState<ReportArticleLinksSummary | null>(null)
  const [listMode, setListMode] = useState<'missing' | 'fix'>('missing')
  const current = coverage.find((one) => one.channel === activeChannel) ?? coverage[0]
  const shown = current ? (listMode === 'missing' ? current.missingGoods : current.needsFixGoods) : []

  const send = async () => {
    if (!paste.trim() || busy) return
    setBusy(true)
    try {
      const result = await onSubmitBulk(paste, activeChannel)
      if (result) {
        setSummary(result)
        if (result.created + result.updated > 0) setPaste('')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="ws-ch-overview" aria-label={t.alOverview}>
      <div className="ws-ch-counts">
        {coverage.map((item) => (
          <button
            key={item.channel}
            type="button"
            className="ws-ch-stat"
            aria-pressed={item.channel === activeChannel}
            onClick={() => onSelectChannel(item.channel)}
          >
            <strong>{t[`ch_${item.channel}`]}</strong>
            <span className="ws-ch-stat-nums">
              <StatusBadge tone="ok">{item.has} {t.alHas}</StatusBadge>
              <StatusBadge tone="quiet">{item.missing} {t.alMissing}</StatusBadge>
              <StatusBadge tone={item.needsFix ? 'crit' : 'quiet'}>{item.needsFix} {t.alNeedsFix}</StatusBadge>
            </span>
          </button>
        ))}
      </div>

      {current ? (
        <div className="ws-ch-missing">
          <header>
            <div className="ws-mk-says1">
              <Button size="sm" variant={listMode === 'missing' ? 'default' : 'outline'} onClick={() => setListMode('missing')}>
                {t.alMissingList} ({current.missingGoods.length})
              </Button>
              <Button size="sm" variant={listMode === 'fix' ? 'default' : 'outline'} onClick={() => setListMode('fix')}>
                {t.alFixList} ({current.needsFixGoods.length})
              </Button>
            </div>
          </header>
          {shown.length ? (
            <ul className="ws-ch-miss-list">
              {shown.slice(0, 40).map((row) => (
                <li key={`${row.channel}-${row.id}`}>
                  <button type="button" onClick={() => onPickGood(row.id)}>
                    <b>{row.name}</b>
                    <small>{[row.sku, t[`alr_${row.reason}`]].filter(Boolean).join(' · ')}</small>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="ws-mk-small">{t.alNone}</p>
          )}
        </div>
      ) : null}

      {may ? (
        <div className="ws-ch-bulk">
          <label htmlFor="ws-ch-bulk-input">
            <b>{t.alBulkTitle}</b>
            <small>{t.alBulkHint}</small>
          </label>
          <Textarea
            id="ws-ch-bulk-input"
            rows={4}
            value={paste}
            placeholder={'MAU-001\thttps://shop.example/bai-viet-1\nMAU-002 | social | https://social.example/post-2'}
            onChange={(e) => setPaste(e.target.value)}
          />
          <div className="ws-ch-bulk-foot">
            <Button size="sm" disabled={busy || !paste.trim()} onClick={() => void send()}>{t.alBulkSubmit}</Button>
            {summary ? (
              <span className="ws-mk-small" role="status">
                {t.alBulkResult
                  .replace('{created}', String(summary.created))
                  .replace('{updated}', String(summary.updated))
                  .replace('{duplicate}', String(summary.duplicate))
                  .replace('{unmatched}', String(summary.unmatched))
                  .replace('{invalid}', String(summary.invalid))}
              </span>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  )
}
