// origin: siso build. The sheets beside a customer that say who they are: what kind, what an invoice calls them, the people there, who sent them, and what a
// partner earned by whom they sent.
import { useState, type FormEvent } from 'react'
import { Check, ClipboardCopy, Plus, Trash2 } from 'lucide-react'
import { minorDigits } from '@siso-blocks/bos'
import { ActionFoot, SearchSelect } from '@siso-blocks/bos/desk'
import { Button, Field, Input, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, useMe, usePeople } from '../base/box.ts'
import { rowName } from '../base/links.ts'
import { newId, type BuyerIs, type BuyerPerson, type BuyerRole, type Firm } from '../base/model.ts'
import { newCode, routeHref } from '../came/route.ts'
import { chatAt } from '../came/chat.ts'
import { shortDay } from '../debts/say.ts'
import { knownTo } from '../money/known.tsx'
import { newBill } from '../money/sums.ts'
import { useCopied } from '../doors/use-window.ts'
import { isOwner } from '../base/line.ts'
import { dayKey } from '../fields/values.ts'
import { exact, numbered } from '../till/said.ts'
import { useFirmT } from './firm-say.ts'
import { BUYERS, firmOf, lacksOf, namesFirm } from './kind.ts'
import { MOST_PEOPLE, newPerson, peopleOf, tidied } from './people.ts'
import { buyerOf, groupFor } from './price.ts'
import { fill } from './say.ts'
import { accountOf, agreed, areOn, openOf, sentSays, withSender } from './sent.ts'
import { setBuyer } from './set.ts'

export const Tick = ({ label, on, disabled, onTick }: { label: string; on: boolean; disabled?: boolean; onTick: (on: boolean) => void }) => <label className="ws-trade-tick"><input type="checkbox" checked={on} disabled={disabled} onChange={(event) => onTick(event.target.checked)} /><span>{label}</span></label>
const onDay = (at: number) => shortDay(dayKey(at))
export const bpsOf = (typed: string): number | undefined => { const said = typed.trim().replace(',', '.'); return /^\d{1,3}(\.\d{1,2})?$/.test(said) && Number(said) > 0 && Number(said) <= 100 ? Math.round(Number(said) * 100) : undefined }
/** The three things an invoice to a firm carries: at the till, on an order and on the customer, the same three. */
export function FirmFields({ value, onChange, tried, disabled }: { value: Firm; onChange: (next: Firm) => void; /** Say what is missing. */ tried?: boolean; disabled?: boolean }) {
  const t = useFirmT(), no = tried ? lacksOf(value) : [], box_ = (key: keyof Firm, label: string, wrong: string | undefined, fills: string) => <Field label={label} {...(wrong ? { error: wrong } : {})}>{(part) => <Input {...part} autoComplete={fills} disabled={disabled} value={value[key]} onChange={(event) => onChange({ ...value, [key]: event.target.value })} />}</Field>
  return <div className="ws-trade-firm">{box_('name', t.legal, no.includes('name') ? t.needAll : undefined, 'off')}{box_('tax', t.tax, no.includes('taxWrong') ? t.badTax : no.includes('tax') ? t.needAll : undefined, 'off')}{box_('place', t.at, no.includes('place') ? t.needAll : undefined, 'off')}</div>
}
/** Asked for once, wherever an invoice first needs it. */
export function FirmForm({ row, onDone }: { row: string; onDone: () => void }) {
  const box = useBox(), t = useFirmT(), { toast } = useToast(), [firm, setFirm] = useState<Firm>(() => firmOf(buyerOf(box, row)?.firm ?? { name: rowName(box, row) })), [tried, setTried] = useState(false)
  return <form className="ws-trade-form" onSubmit={(event) => { event.preventDefault(); if (lacksOf(firm).length) return setTried(true); setBuyer(box, row, { firm: firmOf(firm) }); toast({ type: 'success', title: t.saved }); onDone() }}><p className="ws-trade-soft">{t.firmWhy}</p><FirmFields value={firm} onChange={setFirm} tried={tried} /><ActionFoot stick><Button type="submit">{t.save}</Button></ActionFoot></form>
}

export function Kind({ row, write, onDone }: { row: string; write: boolean; onDone: () => void }) {
  const box = useBox(), t = useFirmT(), { toast } = useToast(), had = buyerOf(box, row), group = groupFor(box, row)?.is, [is, setIs] = useState<BuyerIs | ''>(had?.is ?? ''), [firm, setFirm] = useState<Firm>(() => firmOf(had?.firm ?? {})), [tried, setTried] = useState(false), now = is || group || 'person', names = namesFirm(now)
  const save = (event: FormEvent) => {
    event.preventDefault(); const next = firmOf(firm), some = !!(next.name || next.tax || next.place)
    if (names && some && lacksOf(next).includes('taxWrong')) return setTried(true)
    setBuyer(box, row, { is: is || undefined, ...(names ? { firm: some ? next : undefined } : {}) }); toast({ type: 'success', title: t.saved }); onDone()
  }
  return <form className="ws-trade-form" onSubmit={save}>
    <SearchSelect label={t.is} disabled={!write} value={is || 'none'} onValueChange={(id) => setIs(!id || id === 'none' ? '' : id as BuyerIs)} options={[{ value: 'none', label: group ? fill(t.asGroup, { is: t[`i_${group}`] }) : t.nobody }, ...BUYERS.map((one) => ({ value: one, label: t[`i_${one}`] }))]} />
    {names ? <section><h3>{t.firm}</h3><p className="ws-trade-soft">{t.firmWhy}</p><FirmFields value={firm} onChange={setFirm} tried={tried} disabled={!write} /></section> : null}
    {write ? <ActionFoot stick><Button type="submit">{t.save}</Button></ActionFoot> : null}
  </form>
}

export function People({ row, write, onDone }: { row: string; write: boolean; onDone: () => void }) {
  const box = useBox(), t = useFirmT(), { currency } = useHouse(), { toast } = useToast(), had = peopleOf(buyerOf(box, row)), [all, setAll] = useState<BuyerPerson[]>(() => (had.length || !write ? had : [{ ...newPerson(), main: true }])), [wrong, setWrong] = useState(''), lost = had.some((one) => !all.some((each) => each.id === one.id))
  const digits = minorDigits(currency), factor = 10 ** digits
  const [limits, setLimits] = useState<Record<string, string>>(() => Object.fromEntries(had.map((one) => [one.id, one.limit === undefined ? '' : digits ? (one.limit / factor).toFixed(digits) : String(one.limit)])))
  const set = (id: string, part: Partial<BuyerPerson>) => { setAll((was) => was.map((one) => (one.id === id ? { ...one, ...part } : part.main ? { ...one, main: undefined } : one))); setWrong('') }
  const save = (event: FormEvent) => {
    event.preventDefault()
    const withLimits = all.map((one) => {
      const raw = (limits[one.id] ?? '').trim().replaceAll(',', '')
      if (!raw) { const { limit: _drop, ...rest } = one; return rest }
      const n = Number(raw); return Number.isFinite(n) && n >= 0 ? { ...one, limit: Math.round(n * factor) } : one
    })
    const kept = tidied(withLimits.filter((one) => [one.name, one.does, one.phone, one.email].some((said) => said?.trim())))
    if (kept.some((one) => !one.name || !one.yes)) return setWrong(t.needYes)
    if (kept.length > MOST_PEOPLE) return setWrong(t.many)
    if (had.some((one) => one.role === 'admin' && !one.off) && kept.some((one) => one.role !== undefined) && !kept.some((one) => one.role === 'admin' && !one.off)) return setWrong(t.lastAdmin)
    // Not a step that undo takes back: somebody who was taken off must not come back by it.
    box.quietly(() => { setBuyer(box, row, { people: kept.length ? kept : undefined }) }); toast({ type: 'success', title: t.saved }); onDone()
  }
  const input = (one: BuyerPerson, key: 'name' | 'does' | 'phone' | 'email', label: string) => <Field label={label}>{(part) => <Input {...part} autoComplete="off" type={key === 'email' ? 'email' : 'text'} inputMode={key === 'phone' ? 'tel' : key === 'email' ? 'email' : 'text'} disabled={!write} value={one[key] ?? ''} onChange={(event) => set(one.id, { [key]: event.target.value })} />}</Field>
  return <form className="ws-trade-form" onSubmit={save}>
    {all.length ? null : <p className="ws-trade-soft">{t.peopleNone}</p>}
    {all.map((one) => <fieldset key={one.id}><legend>{one.name || t.add}</legend>
      <div className="ws-trade-pair">{input(one, 'name', t.name)}{input(one, 'does', t.does)}{input(one, 'phone', t.phone)}{input(one, 'email', t.email)}</div>
      <div className="ws-trade-pair">
        <SearchSelect label={t.role} disabled={!write} value={one.role ?? 'none'} onValueChange={(v) => set(one.id, { role: !v || v === 'none' ? undefined : v as BuyerRole })} options={[{ value: 'none', label: t.r_none }, { value: 'buyer', label: t.r_buyer }, { value: 'approver', label: t.r_approver }, { value: 'admin', label: t.r_admin }]} />
        <Field label={`${t.spendLimit} (${currency})`}>{(part) => <Input {...part} autoComplete="off" inputMode="decimal" placeholder={t.spendLimitHint} disabled={!write} value={limits[one.id] ?? ''} onChange={(event) => { setLimits((was) => ({ ...was, [one.id]: event.target.value })); setWrong('') }} />}</Field>
      </div>
      <Tick label={t.main} on={!!one.main} disabled={!write} onTick={(on) => set(one.id, { main: on || undefined })} />
      <Tick label={t.paused} on={!!one.off} disabled={!write} onTick={(on) => set(one.id, { off: on ? true : undefined })} />
      <Tick label={one.yes && had.some((each) => each.id === one.id) ? `${t.yes}, ${fill(t.yesOn, { day: onDay(one.yes) })}` : t.yes} on={!!one.yes} disabled={!write} onTick={(on) => set(one.id, { yes: on ? Date.now() : 0 })} />
      {write ? <Button type="button" size="sm" variant="ghost" onClick={() => { setAll((was) => was.filter((each) => each.id !== one.id)); setWrong('') }}><Trash2 aria-hidden="true" />{t.out}</Button> : null}</fieldset>)}
    {lost ? <p className="ws-trade-note" role="status">{t.gone}</p> : null}{wrong ? <p role="alert" className="ws-trade-wrong">{wrong}</p> : null}
    {write ? <><Button type="button" variant="outline" disabled={all.length >= MOST_PEOPLE} onClick={() => setAll((was) => [...was, newPerson()])}><Plus aria-hidden="true" />{t.add}</Button><ActionFoot stick><Button type="submit">{t.save}</Button></ActionFoot></> : null}
  </form>
}

export function SentBy({ row, write, onDone }: { row: string; write: boolean; onDone: () => void }) {
  const box = useBox(), t = useFirmT(), { lang } = useHouse(), names = usePeople(), { toast } = useToast(), sent = buyerOf(box, row)?.sent ?? [], now = openOf({ sent }), [who, setWho] = useState(now?.row ?? ''), [typed, setTyped] = useState(now?.words ?? ''), said = (one: (typeof sent)[number]) => (one.row ? rowName(box, one.row) : one.words ?? '')
  const save = (event: FormEvent) => {
    event.preventDefault(); const words = typed.trim(); if ((who && who === now?.row) || (!who && words === (now?.words ?? '') && !now?.row)) return onDone()
    if (who === row) { toast({ type: 'error', title: sentSays('self', lang) }); return }
    const at = Date.now(), next = who || words ? { id: newId(), ...(who ? { row: who } : { words }), by: box.me, at } : undefined
    setBuyer(box, row, { sent: withSender(sent, next, at) }); toast({ type: 'success', title: t.saved }); onDone()
  }
  const before = sent.filter((one) => one.until !== undefined).reverse()
  return <form className="ws-trade-form" onSubmit={save}>
    <SearchSelect label={t.sentWho} placeholder={t.sentHint} emptyMessage={t.sentNo} disabled={!write} value={who || 'none'} onValueChange={(id) => { setWho(!id || id === 'none' ? '' : id); if (id && id !== 'none') setTyped('') }} options={[{ value: 'none', label: t.sentClear }, ...knownTo(box).filter((one) => one.id !== row).map((one) => ({ value: one.id, label: one.label, hint: one.line ?? '' }))]} />
    <Field label={t.sentTyped}>{(part) => <Input {...part} autoComplete="off" maxLength={120} placeholder={t.sentTypedHint} disabled={!write} value={typed} onChange={(event) => { setTyped(event.target.value); if (event.target.value.trim()) setWho('') }} />}</Field>
    {now ? <p className="ws-trade-soft">{fill(t.since, { day: onDay(now.at) })}, {fill(t.by, { name: names.get(now.by)?.name ?? '' })}</p> : null}
    {before.length ? <section><h3>{t.before}</h3><ul className="ws-trade-rows">{before.map((one) => <li key={one.id}><b>{said(one)}</b><small>{fill(t.until, { day: onDay(one.until!) })}</small></li>)}</ul></section> : null}
    {write ? <ActionFoot stick><Button type="submit">{t.save}</Button></ActionFoot> : null}
  </form>
}

export function Partner({ row, name, write }: { row: string; name: string; write: boolean }) {
  const box = useBox(), t = useFirmT(), house = useHouse(), { toast } = useToast(), owner = isOwner(useMe()), { currency } = house, partner = useAll('buyer').find((one) => one.id === row)?.partner, on = !!partner && partner.until === undefined; useAll('order'); useAll('payment'); useAll('bill')
  const [typed, setTyped] = useState(String((partner?.bps ?? house.partners?.bps ?? 500) / 100)), bps = bpsOf(typed), sums = accountOf(box, row), v = (n: number) => exact(n, currency), route = useAll('route').find((one) => one.id === partner?.route || one.partner === row), href = route ? new URL(routeHref(route.code), location.origin).href : '', [did, copy] = useCopied(href)
  const link = () => { const made = box.put('route', { id: newId(), code: newCode(), name, to: chatAt(box, '') ? 'chat' : '/s/', for: 'person', partner: row, by: box.me, at: Date.now() }); setBuyer(box, row, { partner: { ...partner!, route: made.id } }) }
  const ask = () => { box.quietly(() => { box.put('bill', newBill(box.all('bill'), 'out', currency, box.me, { who: name, row, shares: true, number: `${buyerOf(box, row)?.code ?? ''}-${box.all('bill').filter((one) => one.shares && one.row === row).length + 1}`, tax: '0', state: 'sent', lines: [{ id: newId(), words: t.p_line, count: 1, price: sums.owes }] })) }); toast({ type: 'success', title: t.p_asked }) }
  if (!areOn(box)) return <div className="ws-trade-form"><p className="ws-trade-soft">{t.p_house}</p></div>
  return <div className="ws-trade-form">
    {partner ? <div className="ws-trade-sides"><p><span>{sums.owes < 0 ? t.p_over : t.p_owes}</span><strong>{v(Math.abs(sums.owes))}</strong></p><p><span>{t.p_came}</span><strong>{numbered(sums.came)}</strong></p></div> : <p className="ws-trade-soft">{t.p_why}</p>}
    {partner ? <dl className="ws-trade-facts"><div><dt>{t.p_earned}</dt><dd>{v(sums.earned)}</dd></div><div><dt>{t.p_had}</dt><dd>{v(sums.had)}</dd></div></dl> : null}
    {write && sums.owes > 0 ? <div><Button onClick={ask}>{fill(t.p_ask, { sum: v(sums.owes) })}</Button></div> : null}
    {on ? <section><h3>{t.p_link}</h3>{route ? <><div className="ws-trade-link"><Input readOnly aria-label={t.p_link} value={href} onFocus={(event) => event.target.select()} /><Button variant="outline" onClick={copy}>{did ? <Check aria-hidden="true" /> : <ClipboardCopy aria-hidden="true" />}{did ? t.copied : t.copy}</Button></div><p className="ws-trade-soft">{route.off ? t.p_off_link : t.p_page}</p></> : owner ? <div><Button variant="outline" onClick={link}>{t.p_make}</Button></div> : <p className="ws-trade-soft">{t.p_owner}</p>}</section> : null}
    {sums.shares.length ? <section><h3>{t.p_orders}</h3><ul className="ws-trade-rows">{sums.shares.map(({ order, cents, waits, blind }) => <li key={order.id}><span><b>{order.number}</b><small>{waits ? t.p_waits : blind ? t.p_blind : onDay(order.at)}</small></span><span>{waits || blind ? '–' : v(cents)}</span></li>)}</ul></section> : null}
    {owner && write ? <form className="ws-trade-form" onSubmit={(event) => { event.preventDefault(); if (!bps) return; setBuyer(box, row, { partner: agreed(partner, bps) }); toast({ type: 'success', title: t.saved }) }}><Field label={t.p_part} {...(bps ? {} : { error: sentSays('part', house.lang) })}>{(part) => <Input {...part} inputMode="decimal" autoComplete="off" value={typed} onChange={(event) => setTyped(event.target.value)} />}</Field><div className="ws-trade-acts"><Button type="submit" variant={on ? 'outline' : 'default'} disabled={!bps || (on && bps === partner.bps)}>{on ? t.save : t.p_start}</Button>{on ? <Button type="button" variant="ghost" onClick={() => setBuyer(box, row, { partner: { ...partner, until: Date.now() } })}>{t.p_stop}</Button> : null}</div></form> : <p className="ws-trade-soft">{t.p_owner}</p>}
  </div>
}
