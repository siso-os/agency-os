// origin: a partner's screen, taken over as code and set on the box. One purchase, read in the drawer: whose goods, the things, what it comes to and
// what is still owed, said once and on top. A draft is priced here, changed in the form, moved to another supplier or taken in; one that is in is paid from here, put right
// with a reason, and says what was put right.
import { BankCard } from './bank-card.tsx'
import { useState } from 'react'
import { ArrowLeftRight, Check, FileText, PackageOpen, Pencil, Truck, X } from 'lucide-react'
import { Button, ConfirmDialog, SearchSelect, formatNumber, useToast } from '@siso-blocks/bos/ui'
import { ActionFoot, MoreMenu, Paper, Sums } from '@siso-blocks/bos/desk'
import { Face } from '@siso-blocks/bos'
import { useBox, useHouse } from '../base/box.ts'
import type { Buy } from '../base/model.ts'
import { go, to, words } from '../base/words.ts'
import { inBoxes, useBoxT } from '../stock/box-say.ts'
import { cancel, giveTo, receive } from './acts.ts'
import { sellersOf } from './find.ts'
import { Fixes, PutRight } from './fix.tsx'
import { Item, Items } from './item.tsx'
import { broughtBy } from './open.ts'
import { useW } from './open-say.ts'
import { Placed, SomeCame } from './some.tsx'
import { canAsk, owedOn, type Ask } from './owed.ts'
import { Asks, State } from './parts.tsx'
import { UnevenNote } from './uneven-note.tsx'
import type { Uneven } from './uneven.ts'
import { PayIt } from './pay.tsx'
import { usePricing } from './pricing.tsx'
import { useJump } from './jump.ts'
import { day, fill, sum, useT } from './say.ts'
import { costs, lineSum, sumOf } from './sums.ts'
import { Real, topRows } from './real.tsx'
import { useK } from './top-say.ts'
import { Papers } from '../proof/papers.tsx'
import { scanId } from '../store/against.ts'
import { knownSays, unpriced } from '../proof/known.ts'
import { dayKey } from '../fields/values.ts'
import { ScanIt } from '../store/scan-it.tsx'
import type { Back } from './back.ts'
import { BothSides } from '../trade/order.tsx'
import type { May } from './use.ts'
import { wrongWords } from './wrong.ts'

const useCreditT = words({ rebate: 'Rebate', volume_bonus: 'Volume bonus', credit_note: 'Credit note', allowance: 'Allowance', return: 'Return credit' }, { rebate: 'Chiết khấu NCC', volume_bonus: 'Thưởng doanh số', credit_note: 'Ghi có NCC', allowance: 'Giảm trừ NCC', return: 'Ghi có trả hàng' })
export function One({ buy, uneven, asks, backs, today, may }: { buy: Buy; /** Its balance is not what its entries come to. */ uneven?: Uneven; asks?: readonly Ask[]; backs?: readonly Back[]; today: string; may: May }) {
  const box = useBox(), t = useT(), ct = useCreditT(), b = useBoxT(), k = useK(), w = useW(), house = useHouse(), { toast } = useToast(), own = buy.currency === house.currency, say = (n: number) => sum(n, buy.currency, own)
  const [open, setOpen] = useState<'fix' | 'who' | 'pay' | 'some' | 'placed' | null>(null), [asking, setAsking] = useState(false), [wrong, setWrong] = useState(''), draft = buy.state === 'draft', isIn = buy.state === 'in', pricing = usePricing(buy, draft && may.money && may.write)
  const close = () => setOpen(null), jumps = useJump(), jump = draft && may.money && may.write ? jumps(box, box.me, pricing.typed) : undefined
  if (open === 'fix' && isIn) return <PutRight buy={buy} onClose={close} />
  if (open === 'who' && draft) return <Whose buy={buy} onClose={close} />
  if (open === 'some' && draft) return <SomeCame buy={buy} onClose={close} />
  if (open === 'placed' && draft) return <Placed buy={buy} onClose={close} />
  const whole = buy.rest ? box.one('buy', buy.rest) : undefined, brought = draft ? broughtBy(box.all('buy'), buy) : undefined
  const owed = owedOn(buy, asks, today, backs), blank = buy.state === 'off' ? 0 : unpriced(buy), left = may.owed && isIn ? owed.owes : 0
  if (open === 'pay' && isIn) return <PayIt buy={buy} owed={owed} onClose={close} />
  const take = () => {
    if (!pricing.keep()) return
    const stops = receive(box, buy.id); setWrong(stops ? wrongWords(t, stops) : ''); if (!stops) toast({ type: 'success', title: fill(t.received, { n: buy.number }) })
  }
  const stop = () => { setAsking(false); const stops = cancel(box, buy.id); setWrong(stops ? wrongWords(t, stops) : ''); if (!stops) toast({ type: 'success', title: fill(t.cancelled, { n: buy.number }) }) }
  const each = may.money && isIn ? costs(buy) : [], canPay = may.pay && canAsk(owed) && !uneven, says = wrong || pricing.wrong, why = [...buy.steps].reverse().find((one) => one.why)?.why, order = buy.order ? box.one('order', buy.order) : undefined, /** Its goods are here, and somebody waits for them. */ onward = isIn && order?.state === 'confirmed'
  const more = [
    draft && may.write && { id: 'edit', label: t.edit, icon: <Pencil aria-hidden="true" />, onSelect: () => go('buying', buy.id, 'edit') },
    draft && may.write && buy.lines.length > 0 && { id: 'some', label: w.some, icon: <PackageOpen aria-hidden="true" />, onSelect: () => { if (pricing.keep()) setOpen('some') } },
    draft && buy.lines.length > 0 && { id: 'paper', label: w.paper, icon: <FileText aria-hidden="true" />, onSelect: () => { if (pricing.keep()) go('print', 'buy', buy.id) } },
    draft && may.write && { id: 'placed', label: buy.placed ? w.again : w.place, icon: <Truck aria-hidden="true" />, onSelect: () => setOpen('placed') },
    draft && may.write && { id: 'who', label: t.change, icon: <ArrowLeftRight aria-hidden="true" />, onSelect: () => setOpen('who') },
    may.write && buy.state !== 'off' && { id: 'off', label: t.cancel, icon: <X aria-hidden="true" />, separated: true, onSelect: () => setAsking(true) },
  ]
  return (
    <Paper>
      <header className="ws-buy-head"><Face name={buy.who || '?'} size={48} /><div><h3>{buy.who || t.noSupplier}</h3><p translate="no" className="notranslate">{buy.number} · {[fill(draft ? t.wroteOn : t.inOn, { d: day(buy.day) }), buy.bill ? fill(t.theirs, { n: buy.bill }) : ''].filter(Boolean).join(' · ')}</p>{draft && buy.placed ? <p>{[fill(w.ordered, { d: day(dayKey(buy.placed.at)) }), buy.placed.for ? fill(w.expects, { d: day(buy.placed.for) }) : ''].filter(Boolean).join(' · ')}</p> : null}{whole ? <p><a translate="no" className="notranslate" href={to('buying', whole.id)}>{fill(w.restOf, { n: whole.number })}</a></p> : null}{order ? <p><a href={to('orders', order.id)}>{t.forOrder} <span translate="no" className="notranslate">{order.number}</span>{order.who ? `, ${order.who}` : ''}</a></p> : null}</div>{isIn ? null : <State buy={buy} />}</header>
      {may.money && !pricing.boxes ? <div className="ws-buy-fig"><strong>{blank ? knownSays({ cents: left || owed.all, missing: blank }, buy.currency, house.lang, own).text : say(left || owed.all)}</strong><p>{!isIn || !may.owed ? t.total : left ? t.owed : blank ? t.total : t.paidAll}{blank ? <span className="text-warn"> · {fill(t.missing, { n: blank })}</span> : null}{left && buy.due ? <span data-late={owed.late || undefined}> · {fill(t.dueOn, { d: day(buy.due) })}{owed.late ? `, ${owed.late === 1 ? t.lateOne : fill(t.late, { n: owed.late })}` : ''}</span> : null}</p>{owed.asks.length ? <p><Asks asks={owed.asks} /></p> : null}</div> : null}
      {may.owed && uneven ? <UnevenNote all={[{ number: buy.number, uneven }]} /> : null}
      {buy.from && <BankCard seller={buy.from} />}
      {may.owed && isIn ? <BothSides seller={buy.from} className="ws-buy-note" /> : null}
      {buy.note || why ? <p className="ws-buy-note">{[buy.note, why].filter(Boolean).join('\n')}</p> : null}
      {brought ? <p className="ws-buy-note text-warn">{fill(w.brought, { n: brought.number, d: day(brought.day) })}</p> : null}
      {pricing.boxes ?? (
        <Items label={t.lines}>
          {buy.lines.map((line, n) => {
            const priced = may.money && line.price !== undefined, noCost = may.money && line.price === undefined, total = priced ? lineSum(line) ?? 0 : 0, less = priced ? Math.round(line.count * line.price!) - total : 0
            return <Item key={line.id} line={line} says={[priced ? `${formatNumber(line.count)} × ${say(line.price!)}` : noCost ? t.noPrice : '', inBoxes(b, line)].filter(Boolean).join(' · ')} value={priced ? say(total) : `× ${formatNumber(line.count)}`}
              more={[less > 0 ? fill(t.less, { v: say(less) }) : '', each[n] !== undefined && each[n] !== line.price ? fill(t.cost, { v: say(each[n]!) }) : ''].filter(Boolean).join(' · ')} />
          })}
        </Items>
      )}
      {!pricing.boxes && may.money && (buy.extra || buy.off || buy.vat || owed.backs.length || owed.credits.length || (owed.paid && owed.owes)) ? <Sums className="ws-buy-sums" rows={[
        { id: 'goods', label: t.goods, value: say(sumOf(buy).goods) }, ...topRows(k, buy, t.extra, say), buy.off ? { id: 'off', label: t.allOff, value: say(-buy.off) } : null, buy.vat ? { id: 'vat', label: t.vat, value: say(buy.vat) } : null,
        ...owed.backs.map((one, n) => ({ id: `back${n}`, label: `${t.sentBack}, ${one.number}`, value: say(-one.cents) })),
        ...owed.credits.map((one, n) => ({ id: `credit${n}`, label: `${ct[one.kind]}, ${one.creditNumber}`, value: say(-one.cents) })),
        owed.spare ? { id: 'spare', label: t.spare, value: say(owed.spare) } : null,
        owed.paid && owed.owes ? { id: 'paid', label: t.paid, value: say(-owed.paid) } : null,
      ]} /> : null}
      {isIn && may.money && !blank ? <Real buy={buy} say={say} /> : null}
      {buy.fixes?.length ? <Fixes buy={buy} money={may.money} /> : null}
      {may.money && buy.state !== 'off' && !pricing.boxes ? <Papers on={{ of: 'buy', id: buy.id }} sum={owed.all || undefined} currency={buy.currency} /> : null}
      {more.some(Boolean) || canPay || onward ? (
        <ActionFoot stick label={pricing.boxes ? t.grand : undefined} value={pricing.boxes ? <span>{pricing.total === null ? '—' : say(pricing.total)}</span> : undefined}
          note={says ? <span className="text-crit" role="alert">{says}</span> : pricing.missing ? <span className="text-warn">{fill(t.missing, { n: pricing.missing })}</span> : jump ? <span className="text-warn" role="status">{jump.says} {jump.check}</span> : canPay && !buy.bill && !buy.papers?.length ? t.noPaper : undefined}>
          <MoreMenu label={t.more} items={more} />
          {pricing.boxes ? <Button variant="outline" disabled={!pricing.changed} onClick={() => { if (pricing.keep()) toast({ type: 'success', title: fill(t.saved, { n: buy.number }) }) }}>{t.savePrices}</Button> : null}
          {draft && may.write ? <ScanIt id={scanId('buy', buy)} /> : null}
          {draft && may.write ? <Button onClick={take}><Check aria-hidden="true" />{t.receive}</Button> : null}
          {isIn && may.write && may.money ? <Button variant="outline" onClick={() => setOpen('fix')}><Pencil aria-hidden="true" />{t.edit}</Button> : null}
          {canPay ? <Button onClick={() => setOpen('pay')}>{t.pay}</Button> : onward ? <Button onClick={() => go('orders', order!.id)}>{t.toOrder}</Button> : null}
        </ActionFoot>
      ) : null}
      <ConfirmDialog open={asking} onOpenChange={setAsking} variant="danger" title={fill(t.cancelAsk, { n: buy.number })} description={draft ? t.cancelDraft : t.cancelIn} cancelLabel={t.keep} confirmLabel={t.cancel} onConfirm={stop} />
    </Paper>
  )
}
/** Another supplier for a draft: one search and one press. */
function Whose({ buy, onClose }: { buy: Buy; onClose: () => void }) {
  const box = useBox(), t = useT(), { toast } = useToast(), [from, setFrom] = useState<string | null>(null), sellers = sellersOf(box).filter((one) => one.id !== buy.from), who = sellers.find((one) => one.id === from)
  return (
    <section aria-label={t.change} className="ws-buy-form">
      <h3 className="ws-buy-h">{t.change}</h3>
      <SearchSelect label={t.supplier} placeholder={t.supplierHint} emptyMessage={t.supplierNone} value={from} onValueChange={setFrom} options={sellers.map((one) => ({ value: one.id, label: one.name }))} />
      <ActionFoot stick><Button variant="ghost" onClick={onClose}>{t.stop}</Button><Button disabled={!who} onClick={() => { if (!who) return; giveTo(box, buy.id, who.id, who.name); toast({ type: 'success', title: fill(t.changeTo, { n: who.name }) }); onClose() }}>{t.change}</Button></ActionFoot>
    </section>
  )
}
