import { useState } from 'react'
import { Button, Input, formatNumber } from '@siso-blocks/bos/ui'
import { minorDigits } from '@siso-blocks/bos'
import { useBox, useMe } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import { newId, type Field, type Row, type Table } from '../base/model.ts'
import { readNumber } from '../base/number.ts'
import { words } from '../base/words.ts'
import { minor } from '../money/sums.ts'
import { book, checkRow, costFor, currencyOf, DEFAULT_LIMIT, impact, valid, type Stop, leastFor } from './guard.ts'
import './prices.css'

export const usePriceWords = words({
  minimum: 'Price floor', hard: 'Require a reason for a manual exception', limit: 'Confirm changes above (%)',
  invalid: 'Enter a valid amount.', floor: 'Below the price floor', reason: 'Reason for going below the floor',
  cost: 'Below cost', costWhy: 'Reason for going below cost', costOwner: 'Only an owner may, with a reason', large: 'Confirm this large change', owner: 'Only an owner can set a floor.',
  margin: 'Margin', profit: 'Profit per unit', save: 'Save', cancel: 'Cancel', remove: 'Clear price', follows: 'Use the channel rule',
}, {
  minimum: 'Giá sàn', hard: 'Yêu cầu lý do khi sửa thủ công dưới sàn', limit: 'Xác nhận khi thay đổi trên (%)',
  invalid: 'Nhập số tiền hợp lệ.', floor: 'Thấp hơn giá sàn', reason: 'Lý do bán dưới giá sàn',
  cost: 'Thấp hơn giá vốn', costWhy: 'Lý do bán dưới giá vốn', costOwner: 'Chỉ chủ đặt được, kèm lý do', large: 'Xác nhận thay đổi lớn này', owner: 'Chỉ chủ sở hữu được đặt giá sàn.',
  margin: 'Biên lợi nhuận', profit: 'Lãi mỗi đơn vị', save: 'Lưu', cancel: 'Huỷ', remove: 'Xoá giá', follows: 'Dùng quy tắc của kênh',
})

const pct = (n?: number) => n === undefined ? '—' : formatNumber(Math.round(n * 10) / 10) + '%'
export function Impact({ old, next, cost, currency }: { old?: number; next: number; cost?: number; currency: string }) {
  const t = usePriceWords(), result = impact(old, next, cost)
  return <span className="pr-impact">
    <b>{old === undefined ? '—' : minor(old, currency)} → {minor(next, currency)} {result.delta === undefined ? '' : '(' + (result.delta > 0 ? '+' : '') + pct(result.delta) + ')'}</b>
    {cost === undefined ? null : <span data-loss={next < cost || undefined}>{t.margin} {pct(result.before)} → {pct(result.after)}{old === undefined ? '' : ` · ${t.profit} ${minor(old - cost, currency)} → ${minor(next - cost, currency)}`}</span>}
  </span>
}

export function PriceEdit({ row, table, field, onDone, start }: { row: Row; table: Table; field: Field; onDone: () => void; start?: string }) {
  const box = useBox(), t = usePriceWords(), currency = currencyOf(box, table), scale = 10 ** minorDigits(currency)
  const [input, setInput] = useState(start ?? String(row.values[field.id] ?? '')), [reason, setReason] = useState(''), [large, setLarge] = useState(false)
  const n = input.trim() ? Math.round(readNumber(input) * scale) : undefined
  const values = { ...row.values, [field.id]: n === undefined ? undefined : n / scale }, proposed = { ...row, values }
  const was = book(table, row, currency), after = book(table, proposed, currency), cost = costFor(box, table, row)
  const check = (why: string, yes: boolean): Stop | undefined => checkRow(table, row, proposed, currency, cost, { reason: why, large: yes }, false, leastFor(box, table, row, cost, box.me), isOwner(box.one('person', box.me)))
  const first = check('', false), second = check(reason, false), stop = check(reason, large)
  const save = () => {
    if (stop || box.one('row', row.id) !== row) return
    if (values[field.id] !== row.values[field.id]) box.patch('row', row.id, { values, by: box.me, at: Date.now(),
      priceSign: { id: newId(), field: field.id, ...(first === 'reason' ? { reason: reason.trim() } : {}), ...(large ? { large } : {}) } })
    onDone()
  }
  return <span className="pr-edit" onKeyDown={e => { if (e.key === 'Escape') onDone(); if (e.key === 'Enter' && e.target instanceof HTMLInputElement && e.target.type === 'text') { e.preventDefault(); save() } }}>
    <Input autoFocus aria-label={field.name} inputMode="decimal" value={input} onChange={e => { setInput(e.target.value); setLarge(false); setReason('') }} />
    {row.priceRule ? <small>{t.minimum} {minor(row.priceRule.floor, currency)}</small> : null}
    {after.map((p, i) => (p.field === field.id || p.cents !== was[i]?.cents) && valid(p.cents) ? <span key={p.id}>{p.field !== field.id ? p.name : null}<Impact old={was[i]?.cents} next={p.cents} cost={cost} currency={currency} /></span> : null)}
    {n === undefined ? <small>{field.id === table.sell?.price ? t.remove : t.follows}</small> : null}
    {first === 'reason' ? <label>{cost !== undefined && after.some((p, i) => p.cents !== undefined && p.cents !== was[i]?.cents && p.cents < cost) ? t.costWhy : t.reason}<Input value={reason} maxLength={250} onChange={e => setReason(e.target.value)} /></label> : null}
    {second === 'large' ? <label><input type="checkbox" checked={large} onChange={e => setLarge(e.target.checked)} /> {t.large} (&gt;{row.priceRule?.limit ?? DEFAULT_LIMIT}%)</label> : null}
    {stop && stop !== 'large' && stop !== 'reason' ? <span role="alert">{t[stop]}{stop === 'cost' ? `. ${t.costOwner}` : ''}</span> : null}
    <span><Button size="sm" disabled={!!stop} onClick={save}>{t.save}</Button> <Button variant="ghost" size="sm" onClick={onDone}>{t.cancel}</Button></span>
  </span>
}

export function Floor({ row, currency }: { row: Row; currency: string }) {
  const t = usePriceWords(), box = useBox(), owner = isOwner(useMe()), rule = row.priceRule
  const scale = 10 ** minorDigits(currency), [input, set] = useState(rule ? String(rule.floor / scale) : ''), [soft, allow] = useState(!!rule?.soft)
  const [limit, setLimit] = useState(String(rule?.limit ?? DEFAULT_LIMIT)), floor = Math.round(readNumber(input) * scale)
  if (!owner) return rule ? <small>{t.minimum} {minor(rule.floor, currency)}</small> : null
  return <details className="pr-floor">
    <summary>{t.minimum} · {rule ? minor(rule.floor, currency) : '—'}</summary>
    <div className="pr-edit">
      <label>{t.minimum} ({currency})<Input inputMode="decimal" value={input} onChange={e => set(e.target.value)} /></label>
      <label>{t.limit}<Input inputMode="numeric" value={limit} onChange={e => setLimit(e.target.value)} /></label>
      <label><input type="checkbox" checked={soft} onChange={e => allow(e.target.checked)} /> {t.hard}</label>
      <Button size="sm" variant="outline" disabled={(!!input.trim() && !valid(floor)) || !valid(+limit) || +limit < 1 || +limit > 100} onClick={e => {
        box.patch('row', row.id, { priceRule: input.trim() ? { floor, soft, limit: +limit } : undefined, by: box.me, at: Date.now() })
        e.currentTarget.closest('details')?.removeAttribute('open')
      }}>{t.save}</Button>
    </div>
  </details>
}
