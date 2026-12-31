// origin: a partner's consent vault, drawn for any shop or agency.
// Lists who agreed to appear in a picture, video or review, for which uses and until when; shows expiring notices without personal info;
// and withdraws a release in one step, holding everything that uses it and listing live URLs to take down.
import { useMemo, useState } from 'react'
import { AlertTriangle, FileCheck2, ShieldAlert, ShieldCheck, Upload } from 'lucide-react'
import { Button, DateBox, Field, Input, Select, StatusBadge, useToast } from '@siso-blocks/bos/ui'
import { ConfirmDialog, Drawer } from '@siso-blocks/bos/desk'
import { useAll, useBox, useMe } from '../base/box.ts'
import { newId } from '../base/model.ts'
import type { Consent, ConsentMethod, ConsentUse } from './kinds.ts'
import { NotHere, Nothing } from '../base/nothing.tsx'
import { Bar } from '../base/page-bar.tsx'
import { go, words } from '../base/words.ts'
import {
  CONSENT_METHODS, CONSENT_USES, consentState, expiringConsents, mayManageConsent,
  putConsentFile, recordConsent, todayDay, usagesOf, withdrawConsent, type ConsentState,
} from './consent.ts'
import './files.css'

const useT = words(
  {
    title: 'Consents', back: 'Files', add: 'Record consent', more: 'More', close: 'Close', cancel: 'Cancel', save: 'Save consent',
    denied: 'Only owners or marketing can view or manage consent releases.',
    none: 'No consent releases recorded yet', noneLine: 'Record who agreed to appear in a picture, video or review, for which uses and until when.',
    who: 'Who agreed (neutral label, no phone)', whoPh: 'e.g. Release #14 — Summer shoot',
    method: 'How they agreed', m_signed_doc: 'Signed document', m_message: 'Message', m_form: 'Form',
    uses: 'Allowed uses', u_shop: 'Shop', u_social: 'Social', u_ads: 'Ads', u_web: 'Website', u_print: 'Print', u_review: 'Review',
    until: 'Valid until (inclusive, optional)', items: 'Covered items', file: 'Signed release file (restricted vault)',
    s_active: 'Active', s_soon: 'Expiring soon', s_expired: 'Expired', s_withdrawn: 'Withdrawn',
    forever: 'No end date', expires: 'Until', noticeHead: 'Expiring or still live past expiry',
    daysLeft: 'days left', pastDue: 'past expiry · still live', assets: 'items', live: 'live',
    whereUsed: 'Where this is used', products: 'Products', clips: 'Studio clips', posts: 'Posts', reviews: 'Customer reviews', liveUrls: 'Live URLs to take down',
    noneUsed: 'Nothing currently references these items.', withdraw: 'Withdraw consent',
    withdrawTitle: 'Withdraw this consent?', withdrawBody: 'Every linked item will be held immediately (clips moved to review, pending posts to draft, reviews hidden) and cannot go back out until fresh consent is recorded. This cannot be undone silently.',
    withdrawnDone: 'Consent withdrawn — linked items held', recordedDone: 'Consent recorded', gone: 'This consent record is not here',
    e_who: 'Enter a neutral label for who agreed.', e_uses: 'Pick at least one allowed use.', e_items: 'Pick at least one picture, clip or review.', e_past_expiry: 'Expiry date is already in the past.', e_other: 'Could not save consent.',
    withdrawnAt: 'Withdrawn', restrictedHint: 'Stored with a neutral filename in the restricted vault; hidden from normal file lists.',
  },
  {
    title: 'Đồng ý hình ảnh & đánh giá', back: 'Tệp', add: 'Ghi đồng ý', more: 'Thêm', close: 'Đóng', cancel: 'Huỷ', save: 'Lưu đồng ý',
    denied: 'Chỉ chủ cửa hàng hoặc bộ phận marketing mới được xem và quản lý đồng ý.',
    none: 'Chưa có bản ghi đồng ý nào', noneLine: 'Ghi nhận người đồng ý xuất hiện trong ảnh, video hoặc đánh giá, dùng cho mục đích nào và đến ngày nào.',
    who: 'Người đồng ý (nhãn trung tính, không ghi SĐT)', whoPh: 'VD: Phiếu #14 — Bộ ảnh mùa hè',
    method: 'Cách đồng ý', m_signed_doc: 'Văn bản ký', m_message: 'Tin nhắn', m_form: 'Biểu mẫu',
    uses: 'Phạm vi sử dụng', u_shop: 'Cửa hàng', u_social: 'Mạng xã hội', u_ads: 'Quảng cáo', u_web: 'Trang web', u_print: 'In ấn', u_review: 'Đánh giá',
    until: 'Có hiệu lực đến hết ngày (tuỳ chọn)', items: 'Tài sản áp dụng', file: 'Tệp giấy đồng ý (kho hạn chế)',
    s_active: 'Còn hiệu lực', s_soon: 'Sắp hết hạn', s_expired: 'Đã hết hạn', s_withdrawn: 'Đã rút',
    forever: 'Không giới hạn ngày', expires: 'Đến hết', noticeHead: 'Sắp hết hạn hoặc quá hạn nhưng vẫn đang đăng',
    daysLeft: 'ngày nữa', pastDue: 'đã quá hạn · vẫn đang đăng', assets: 'tài sản', live: 'đang đăng',
    whereUsed: 'Nơi đang sử dụng', products: 'Sản phẩm', clips: 'Clip Studio', posts: 'Bài đăng', reviews: 'Đánh giá khách', liveUrls: 'Đường dẫn cần gỡ',
    noneUsed: 'Chưa có nơi nào dùng các tài sản này.', withdraw: 'Rút đồng ý',
    withdrawTitle: 'Rút đồng ý này?', withdrawBody: 'Mọi nội dung liên quan sẽ bị giữ lại ngay (clip quay về chờ duyệt, bài chờ về nháp, đánh giá bị ẩn) và không thể đăng lại khi chưa có đồng ý mới.',
    withdrawnDone: 'Đã rút đồng ý và giữ lại các nội dung liên quan', recordedDone: 'Đã lưu đồng ý', gone: 'Không tìm thấy bản ghi đồng ý này',
    e_who: 'Hãy nhập nhãn trung tính cho người đồng ý.', e_uses: 'Chọn ít nhất một phạm vi sử dụng.', e_items: 'Chọn ít nhất một ảnh, clip hoặc đánh giá.', e_past_expiry: 'Ngày hết hạn đã qua.', e_other: 'Không lưu được đồng ý.',
    withdrawnAt: 'Đã rút', restrictedHint: 'Lưu với tên tệp trung tính trong kho hạn chế; ẩn khỏi mọi danh sách tệp thông thường.',
  },
)

const TONE: Record<ConsentState, 'ok' | 'warn' | 'crit' | 'quiet'> = { active: 'ok', soon: 'warn', expired: 'crit', withdrawn: 'quiet' }

export default function ConsentView({ id }: { id?: string }) {
  const box = useBox(), me = useMe(), t = useT(), { toast } = useToast()
  const consents = useAll('consent'), files = useAll('file'), clips = useAll('clip'), orders = useAll('order')
  const [adding, setAdding] = useState(false), [confirmWithdraw, setConfirmWithdraw] = useState<Consent>()
  const todayIso = todayDay(), allowed = mayManageConsent(box, me)
  const notices = useMemo(() => expiringConsents(box, me, todayIso), [box, me, consents, files, clips, orders, todayIso])
  const sorted = useMemo(() => [...consents].sort((a, b) => b.at - a.at), [consents])
  const opened = id ? consents.find((one) => one.id === id) : undefined

  if (!allowed) return <div className="ws-sheet ws-files"><Bar title={t.title} say={t.more} back={{ at: ['files'], label: t.back }} /><Nothing scene="all-done" under title={t.denied} /></div>
  if (id && !opened) return <NotHere title={t.gone} back={['files', 'consent']} backLabel={t.title} />

  const usages = opened ? usagesOf(box, opened) : undefined

  return (
    <div className="ws-sheet ws-files ws-consent">
      <Bar title={t.title} say={t.more} back={{ at: ['files'], label: t.back }} act={{ label: t.add, icon: <FileCheck2 aria-hidden="true" />, run: () => setAdding(true) }} />
      {notices.items.length ? (
        <section className="ws-consent-alert" aria-label={t.noticeHead}>
          <header><AlertTriangle aria-hidden="true" /><b>{t.noticeHead}</b></header>
          <ul>
            {notices.items.map((n) => (
              <li key={n.consentId}>
                <button type="button" onClick={() => go('files', 'consent', n.consentId)}>
                  <span>{n.daysLeft < 0 ? `${Math.abs(n.daysLeft)} ${t.pastDue}` : `${n.daysLeft} ${t.daysLeft}`}</span>
                  <small>{n.assetCount} {t.assets}{n.liveCount ? ` · ${n.liveCount} ${t.live}` : ''}</small>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {!sorted.length ? (
        <Nothing scene="reading-room" under title={t.none} line={t.noneLine}>
          <Button variant="outline" onClick={() => setAdding(true)}>{t.add}</Button>
        </Nothing>
      ) : (
        <ul className="ws-consent-list">
          {sorted.map((one) => {
            const st = consentState(one, todayIso, notices.noticeDays)
            return (
              <li key={one.id}>
                <button type="button" className="ws-consent-row" aria-current={one.id === id || undefined} onClick={() => go('files', 'consent', one.id)}>
                  <span className="ws-consent-main">
                    <b>{one.who}</b>
                    <small>{t[`m_${one.method}`]} · {one.uses.map((u) => t[`u_${u}`]).join(', ')} · {one.until ? `${t.expires} ${one.until}` : t.forever}</small>
                  </span>
                  <span className="ws-consent-end">
                    <small>{one.items.length} {t.assets}</small>
                    <StatusBadge tone={TONE[st]}>{t[`s_${st}`]}</StatusBadge>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}

      <Drawer open={!!opened} onClose={() => go('files', 'consent')} title={opened?.who ?? t.title} closeLabel={t.close}>
        {opened && usages ? (
          <div className="ws-consent-detail">
            <p className="ws-consent-meta">
              <StatusBadge tone={TONE[consentState(opened, todayIso, notices.noticeDays)]}>{t[`s_${consentState(opened, todayIso, notices.noticeDays)}`]}</StatusBadge>
              <span>{t[`m_${opened.method}`]}</span>
              <span>{opened.until ? `${t.expires} ${opened.until}` : t.forever}</span>
            </p>
            <p className="ws-consent-uses">{opened.uses.map((u) => <StatusBadge key={u} tone="info">{t[`u_${u}`]}</StatusBadge>)}</p>
            {opened.withdrawn ? <p className="ws-consent-withdrawn"><ShieldAlert aria-hidden="true" /><span>{t.withdrawnAt}{opened.withdrawn.why ? `: ${opened.withdrawn.why}` : ''}</span></p> : null}
            <section className="ws-consent-used">
              <h3>{t.whereUsed}</h3>
              {!usages.products.length && !usages.clips.length && !usages.posts.length && !usages.reviews.length && !usages.liveUrls.length
                ? <p className="ws-consent-empty">{t.noneUsed}</p>
                : (
                  <dl>
                    {usages.products.length ? <><dt>{t.products} ({usages.products.length})</dt><dd>{usages.products.map((p) => p.name).join(', ')}</dd></> : null}
                    {usages.clips.length ? <><dt>{t.clips} ({usages.clips.length})</dt><dd>{usages.clips.map((c) => `${c.title} (${c.state})`).join(', ')}</dd></> : null}
                    {usages.posts.length ? <><dt>{t.posts} ({usages.posts.length})</dt><dd>{usages.posts.map((p) => `${p.words.slice(0, 40)} (${p.state})`).join(', ')}</dd></> : null}
                    {usages.reviews.length ? <><dt>{t.reviews} ({usages.reviews.length})</dt><dd>{usages.reviews.map((r) => r.id).join(', ')}</dd></> : null}
                    {usages.liveUrls.length ? <><dt>{t.liveUrls} ({usages.liveUrls.length})</dt><dd><ul>{usages.liveUrls.map((u) => <li key={`${u.kind}-${u.id}-${u.url}`}>{u.channel ? `${u.channel}: ` : ''}{u.url}</li>)}</ul></dd></> : null}
                  </dl>
                )}
            </section>
            {!opened.withdrawn ? (
              <Button variant="destructive" onClick={() => setConfirmWithdraw(opened)}><ShieldAlert aria-hidden="true" />{t.withdraw}</Button>
            ) : null}
          </div>
        ) : null}
      </Drawer>

      <Drawer open={adding} onClose={() => setAdding(false)} title={t.add} closeLabel={t.close}>
        {adding ? <RecordForm onDone={(cid) => { setAdding(false); go('files', 'consent', cid) }} onCancel={() => setAdding(false)} /> : null}
      </Drawer>

      {confirmWithdraw ? (
        <ConfirmDialog
          open
          onOpenChange={(open) => { if (!open) setConfirmWithdraw(undefined) }}
          variant="danger"
          reason="optional"
          title={t.withdrawTitle}
          description={t.withdrawBody}
          confirmLabel={t.withdraw}
          onConfirm={(why) => {
            const res = withdrawConsent(box, confirmWithdraw.id, why ?? '')
            setConfirmWithdraw(undefined)
            if (res.ok) toast({ type: 'success', title: t.withdrawnDone })
          }}
        />
      ) : null}
    </div>
  )
}

function RecordForm({ onDone, onCancel }: { onDone: (id: string) => void; onCancel: () => void }) {
  const box = useBox(), t = useT(), { toast } = useToast()
  const files = useAll('file').filter((f) => !f.bin && !f.of)
  const clips = useAll('clip').filter((c) => !c.bin)
  const reviews = useAll('order').filter((o) => !!o.asked?.got)

  const [who, setWho] = useState('')
  const [method, setMethod] = useState<ConsentMethod>('signed_doc')
  const [uses, setUses] = useState<ConsentUse[]>(['shop', 'social'])
  const [until, setUntil] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  const [releaseFileId, setReleaseFileId] = useState<string>()
  const [error, setError] = useState('')

  const toggleUse = (u: ConsentUse) => setUses((prev) => (prev.includes(u) ? prev.filter((x) => x !== u) : [...prev, u]))
  const toggleItem = (ref: string) => setPicked((prev) => (prev.includes(ref) ? prev.filter((x) => x !== ref) : [...prev, ref]))

  const uploadRelease = async (file: File | undefined) => {
    if (!file) return
    const id = newId()
    if (box.source.keepFile) {
      try { await box.source.keepFile(id, file) } catch { /* keep metadata even in memory mode */ }
    }
    const kept = putConsentFile(box, { id, originalName: file.name, type: file.type || 'application/octet-stream', size: file.size })
    if (kept) setReleaseFileId(kept.id)
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const res = recordConsent(box, { who, method, uses, until: until || undefined, items: picked, fileId: releaseFileId })
    if (!res.ok) {
      setError(res.stop === 'who' ? t.e_who : res.stop === 'uses' ? t.e_uses : res.stop === 'items' ? t.e_items : res.stop === 'past_expiry' ? t.e_past_expiry : t.e_other)
      return
    }
    toast({ type: 'success', title: t.recordedDone })
    onDone(res.consent.id)
  }

  const choices = [
    ...files.slice(0, 30).map((f) => ({ ref: `file:${f.id}`, label: f.name })),
    ...clips.slice(0, 20).map((c) => ({ ref: `clip:${c.id}`, label: c.title })),
    ...reviews.slice(0, 20).map((r) => ({ ref: `order:${r.id}`, label: `Review #${r.id}` })),
  ]

  return (
    <form className="ws-consent-form" onSubmit={submit}>
      <Field label={t.who}>{(p) => <Input {...p} value={who} placeholder={t.whoPh} onChange={(e) => setWho(e.target.value)} maxLength={120} />}</Field>
      <Field label={t.method}>{(p) => (
        <Select {...p} className="ws-box" value={method} onChange={(e) => setMethod(e.target.value as ConsentMethod)}>
          {CONSENT_METHODS.map((m) => <option key={m} value={m}>{t[`m_${m}`]}</option>)}
        </Select>
      )}</Field>
      <fieldset className="ws-consent-checks">
        <legend>{t.uses}</legend>
        <div>{CONSENT_USES.map((u) => <label key={u}><input type="checkbox" checked={uses.includes(u)} onChange={() => toggleUse(u)} /><span>{t[`u_${u}`]}</span></label>)}</div>
      </fieldset>
      <Field label={t.until}>{(p) => <DateBox {...p} value={until} onChange={(e) => setUntil(e.target.value)} />}</Field>
      <Field label={t.file} help={t.restrictedHint}>{(p) => (
        <label className="ws-consent-upload">
          <Upload aria-hidden="true" />
          <span>{releaseFileId ? <><ShieldCheck aria-hidden="true" /> {releaseFileId}</> : t.file}</span>
          <input {...p} type="file" hidden onChange={(e) => void uploadRelease(e.target.files?.[0])} />
        </label>
      )}</Field>
      <fieldset className="ws-consent-checks">
        <legend>{t.items}</legend>
        <div className="ws-consent-items">{choices.map((c) => <label key={c.ref}><input type="checkbox" checked={picked.includes(c.ref)} onChange={() => toggleItem(c.ref)} /><span>{c.label}</span></label>)}</div>
      </fieldset>
      {error ? <p className="ws-consent-err" role="alert">{error}</p> : null}
      <div className="ws-consent-actions"><Button type="submit">{t.save}</Button><Button type="button" variant="outline" onClick={onCancel}>{t.cancel}</Button></div>
    </form>
  )
}
