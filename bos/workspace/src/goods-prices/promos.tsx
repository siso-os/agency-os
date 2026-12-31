// origin: siso build. Owner management for promo and discount codes: every code a ticket that says what it gives, for whom, how long and how often it was used.
import { useState } from 'react'
import { Plus, Ticket, Trash2, X } from 'lucide-react'
import { Button, DateBox, Field, formatNumber, Input, SegmentedControl, Switch } from '@siso-blocks/bos/ui'
import { minorDigits } from '@siso-blocks/bos'
import { Sheet } from '@siso-blocks/bos/desk'
import { useBox, useHouse, useMe } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import { newId, type PromoCode } from '../base/model.ts'
import { PickList, Pop } from '../base/pop.tsx'
import { words } from '../base/words.ts'
import { dayKey, dayWords } from '../fields/values.ts'
import { cents, minor } from '../money/sums.ts'
import type { Thing } from '../goods/list.ts'
import { normCode, promoUses } from './promos.ts'

const useT = words(
  { title: 'Codes', line: 'Typed at the till, in the shop or on an order. A code never sells below cost unless an owner says yes.', none: 'No codes yet', noneLine: 'Give a code to a newsletter, a fair or an old customer, and see here how often it was used.', add: 'New code', edit: 'Change the code', code: 'Code', kind: 'Takes off', pct: 'Per cent', fixed: 'An amount', value: 'How much', most: 'At most', from: 'From', until: 'Until', maxAll: 'Uses in all', maxEach: 'Per customer', minSum: 'From a sum of', goods: 'Good for', allGoods: 'Everything', addGood: 'Only some products', dropGood: 'Take {name} out', always: 'no limit', save: 'Save', on: 'On', drop: 'Delete', off: '{v} off', used: '{n} used', usedOf: '{n} of {m} used', once: 'once per customer', each: '{n} times per customer', min: 'from {v}', upTo: 'up to {v}', some: '{n} products', isFrom: 'from {day}', isUntil: 'until {day}', soon: 'Starts {day}', over: 'Ended {day}', full: 'Used up', paused: 'Off', same: 'There is a code called that already.', needCode: 'What is typed?', needValue: 'How much comes off?', days: 'It would end before it starts.', owners: 'Only an owner can change codes.' },
  { title: 'Mã giảm giá', line: 'Nhập tại quầy, trong cửa hàng hoặc trên đơn. Mã không bao giờ bán dưới giá vốn nếu chủ chưa duyệt.', none: 'Chưa có mã nào', noneLine: 'Tặng mã cho bản tin, hội chợ hay khách quen, rồi xem ở đây mã được dùng bao nhiêu lần.', add: 'Mã mới', edit: 'Sửa mã', code: 'Mã', kind: 'Giảm theo', pct: 'Phần trăm', fixed: 'Số tiền', value: 'Giảm bao nhiêu', most: 'Tối đa', from: 'Từ ngày', until: 'Đến ngày', maxAll: 'Tổng lượt dùng', maxEach: 'Mỗi khách', minSum: 'Đơn từ', goods: 'Áp dụng cho', allGoods: 'Tất cả', addGood: 'Chỉ một số sản phẩm', dropGood: 'Bỏ {name}', always: 'không giới hạn', save: 'Lưu', on: 'Bật', drop: 'Xoá', off: 'giảm {v}', used: 'đã dùng {n}', usedOf: 'đã dùng {n}/{m}', once: 'mỗi khách một lần', each: 'mỗi khách {n} lần', min: 'đơn từ {v}', upTo: 'tối đa {v}', some: '{n} sản phẩm', isFrom: 'từ {day}', isUntil: 'đến {day}', soon: 'Bắt đầu {day}', over: 'Đã hết hạn {day}', full: 'Đã hết lượt', paused: 'Đang tắt', same: 'Đã có mã tên này.', needCode: 'Khách nhập gì?', needValue: 'Giảm bao nhiêu?', days: 'Ngày kết thúc trước ngày bắt đầu.', owners: 'Chỉ chủ mới sửa được mã.' },
)
type T = ReturnType<typeof useT>

/** One code as the paper it would be. */
function Stub({ one, uses, t, currency, goods }: { one: PromoCode; uses: number; t: T; currency: string; goods: Thing[] }) {
  const says = (n: number) => minor(n, currency, true, true), today = dayKey(Date.now()), full = !!one.maxAll && uses >= one.maxAll
  const stands = one.until && one.until < today ? t.over.replace('{day}', dayWords(one.until)) : full ? t.full : one.offNow ? t.paused : one.from && one.from > today ? t.soon.replace('{day}', dayWords(one.from)) : ''
  const first = one.goods?.length === 1 ? goods.find((each) => each.id === one.goods![0])?.name : undefined
  const facts = [
    one.goods?.length ? first ?? t.some.replace('{n}', formatNumber(one.goods.length)) : '',
    one.minSum ? t.min.replace('{v}', says(one.minSum)) : '',
    one.most ? t.upTo.replace('{v}', says(one.most)) : '',
    one.maxEach === 1 ? t.once : one.maxEach ? t.each.replace('{n}', formatNumber(one.maxEach)) : '',
    one.until && one.until >= today ? t.isUntil.replace('{day}', dayWords(one.until)) : '',
  ].filter(Boolean)
  return (
    <>
      <span className="gp-stub"><b>{'percent' in one.off ? `${one.off.percent}%` : says(one.off.cents)}</b></span>
      <span className="gp-says">
        <strong>{one.code || '…'}</strong>
        {facts.length ? <small>{facts.join(' · ')}</small> : null}
        <small data-stands={stands ? '' : undefined}>{[stands, one.maxAll ? t.usedOf.replace('{n}', formatNumber(uses)).replace('{m}', formatNumber(one.maxAll)) : t.used.replace('{n}', formatNumber(uses))].filter(Boolean).join(' · ')}</small>
        {one.maxAll ? <i className="gp-much" aria-hidden="true"><i style={{ inlineSize: `${Math.min(100, (uses / one.maxAll) * 100)}%` }} /></i> : null}
      </span>
    </>
  )
}

const plain = (n: number | undefined, currency: string) => (n ? String(n / 10 ** minorDigits(currency)) : '')

function PromoForm({ was, list, goods, t, onDone }: { was?: PromoCode; list: PromoCode[]; goods: Thing[]; t: T; onDone: () => void }) {
  const box = useBox(), { currency } = useHouse(), me = useMe(), [tried, setTried] = useState(false)
  const [code, setCode] = useState(was?.code ?? ''), [kind, setKind] = useState<'pct' | 'fixed'>(was && 'cents' in was.off ? 'fixed' : 'pct'), [value, setValue] = useState(was ? ('percent' in was.off ? was.off.percent : plain(was.off.cents, currency)) : '10'), [most, setMost] = useState(plain(was?.most, currency)), [from, setFrom] = useState(was?.from ?? ''), [until, setUntil] = useState(was?.until ?? '')
  const [maxAll, setMaxAll] = useState(String(was?.maxAll ?? '')), [maxEach, setMaxEach] = useState(String(was?.maxEach ?? (was ? '' : 1))), [minSum, setMinSum] = useState(plain(was?.minSum, currency)), [some, setSome] = useState<string[]>(was?.goods ?? [])
  const clean = normCode(code), count = (words: string) => Math.max(0, Math.floor(Number(words) || 0)), percent = Number(value.replace(',', '.')) || 0, sum = cents(value, currency)
  const next: PromoCode = {
    id: was?.id ?? 'new', code: clean, off: kind === 'pct' ? { percent: String(percent) } : { cents: sum },
    ...(kind === 'pct' && cents(most, currency) > 0 ? { most: cents(most, currency) } : {}),
    ...(from ? { from } : {}), ...(until ? { until } : {}),
    ...(count(maxAll) ? { maxAll: count(maxAll) } : {}), ...(count(maxEach) ? { maxEach: count(maxEach) } : {}),
    ...(cents(minSum, currency) > 0 ? { minSum: cents(minSum, currency) } : {}), ...(some.length ? { goods: some } : {}),
    ...(was?.offNow ? { offNow: true } : {}), by: was?.by ?? me.id, at: was?.at ?? Date.now(),
  }
  const badCode = !clean ? t.needCode : list.some((one) => one.id !== was?.id && normCode(one.code) === clean) ? t.same : '', badValue = kind === 'pct' ? (percent > 0 && percent <= 100 ? '' : t.needValue) : sum > 0 ? '' : t.needValue, badDays = from && until && until < from ? t.days : ''
  const save = () => {
    setTried(true)
    if (badCode || badValue || badDays) return
    box.patch('house', 'house', { promos: was ? list.map((one) => (one.id === was.id ? next : one)) : [{ ...next, id: newId() }, ...list] })
    onDone()
  }
  const error = (words: string) => (tried && words ? { error: words } : {})
  return (
    <form className="gp-form" onSubmit={(event) => { event.preventDefault(); save() }}>
      <div className="gp-ticket" data-look=""><Stub one={next} uses={was ? promoUses(box, was.code).all : 0} t={t} currency={currency} goods={goods} /></div>
      <Field label={t.code} {...error(badCode)}>{(own) => <Input {...own} autoFocus={!was} maxLength={32} autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder="WELCOME10" value={code} onChange={(event) => setCode(event.target.value)} />}</Field>
      <SegmentedControl label={t.kind} value={kind} onValueChange={(next) => setKind(next as 'pct' | 'fixed')} options={[{ value: 'pct', label: t.pct }, { value: 'fixed', label: t.fixed }]} />
      <div className="gp-two">
        <Field label={t.value} {...error(badValue)}>{(own) => <Input {...own} inputMode="decimal" value={value} onChange={(event) => setValue(event.target.value)} />}</Field>
        {kind === 'pct' ? <Field label={t.most}>{(own) => <Input {...own} inputMode="decimal" placeholder={t.always} value={most} onChange={(event) => setMost(event.target.value)} />}</Field> : null}
        <Field label={t.minSum}>{(own) => <Input {...own} inputMode="decimal" placeholder="0" value={minSum} onChange={(event) => setMinSum(event.target.value)} />}</Field>
      </div>
      <div className="gp-two">
        <Field label={t.maxEach}>{(own) => <Input {...own} inputMode="numeric" placeholder={t.always} value={maxEach} onChange={(event) => setMaxEach(event.target.value)} />}</Field>
        <Field label={t.maxAll}>{(own) => <Input {...own} inputMode="numeric" placeholder={t.always} value={maxAll} onChange={(event) => setMaxAll(event.target.value)} />}</Field>
        <Field label={t.from}>{(own) => <DateBox {...own} value={from} onChange={(event) => setFrom(event.target.value)} />}</Field>
        <Field label={t.until} {...error(badDays)}>{(own) => <DateBox {...own} min={from || undefined} value={until} onChange={(event) => setUntil(event.target.value)} />}</Field>
      </div>
      {goods.length ? (
        <div className="gp-for"><span>{t.goods}</span>
          {some.length ? some.map((id) => { const name = goods.find((one) => one.id === id)?.name ?? '…'; return <button key={id} type="button" className="gp-good" aria-label={t.dropGood.replace('{name}', name)} onClick={() => setSome(some.filter((one) => one !== id))}>{name}<X aria-hidden="true" /></button> }) : <b>{t.allGoods}</b>}
          <Pop label={t.addGood} trigger={<Button type="button" variant="outline" size="sm"><Plus aria-hidden="true" />{t.addGood}</Button>}><PickList label={t.addGood} items={goods.map((one) => ({ id: one.id, label: one.name }))} chosen={some} onPick={(id) => setSome(some.includes(id) ? some.filter((one) => one !== id) : [...some, id])} /></Pop>
        </div>
      ) : null}
      <footer><Button type="submit">{t.save}</Button>{was ? <Button type="button" variant="ghost" onClick={() => { box.patch('house', 'house', { promos: list.filter((one) => one.id !== was.id) }); onDone() }}><Trash2 aria-hidden="true" />{t.drop}</Button> : null}</footer>
    </form>
  )
}

export function Promos({ goods }: { goods: Thing[] }) {
  const box = useBox(), house = useHouse(), owner = isOwner(useMe()), t = useT(), list = house.promos ?? [], [open, setOpen] = useState<string>(), was = list.find((one) => one.id === open), today = dayKey(Date.now())
  const ended = (one: PromoCode, uses: number) => !!one.offNow || (!!one.until && one.until < today) || (!!one.maxAll && uses >= one.maxAll)
  const all = list.map((one) => { const uses = promoUses(box, one.code).all; return { one, uses, done: ended(one, uses) } }).sort((a, z) => Number(a.done) - Number(z.done))
  return (
    <section className="gp-promos">
      <header><p className="gd-quiet">{owner ? t.line : t.owners}</p>{owner && all.length ? <Button onClick={() => setOpen('new')}><Plus aria-hidden="true" />{t.add}</Button> : null}</header>
      {all.length ? (
        <ul className="gp-tickets" aria-label={t.title}>
          {all.map(({ one, uses, done }) => (
            <li key={one.id} className="gp-ticket" data-done={done || undefined}>
              {owner ? <button type="button" onClick={() => setOpen(one.id)}><Stub one={one} uses={uses} t={t} currency={house.currency} goods={goods} /></button> : <div><Stub one={one} uses={uses} t={t} currency={house.currency} goods={goods} /></div>}
              {owner && !(one.until && one.until < today) ? <Switch hideLabel label={`${t.on}: ${one.code}`} checked={!one.offNow} onCheckedChange={(on) => box.patch('house', 'house', { promos: list.map((each) => (each.id === one.id ? { ...each, offNow: !on || undefined } : each)) })} /> : null}
            </li>
          ))}
        </ul>
      ) : <div className="gp-nocode"><Ticket aria-hidden="true" /><b>{t.none}</b><p>{t.noneLine}</p>{owner ? <Button onClick={() => setOpen('new')}><Plus aria-hidden="true" />{t.add}</Button> : null}</div>}
      <Sheet open={open === 'new' || !!was} onClose={() => setOpen(undefined)} size="narrow" title={was ? t.edit : t.add}>{open === 'new' || was ? <PromoForm key={open} was={was} list={list} goods={goods} t={t} onDone={() => setOpen(undefined)} /> : null}</Sheet>
    </section>
  )
}
