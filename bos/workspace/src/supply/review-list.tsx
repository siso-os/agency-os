import { useId, useState } from 'react'
import { Button, Field, Input, formatNumber } from '@siso-blocks/bos/ui'
import { Fold } from '@siso-blocks/bos/desk'
import { useBox } from '../base/box.ts'
import type { HeldPrice } from './kinds.ts'
import type { Supply } from '../base/model.ts'
import { words } from '../base/words.ts'
import { pairId, standsAt } from './pairs.ts'
import { Amount } from './parts.tsx'
import { costsLetIn } from './acts.ts'
import { MAX_HOLD_PCT, accessOf, broughtBy, canRelease, canReview, compare, decide, holdPct, stoppedItems, type Refused } from './review.ts'
import { dayOf, fill, momentOf } from './say.ts'
import type { List } from './read.ts'
import { offered, type Work } from './work.ts'

const useText = words({
  held: 'Prices to check', take: 'Accept new', keep: 'Keep old', stopped: 'Stopped quoting', ask: 'Ask supplier', missing: 'Missing codes', replace: 'Replace old list', add: 'Update listed items and keep missing codes', new: 'New', matched: 'Matched', duplicate: 'Possible duplicates', check: 'Needs review', rules: 'Review settings', jump: 'Hold price changes above (%)', partial: 'Keep missing codes above (%)', next: 'A later upload can update these prices.',
  waits: 'The new costs are not in use yet. Somebody other than whoever brought them in lets them through, or not, and says why.', why: 'Why', first: 'First cost, nothing to compare it with', money: 'In another currency than before', jumped: 'Moved by more than {n}%', from: 'Brought in by {who}, {d}', alone: 'the list itself', self: 'You brought this in, so somebody else has to answer.', noReason: 'Say why, in a few words.', may: 'An owner or a manager has to answer this.', all: 'Select all', more: 'and {n} more',
}, {
  held: 'Giá cần kiểm tra', take: 'Nhận giá mới', keep: 'Giữ giá cũ', stopped: 'Ngừng báo giá', ask: 'Hỏi nhà cung cấp', missing: 'Mã bị thiếu', replace: 'Thay danh sách cũ', add: 'Cập nhật các dòng mới và giữ các mã bị thiếu', new: 'Mới', matched: 'Đã khớp', duplicate: 'Có thể trùng', check: 'Cần xem', rules: 'Cài đặt kiểm tra', jump: 'Giữ giá khi thay đổi trên (%)', partial: 'Giữ mã cũ nếu thiếu trên (%)', next: 'Có thể cập nhật giá khi nhập file sau.',
  waits: 'Giá nhập mới chưa được dùng. Người khác, không phải người đưa danh sách vào, sẽ duyệt hoặc từ chối và ghi lý do.', why: 'Lý do', first: 'Giá nhập đầu tiên, chưa có gì để so', money: 'Khác loại tiền so với trước', jumped: 'Lệch hơn {n}%', from: '{who} đưa vào, {d}', alone: 'Danh sách tự đọc', self: 'Bạn là người đưa vào, nên người khác phải duyệt.', noReason: 'Hãy ghi lý do ngắn gọn.', may: 'Chủ hoặc quản lý phải duyệt mục này.', all: 'Chọn tất cả', more: 'và {n} mục nữa',
})

export function Coverage({ one, list, replace, choose }: { one: Supply; list: Pick<List,'lines'> & Partial<Pick<List,'odd'|'twice'>>; replace?: boolean; choose: (value: boolean) => void }) {
  const group = useId(), t = useText(), { added, matched, missing, isPartialList } = compare(one, list.lines)
  return <fieldset>
    <legend>{t.new} {added} · {t.matched} {matched} · {t.duplicate} {list.twice?.length ?? list.lines.filter(l=>l.twice).length}{list.odd && <> · {t.check} {new Set(list.odd.map(o => o.row)).size}</>}</legend>
    {missing > 0 && <>
      <strong className="text-warn">{t.missing} · {formatNumber(missing)}</strong>
      {[false, true].map(value => <label key={String(value)} className="flex min-h-11 items-center gap-2 text-sm"><input type="radio" name={group} checked={(replace ?? !isPartialList) === value} onChange={() => choose(value)} />{value ? t.replace : t.add}</label>)}
    </>}
  </fieldset>
}

/** So many stand on the page at once; `Select all` takes the rest along. */
const SHOWN = 50
const size = (one: HeldPrice) => Math.abs(one.deltaPct ?? 0)
export function ReviewList({ one, work }: { one: Supply; work: Work }) {
  const box = useBox(), t = useText(), [checked, select] = useState<ReadonlySet<string>>(new Set()), [why, setWhy] = useState(''), [no, setNo] = useState<Refused>()
  const me = box.one('person', box.me)
  if (!canRelease(box, me)) return one.heldPriceCount ? <p>{t.held} · {formatNumber(one.heldPriceCount)}</p> : null
  const pending = (one.heldPrices ?? []).filter(h => h.status === 'pending').sort((a,b) => size(b) - size(a)), mine = pending.filter(h => !broughtBy(h, box.me)), picked = mine.filter(h => checked.has(h.id)).map(h => h.id)
  const stopped = stoppedItems(one, code => standsAt(box.one('pair', pairId(one.seller, code))).held?.row, row => !!work.byRow.get(row)?.some(l => !l.old && offered(l)))
  const answer = (ids: string[], yes: boolean) => {
    const current = box.one('supply', one.id)
    if (!current) return
    const { done, next, refused } = decide(current, ids, yes, accessOf(box, me), Date.now(), why)
    setNo(refused)
    if (refused) return
    const answered = new Set(ids)
    if (done) box.together(() => { box.put('supply', next); if (yes) costsLetIn(box, next, new Set(next.heldPrices?.filter(h => answered.has(h.id) && h.status === 'accepted').map(h => h.code))) })
    select(new Set()); setWhy('')
  }
  const reason = (h: HeldPrice) => h.hold === 'no-reference' ? t.first : h.hold === 'currency-changed' ? t.money : fill(t.jumped, { n: formatNumber((h.limit ?? holdPct(one) * 100) / 100) })
  const buttons = (ids: string[]) => <div className="flex flex-wrap gap-2">{[true,false].map(yes => <Button className="min-h-11" key={String(yes)} variant={yes ? 'default' : 'outline'} onClick={() => answer(ids, yes)}>{yes ? t.take : t.keep}{ids.length > 1 ? ' · ' + formatNumber(ids.length) : ''}</Button>)}</div>
  return <>
    {pending.length > 0 && <div className="ws-sup-held">
      <strong>{t.held} · {formatNumber(pending.length)}</strong>
      <p>{t.waits} {t.next}</p>
      {mine.length > 0 && <Field label={t.why} error={no ? { self: t.self, reason: t.noReason, may: t.may }[no] : undefined}>{props => <Input {...props} value={why} maxLength={500} onChange={e => { setWhy(e.target.value); setNo(undefined) }} />}</Field>}
      {mine.length > 1 && <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={picked.length === mine.length} onChange={e => select(new Set(e.target.checked ? mine.map(h => h.id) : []))} />{t.all}</label>}
      {picked.length > 1 && buttons(picked)}
      {pending.slice(0, SHOWN).map(h => { const own = broughtBy(h, box.me), who = !h.by || h.by === 'server' ? t.alone : box.one('person', h.by)?.name ?? h.by; return <div className="grid gap-2 py-2" key={h.id}>
        <label className="flex min-h-11 items-center gap-2">{!own && <input type="checkbox" checked={checked.has(h.id)} onChange={e => { const next = new Set(checked); if (e.target.checked) next.add(h.id); else next.delete(h.id); select(next) }} />}{h.name} · {h.code}</label>
        <div>{h.was !== undefined && <><Amount cents={h.was} currency={h.wasCurrency ?? h.currency} /> → </>}<Amount cents={h.now} currency={h.currency} />{h.deltaPct !== undefined && <> ({formatNumber(Math.round(h.deltaPct))}%)</>}</div>
        <p className="text-sm text-muted-foreground">{reason(h)} · {fill(t.from, { who, d: momentOf(h.at ?? one.read ?? one.at) })}</p>
        {own ? <p className="text-sm">{t.self}</p> : buttons([h.id])}
      </div> })}
      {pending.length > SHOWN && <p className="text-sm text-muted-foreground">{fill(t.more, { n: formatNumber(pending.length - SHOWN) })}</p>}
    </div>}
    {stopped.length > 0 && <Fold title={t.stopped} says={String(stopped.length)}>{stopped.map(l => <p key={l.code}>{l.name} · {l.code} · {dayOf(l.stoppedSince)} · <Amount cents={l.price} currency={l.currency} /> {l.askSupplier && <b className="text-crit">{t.ask}</b>}</p>)}</Fold>}
    {canReview(box, me) && <Fold title={t.rules}>{(['priceHoldPct','missingHoldPct'] as const).map(key => <label key={key} className="grid gap-1 text-sm">{key === 'priceHoldPct' ? t.jump : t.partial}
      <input className="ws-box min-h-11" type="number" min={0} max={key === 'priceHoldPct' ? MAX_HOLD_PCT : 100} defaultValue={key === 'priceHoldPct' ? holdPct(one) : one[key] ?? 10} onBlur={e => {
        const value = e.target.valueAsNumber
        if (Number.isInteger(value) && value >= 0 && value <= (key === 'priceHoldPct' ? MAX_HOLD_PCT : 100)) box.patch('supply', one.id, { [key]: value })
        else e.target.value = String(key === 'priceHoldPct' ? holdPct(one) : one[key] ?? 10)
      }} />
    </label>)}</Fold>}
  </>
}
