// origin: siso build. Staff review list for online customer return & exchange requests:
// approve (idempotent), refuse with reason, edit quantities/shipping, and inspect returned goods before stock/refund.
import { useState } from 'react'
import { Button, Input, SearchInput, SegmentedControl, Select, StateNotice } from '@siso-blocks/bos/ui'
import { useBox, useHouse } from '../base/box.ts'
import { sum } from '../base/money-say.ts'
import { newId } from '../base/model.ts'
import { Nothing } from '../base/nothing.tsx'
import { State } from './parts.tsx'
import { previewReturnMoney, type ReturnInspectCondition, type ReturnRequest } from './returns.ts'
import { returnNo, useT } from './say.ts'
import type { After } from './use.ts'

export function ReturnsList({ all: { returns } }: { all: After }) {
  const box = useBox(), t = useT(), { lang } = useHouse()
  const [q, setQ] = useState('')
  const [show, setShow] = useState<'open' | 'all'>('open')
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [refuseFor, setRefuseFor] = useState<string | null>(null)
  const [refuseWhy, setRefuseWhy] = useState('')
  const [editFor, setEditFor] = useState<string | null>(null)
  const [editCounts, setEditCounts] = useState<Record<string, string>>({})
  const [editPayer, setEditPayer] = useState<'shop' | 'customer'>('shop')
  const [editFee, setEditFee] = useState('0')
  const [inspectFor, setInspectFor] = useState<string | null>(null)
  const [inspectCond, setInspectCond] = useState<Record<string, ReturnInspectCondition>>({})
  const [keys, setKeys] = useState<Record<string, string>>({})

  const open = returns.filter((r) => r.state === 'asked' || r.state === 'approved')
  const pool = show === 'open' && !q.trim() ? open : returns
  const filtered = q.trim()
    ? pool.filter((r) => {
        const needle = q.trim().toLowerCase()
        const ordNum = box.one('order', r.order)?.number ?? ''
        return r.number.toLowerCase().includes(needle) || r.who.toLowerCase().includes(needle) || ordNum.toLowerCase().includes(needle) || r.words.toLowerCase().includes(needle)
      })
    : pool

  if (!returns.length) return <Nothing under scene="workshop-bench" title={t.noReturns} line={t.noReturnsLine} />

  const keyFor = (slot: string) => {
    if (keys[slot]) return keys[slot]
    const next = newId()
    setKeys((prev) => ({ ...prev, [slot]: next }))
    return next
  }

  const badge = (state: ReturnRequest['state']) =>
    state === 'asked' ? { label: t.retAsked, tone: 'warn' as const }
    : state === 'approved' ? { label: t.retApproved, tone: 'action' as const }
    : state === 'settled' ? { label: t.retSettled, tone: 'ok' as const }
    : { label: t.retRefused, tone: 'crit' as const }

  /** The server names its reasons by a word. */
  const said = (e: unknown) => { const why = e instanceof Error ? e.message : String(e); return why === 'self_approval' ? t.retSelf : why === 'second_person' ? t.retSecond : returnNo(lang, why) }
  const doApprove = async (req: ReturnRequest) => {
    if (!box.source.after?.approveReturn) return
    setBusy(req.id); setErr(null)
    try {
      await box.source.after.approveReturn(req.id, { key: keyFor(`app:${req.id}`) })
    } catch (e) { setErr(said(e)) } finally { setBusy(null) }
  }

  const doRefuse = async (req: ReturnRequest) => {
    if (!box.source.after?.refuseReturn || !refuseWhy.trim()) return
    setBusy(req.id); setErr(null)
    try {
      await box.source.after.refuseReturn(req.id, { why: refuseWhy.trim() })
      setRefuseFor(null); setRefuseWhy('')
    } catch (e) { setErr(said(e)) } finally { setBusy(null) }
  }

  const doEdit = async (req: ReturnRequest) => {
    if (!box.source.after?.editReturn) return
    setBusy(req.id); setErr(null)
    try {
      const lines = req.lines.map((l) => ({
        line: l.line,
        count: Math.max(1, Math.round(Number(editCounts[`${req.id}:${l.line}`] ?? l.count) || l.count)),
      }))
      await box.source.after.editReturn(req.id, {
        lines,
        shippingPayer: editPayer,
        shippingFee: editPayer === 'shop' ? 0 : Math.max(0, Math.round(Number(editFee) || 0)),
      })
      setEditFor(null)
    } catch (e) { setErr(said(e)) } finally { setBusy(null) }
  }

  const doInspect = async (req: ReturnRequest) => {
    if (!box.source.after?.inspectReturn) return
    setBusy(req.id); setErr(null)
    try {
      const items = req.lines.map((l) => ({
        line: l.line,
        count: l.count,
        condition: inspectCond[`${req.id}:${l.line}`] ?? 'good',
      }))
      await box.source.after.inspectReturn(req.id, { key: keyFor(`ins:${req.id}`), items })
      setInspectFor(null)
    } catch (e) { setErr(said(e)) } finally { setBusy(null) }
  }

  return (
    <div className="ws-dlv-part">
      <div className="dk-tools" role="group" aria-label={t.returnsTab}>
        <SearchInput value={q} onValueChange={setQ} label={t.find} placeholder={t.find} />
        <SegmentedControl label={t.state} value={show} onValueChange={(to) => setShow(to as 'open' | 'all')} options={[{ value: 'open', label: `${t.open} ${open.length}` }, { value: 'all', label: `${t.all} ${returns.length}` }]} />
      </div>
      {err ? <p className="text-crit">{err}</p> : null}
      {!filtered.length ? (
        <StateNotice kind="no-results" title={t.none} action={<Button variant="outline" onClick={() => { setQ(''); setShow('all') }}>{t.clear}</Button>} />
      ) : (
        <div className="ws-dlv-list">
          {filtered.map((req) => {
            const ord = box.one('order', req.order)
            const preview = ord && req.state !== 'settled'
              ? previewReturnMoney(box, ord, req.lines, { reason: req.reason, exchange: req.exchange, shippingPayer: req.shippingPayer, shippingFee: req.shippingFee })
              : null
            const cur = ord?.currency ?? req.exchange?.currency ?? 'VND'
            return (
              <article key={req.id} className="ws-aft-rule-row">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                  <div>
                    <strong>{req.number}</strong> · {req.kind === 'exchange' ? t.retKindExchange : t.retKindReturn} · {req.who}
                    {ord ? <span className="text-muted-foreground"> · #{ord.number}</span> : null}
                  </div>
                  <State said={badge(req.state)} />
                </div>
                <div className="text-muted-foreground" style={{ marginTop: 4 }}>
                  {req.lines.map((l) => `${l.words} ×${l.count}`).join(', ')} — {req.words}
                </div>
                {req.exchange ? (
                  <div style={{ marginTop: 4 }}>
                    <strong>{t.retExchangeFor}:</strong> {req.exchange.name} ×{req.exchange.count} ({sum(req.exchange.price * req.exchange.count, req.exchange.currency)})
                    {req.hold && !req.hold.ended ? <span className="text-muted-foreground"> · {t.retHoldUntil} {new Date(req.hold.until).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-GB')}</span> : null}
                  </div>
                ) : null}
                {preview ? (
                  <div style={{ marginTop: 4, display: 'flex', gap: 16, flexWrap: 'wrap' }}>
                    <span>{t.retRefund}: <strong>{sum(preview.netRefund, cur)}</strong></span>
                    {preview.stillOwes > 0 ? <span>{t.retOwes}: <strong>{sum(preview.stillOwes, cur)}</strong></span> : null}
                    <span>{t.retCarriage}: {preview.shippingPayer === 'shop' ? t.retShopPays : `${t.retCustomerPays} (${sum(preview.shippingFee, cur)})`}</span>
                  </div>
                ) : req.settled ? (
                  <div style={{ marginTop: 4 }} className="text-ok">
                    {t.retSettledOk} · {t.retRefund}: {sum(req.settled.refundCents, cur)}
                  </div>
                ) : null}
                {req.photos?.length ? (
                  <div style={{ marginTop: 6, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {req.photos.map((file, idx) => (
                      <a key={file} href={`/api/after/returns/photo?id=${encodeURIComponent(req.id)}&file=${encodeURIComponent(file)}`} target="_blank" rel="noreferrer">
                        {t.retPhotos} #{idx + 1}
                      </a>
                    ))}
                  </div>
                ) : null}
                {req.refuseWhy ? <p className="text-crit" style={{ marginTop: 4 }}>{req.refuseWhy}</p> : null}

                {(req.state === 'asked' || req.state === 'approved') ? (
                  <div style={{ marginTop: 8, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {req.state === 'asked' ? (
                      <Button size="sm" disabled={busy === req.id} onClick={() => doApprove(req)}>{t.retApprove}</Button>
                    ) : null}
                    {req.state === 'approved' ? (
                      <Button size="sm" disabled={busy === req.id} onClick={() => setInspectFor(inspectFor === req.id ? null : req.id)}>{t.retInspect}</Button>
                    ) : null}
                    <Button size="sm" variant="outline" disabled={busy === req.id} onClick={() => {
                      if (editFor === req.id) { setEditFor(null); return }
                      setEditFor(req.id)
                      setEditPayer(req.shippingPayer)
                      setEditFee(String(req.shippingFee))
                      const next: Record<string, string> = {}
                      for (const l of req.lines) next[`${req.id}:${l.line}`] = String(l.count)
                      setEditCounts(next)
                    }}>{t.retEdit}</Button>
                    <Button size="sm" variant="outline" disabled={busy === req.id} onClick={() => { setRefuseFor(refuseFor === req.id ? null : req.id); setRefuseWhy('') }}>{t.retRefuse}</Button>
                  </div>
                ) : null}

                {editFor === req.id ? (
                  <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--line, #ddd)' }}>
                    {req.lines.map((l) => (
                      <div key={l.line} style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6 }}>
                        <span>{l.words}</span>
                        <Input inputMode="numeric" value={editCounts[`${req.id}:${l.line}`] ?? String(l.count)} onChange={(e) => setEditCounts((prev) => ({ ...prev, [`${req.id}:${l.line}`]: e.target.value }))} />
                      </div>
                    ))}
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6, flexWrap: 'wrap' }}>
                      <Select value={editPayer} onChange={(e) => setEditPayer(e.target.value as 'shop' | 'customer')}>
                        <option value="shop">{t.retShopPays}</option>
                        <option value="customer">{t.retCustomerPays}</option>
                      </Select>
                      {editPayer === 'customer' ? <Input inputMode="numeric" value={editFee} onChange={(e) => setEditFee(e.target.value)} /> : null}
                      <Button size="sm" disabled={busy === req.id} onClick={() => doEdit(req)}>{t.save}</Button>
                    </div>
                  </div>
                ) : null}

                {refuseFor === req.id ? (
                  <div style={{ marginTop: 8, display: 'flex', gap: 8, alignItems: 'center' }}>
                    <Input value={refuseWhy} placeholder={t.retRefuseWhy} onChange={(e) => setRefuseWhy(e.target.value)} />
                    <Button size="sm" disabled={busy === req.id || !refuseWhy.trim()} onClick={() => doRefuse(req)}>{t.retRefuse}</Button>
                  </div>
                ) : null}

                {inspectFor === req.id ? (
                  <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--line, #ddd)' }}>
                    <p className="text-muted-foreground" style={{ marginBottom: 6 }}>{t.retInspectHint}</p>
                    {req.lines.map((l) => {
                      const k = `${req.id}:${l.line}`
                      const val = inspectCond[k] ?? 'good'
                      return (
                        <div key={l.line} style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6, flexWrap: 'wrap' }}>
                          <span>{l.words} ×{l.count}</span>
                          <Select value={val} onChange={(e) => setInspectCond((prev) => ({ ...prev, [k]: e.target.value as ReturnInspectCondition }))}>
                            <option value="good">{t.retCondGood}</option>
                            <option value="damaged">{t.retCondDamaged}</option>
                            <option value="not_ours">{t.retCondNotOurs}</option>
                          </Select>
                        </div>
                      )
                    })}
                    <Button size="sm" disabled={busy === req.id} onClick={() => doInspect(req)}>{t.retInspect}</Button>
                  </div>
                ) : null}
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
