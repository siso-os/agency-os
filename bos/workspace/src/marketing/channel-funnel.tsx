// origin: siso build. Presentational clickable marketing channel funnel strip, single-source drill-down drawer,
// and inline paste-to-record bar backed by useChannelFunnel.
import type { FormEvent } from 'react'
import { ExternalLink, Link2, RotateCcw, Trash2 } from 'lucide-react'
import { Button, Input, Select, StatusBadge, formatNumber } from '@siso-blocks/bos/ui'
import { Drawer, PickOne } from '@siso-blocks/bos/desk'
import type { Span } from './post.ts'
import { fill } from './said.ts'
import { POST_CHANNELS, safeHref, type PostChannel, type PostLinkEntry, type PostLinkGood } from './post-links.ts'
import { postChannelLabel } from './post-links-said.ts'
import { useChannelFunnel } from './use-channel-funnel.ts'

export function ChannelFunnel({
  period,
  goods,
  may,
}: {
  period: Span
  goods: readonly Pick<PostLinkGood, 'id' | 'name' | 'codes'>[]
  may?: boolean
}) {
  const s = useChannelFunnel(period, may)
  const { t, funnel, drawer, setDrawer } = s

  const activeChannelRow = drawer && (drawer.kind === 'channel_posts' || drawer.kind === 'missing_products')
    ? funnel.byChannel.find((c) => c.channel === drawer.channel)
    : undefined
  const activePersonRow = drawer?.kind === 'person_posts'
    ? funnel.byPerson.find((p) => p.id === drawer.personId)
    : undefined

  const drawerTitle = !drawer
    ? ''
    : drawer.kind === 'channel_posts'
      ? fill(t.drawerChannel, { channel: postChannelLabel(drawer.channel, t), n: formatNumber(activeChannelRow?.weekCount ?? 0) })
      : drawer.kind === 'person_posts'
        ? fill(t.drawerPerson, { name: activePersonRow?.name ?? drawer.personId, n: formatNumber(activePersonRow?.count ?? 0) })
        : fill(t.drawerMissing, { channel: postChannelLabel(drawer.channel, t), n: formatNumber(activeChannelRow?.missingCount ?? 0) })

  const drawerPosts: PostLinkEntry[] = drawer?.kind === 'channel_posts'
    ? (activeChannelRow?.weekPosts ?? [])
    : drawer?.kind === 'person_posts'
      ? (activePersonRow?.posts ?? [])
      : []

  const drawerMissing = drawer?.kind === 'missing_products' ? (activeChannelRow?.missingProducts ?? []) : []

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    void s.runRecord()
  }

  return (
    <section className="ws-mk-funnel" aria-label={t.funnelTitle}>
      <div className="ws-mk-break">
        <div className="ws-mk-row">
          <small>{t.byChannel}:</small>
          {funnel.byChannel.map((row) => {
            const label = postChannelLabel(row.channel, t)
            return row.weekCount > 0 ? (
              <button
                key={`ch-${row.channel}`}
                type="button"
                className="ws-mk-pill ws-mk-pill-btn"
                data-funnel-channel={row.channel}
                onClick={() => setDrawer({ kind: 'channel_posts', channel: row.channel })}
              >
                {label} · {formatNumber(row.weekCount)}
              </button>
            ) : (
              <span key={`ch-${row.channel}`} className="ws-mk-pill" data-zero="" data-funnel-channel={row.channel}>
                {label} · 0
              </span>
            )
          })}
        </div>

        {funnel.byPerson.length > 0 && (
          <div className="ws-mk-row">
            <small>{t.byPerson}:</small>
            {funnel.byPerson.map((person) =>
              person.count > 0 ? (
                <button
                  key={`who-${person.id}`}
                  type="button"
                  className="ws-mk-pill ws-mk-pill-btn"
                  data-funnel-person={person.id}
                  onClick={() => setDrawer({ kind: 'person_posts', personId: person.id })}
                >
                  {person.name} · {formatNumber(person.count)}
                </button>
              ) : (
                <span key={`who-${person.id}`} className="ws-mk-pill" data-zero="" data-funnel-person={person.id}>
                  {person.name} · 0
                </span>
              ),
            )}
          </div>
        )}

        {funnel.totalProducts > 0 && (
          <div className="ws-mk-row">
            <small>{t.missingTitle}:</small>
            {funnel.byChannel.map((row) => {
              const label = postChannelLabel(row.channel, t)
              return row.missingCount > 0 ? (
                <button
                  key={`miss-${row.channel}`}
                  type="button"
                  className="ws-mk-pill ws-mk-pill-btn"
                  data-funnel-missing={row.channel}
                  onClick={() => setDrawer({ kind: 'missing_products', channel: row.channel })}
                >
                  {label} · {formatNumber(row.missingCount)}
                </button>
              ) : (
                <span key={`miss-${row.channel}`} className="ws-mk-pill" data-zero="" data-funnel-missing={row.channel}>
                  {label} · 0
                </span>
              )
            })}
          </div>
        )}
      </div>

      {s.canWrite ? (
        <form className="ws-mk-paste" onSubmit={onSubmit} aria-label={t.pasteTitle}>
          {goods.length > 0 && (
            <PickOne
              className="ws-mk-paste-good"
              label={t.productLabel}
              empty={t.productLabel}
              value={s.productPick}
              onChange={s.setProductPick}
              options={goods.map((g) => ({ value: g.id, label: g.name, ...(g.codes[0] ? { hint: g.codes[0] } : {}) }))}
            />
          )}
          <Select
            aria-label={t.channelLabel}
            className="ws-mk-paste-ch"
            value={s.channelPick}
            onChange={(event) => s.setChannelPick(event.target.value as '' | PostChannel)}
          >
            <option value="">{t.channelAuto}</option>
            {POST_CHANNELS.map((ch) => (
              <option key={ch} value={ch}>{postChannelLabel(ch, t)}</option>
            ))}
          </Select>
          <Input
            aria-label={t.pastePlaceholder}
            className="ws-mk-paste-url"
            value={s.urlInput}
            placeholder={t.pastePlaceholder}
            onChange={(event) => s.setUrlInput(event.target.value)}
          />
          <Button type="submit" size="sm" variant="outline" disabled={s.busy || (!s.trimmedUrl && !s.channelPick)}>
            <Link2 aria-hidden="true" />{t.recordBtn}
          </Button>
          {s.detectedChannel && !s.urlInvalid && (
            <StatusBadge tone="info">{fill(t.detectedChannel, { channel: postChannelLabel(s.detectedChannel, t) })}</StatusBadge>
          )}
          {s.urlInvalid && <StatusBadge tone="crit">{t.invalidUrl}</StatusBadge>}
          {s.feedback && (
            <span className="ws-mk-paste-msg" role="status" data-tone={s.feedback.tone}>
              <span>{s.feedback.text}</span>
              {s.feedback.undoId && (
                <Button type="button" size="sm" variant="ghost" onClick={() => void s.runUndo(s.feedback!.undoId!)}>
                  <RotateCcw aria-hidden="true" />{t.undo}
                </Button>
              )}
            </span>
          )}
        </form>
      ) : (
        <p className="ws-mk-small">{t.noPermissionHint}</p>
      )}

      <Drawer open={Boolean(drawer)} onClose={() => setDrawer(null)} title={drawerTitle} closeLabel={t.close}>
        {drawer?.kind === 'missing_products' ? (
          drawerMissing.length ? (
            <ul className="ws-mk-rows ws-mk-drawer-list">
              {drawerMissing.map((item) => (
                <li key={item.id} className="ws-mk-drawer-row">
                  <span>
                    <b>{item.name}</b>
                    <small>{item.sku || t.noSku}</small>
                  </span>
                  {s.canWrite && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => { s.setProductPick(item.id); s.setChannelPick(drawer.channel); setDrawer(null) }}
                    >
                      {t.pickToPaste}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          ) : <p className="ws-mk-small">{t.emptyList}</p>
        ) : drawerPosts.length ? (
          <ul className="ws-mk-rows ws-mk-drawer-list">
            {drawerPosts.map((entry) => {
              const href = safeHref(entry.url)
              return (
                <li key={entry.id} className="ws-mk-drawer-row">
                  <span>
                    <b>{entry.productName ? `${entry.productSku ? `${entry.productSku} · ` : ''}${entry.productName}` : entry.title}</b>
                    <small>{[entry.day, entry.byName, postChannelLabel(entry.channel, t)].filter(Boolean).join(' · ')}</small>
                    {href ? (
                      <a href={href} target="_blank" rel="noopener noreferrer" className="ws-mk-drawer-link">
                        {t.openLink}<ExternalLink aria-hidden="true" />
                      </a>
                    ) : (
                      <span className="ws-mk-linkless">{t.noLink}</span>
                    )}
                  </span>
                  {s.canActOnEntry(entry) && (
                    <span className="ws-mk-drawer-acts">
                      {entry.source === 'stint' && entry.canUndo ? (
                        <Button size="sm" variant="ghost" disabled={s.busy} onClick={() => void s.runUndo(entry.id)}>
                          <RotateCcw aria-hidden="true" />{t.undo}
                        </Button>
                      ) : (
                        <Button size="sm" variant="ghost" disabled={s.busy} onClick={() => void s.runRevoke(entry.id)}>
                          <Trash2 aria-hidden="true" />{t.revoke}
                        </Button>
                      )}
                    </span>
                  )}
                </li>
              )
            })}
          </ul>
        ) : <p className="ws-mk-small">{t.emptyList}</p>}
      </Drawer>
    </section>
  )
}
