// origin: a partner's zero-AI cited channel copy tab, drawn for shops and agencies.
// Generates web article, short description, marketplace and social drafts from recorded public facts, showing the source of each fact.
import { useMemo, useState } from 'react'
import { Check, ExternalLink, RefreshCw, Send, ShieldAlert } from 'lucide-react'
import { Button, StatusBadge, Textarea, useToast } from '@siso-blocks/bos/ui'
import { ConfirmDialog, PickOne } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse, useMe } from '../../base/box.ts'
import { isOwner } from '../../base/line.ts'
import type { ChannelKind, Copy } from '../../base/model.ts'
import { Nothing } from '../../base/nothing.tsx'
import type { Good } from '../../till/goods.ts'
import {
  CHANNELS, approveChannelDraft, channelPasses, checkChannelDraft, createChannelDraft,
  proposeChannelDraft, publicRecordOf, rejectChannelDraft,
} from './channels.ts'
import { useCopyWords } from './said.ts'

const TONE: Record<Copy['state'], 'quiet' | 'warn' | 'ok' | 'crit'> = { todo: 'quiet', asks: 'warn', yes: 'ok', no: 'crit' }

export function Channels({ goods, may }: { goods: Good[]; may: boolean }) {
  const box = useBox(), me = useMe(), house = useHouse(), t = useCopyWords(), { toast } = useToast()
  const copies = useAll('copy'), files = useAll('file'), rows = useAll('row')
  const second = Boolean(house.posts?.second)
  const [goodId, setGoodId] = useState(goods[0]?.id ?? '')
  const [editing, setEditing] = useState<Partial<Record<ChannelKind, string>>>({})
  const [rejecting, setRejecting] = useState<Copy>()

  const activeId = goods.some((g) => g.id === goodId) ? goodId : (goods[0]?.id ?? '')
  const rec = useMemo(() => (activeId ? publicRecordOf(box, activeId) : undefined), [box, activeId, files, rows])
  const latest = useMemo(() => {
    const map = new Map<ChannelKind, Copy>()
    for (const c of copies.filter((one) => one.good === activeId && one.channel).sort((a, b) => b.at - a.at)) {
      if (!map.has(c.channel!)) map.set(c.channel!, c)
    }
    return map
  }, [copies, activeId])

  if (!goods.length) return <Nothing scene="reading-room" under title={t.noneFound} />

  const generateAll = () => {
    if (!activeId) return
    for (const ch of CHANNELS) createChannelDraft(box, activeId, ch)
    toast({ type: 'success', title: t.chGenerated })
  }

  return (
    <div className="ws-ch">
      <div className="ws-ch-bar">
        <PickOne
          className="ws-ch-pick"
          label={t.c_product}
          showLabel
          value={activeId}
          onChange={(value) => { setGoodId(value); setEditing({}) }}
          options={goods.map((g) => ({ value: g.id, label: g.name, hint: g.codes[0] }))}
        />
        {may && rec ? <Button onClick={generateAll}><RefreshCw aria-hidden="true" />{t.chBuildAll}</Button> : null}
      </div>

      {rec ? (
        <section className="ws-ch-sources" aria-label={t.chSources}>
          <b>{t.chSources} ({rec.sources.length})</b>
          {rec.sources.length ? (
            <div className="ws-ch-chips">
              {rec.sources.map((s) => (
                <a key={s.url} href={s.url} target="_blank" rel="noreferrer">
                  <span>{s.fact ? `${s.fact}: ` : ''}{s.label}</span>
                  <ExternalLink aria-hidden="true" />
                </a>
              ))}
            </div>
          ) : <p className="ws-mk-small" data-wrong="">{t.chNoSources}</p>}
        </section>
      ) : null}

      <div className="ws-ch-grid">
        {CHANNELS.map((ch) => {
          const draft = latest.get(ch)
          const text = editing[ch] ?? draft?.words ?? ''
          const issues = rec && text ? checkChannelDraft(ch, text, rec, box) : []
          const ok = !!text && channelPasses(issues)
          const blockedSelf = !!draft && !!me && (me.id === draft.by || me.id === draft.proposer) && (second || !isOwner(me))
          const stale = !!draft && !!rec && !!draft.fingerprint && draft.fingerprint !== rec.fingerprint
          return (
            <article key={ch} className="ws-ch-card">
              <header>
                <h3>{t[`ch_${ch}`]}</h3>
                {draft ? <StatusBadge tone={TONE[draft.state]}>{t[`chs_${draft.state}`]}</StatusBadge> : null}
              </header>
              {editing[ch] !== undefined ? (
                <Textarea rows={6} value={editing[ch]!} onChange={(e) => setEditing((prev) => ({ ...prev, [ch]: e.target.value }))} />
              ) : draft ? (
                <p className="ws-ch-body">{draft.words}</p>
              ) : (
                <p className="ws-mk-small">{t.chEmpty}</p>
              )}

              {issues.length ? (
                <ul className="ws-mk-finds">
                  {issues.map((iss, i) => (
                    <li key={`${iss.gate}-${iss.said}-${i}`} data-stops={iss.stops || undefined}>
                      <ShieldAlert aria-hidden="true" />
                      <span>{iss.gate}: {iss.said}{iss.why ? ` (${iss.why})` : ''}</span>
                    </li>
                  ))}
                </ul>
              ) : draft ? <p className="ws-mk-finds"><span data-good=""><Check aria-hidden="true" />{t.clean}</span></p> : null}

              {stale ? <p className="ws-mk-small" data-wrong="">{t.chStale}</p> : null}
              {draft?.said?.no ? <p className="ws-mk-small" data-wrong="">{draft.said.no}</p> : null}

              <footer className="ws-mk-says1">
                {may && rec && editing[ch] === undefined ? (
                  <Button size="sm" variant="outline" onClick={() => createChannelDraft(box, activeId, ch)}>{t.chBuildOne}</Button>
                ) : null}
                {may && draft && editing[ch] === undefined ? (
                  <Button size="sm" variant="ghost" onClick={() => setEditing((prev) => ({ ...prev, [ch]: draft.words }))}>{t.change}</Button>
                ) : null}
                {may && editing[ch] !== undefined ? (
                  <>
                    <Button size="sm" onClick={() => { createChannelDraft(box, activeId, ch, { text: editing[ch] }); setEditing(({ [ch]: _, ...rest }) => rest) }}>{t.keep}</Button>
                    <Button size="sm" variant="outline" onClick={() => setEditing(({ [ch]: _, ...rest }) => rest)}>{t.cancel}</Button>
                  </>
                ) : null}
                {may && draft && draft.state === 'todo' && editing[ch] === undefined ? (
                  <Button size="sm" disabled={!ok} onClick={() => {
                    const res = proposeChannelDraft(box, draft.id)
                    if (res.ok) toast({ type: 'success', title: t.chProposed })
                  }}><Send aria-hidden="true" />{t.chSend}</Button>
                ) : null}
                {may && draft && draft.state === 'asks' && editing[ch] === undefined ? (
                  blockedSelf
                    ? <span className="ws-mk-small">{t.chSelf}</span>
                    : <>
                      <Button size="sm" disabled={!ok || stale} onClick={() => {
                        const res = approveChannelDraft(box, draft.id)
                        if (res.ok) toast({ type: 'success', title: t.chApproved })
                      }}>{t.chApprove}</Button>
                      <Button size="sm" variant="outline" onClick={() => setRejecting(draft)}>{t.no}</Button>
                    </>
                ) : null}
              </footer>
            </article>
          )
        })}
      </div>

      {rejecting ? (
        <ConfirmDialog
          open
          onOpenChange={(open) => { if (!open) setRejecting(undefined) }}
          variant="danger"
          reason="required"
          title={t.noTitle}
          confirmLabel={t.no}
          onConfirm={(why) => { rejectChannelDraft(box, rejecting.id, why ?? ''); setRejecting(undefined) }}
        />
      ) : null}
    </div>
  )
}
