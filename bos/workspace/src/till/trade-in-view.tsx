// origin: siso build. An old one taken in as part of the payment: on the order what came, what it takes off and how it comes off again, at the till the
// list to pick from. The server judges each; what is said to be done is written down there.
import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { PackageCheck, PackagePlus, Undo2 } from 'lucide-react'
import { Drawer } from '@siso-blocks/bos/desk'
import { Button, Field, Input, Select } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import { newId, type Order } from '../base/model.ts'
import { inLine } from '../base/use-door.ts'
import { to, when } from '../base/words.ts'
import { Amount } from './fold.tsx'
import type { TradeIn } from './kinds.ts'
import { kindOfOld, mayTakeIn, NOTHING, oldDoes, oldLeaves, oldList, OTHER, oldWords, type OldOne } from './old-one.ts'
import { exact, fill } from './said.ts'
import { isTaken, takenIn, tradeInCatalogOf } from './trade-in.ts'
import { tradeWords, useTradeT } from './trade-in-say.ts'
import { useOld } from './use-old.ts'
import './pos.css'
import './trade-in.css'

/** On the order: everything handed in for it, and the way to take in another while something is left to pay. */
export function TakenIn({ order, closeLabel, menu }: { order: Order; closeLabel: string; menu?: { open: boolean; close: () => void } | undefined }) {
  const box = useBox(), t = useTradeT(), [open, setOpen] = useState(false), all = takenIn(box, order.id), may = mayTakeIn(box, order); useAll('tradeIn'); useAll('payment'); useAll('drawer'); useHouse()
  if (!all.length && !may) return null
  const shown = menu ? menu.open && may : open, close = menu?.close ?? (() => setOpen(false))
  return <div className="ws-trin">
    {all.length ? <><h3>{t.title}</h3><ul>{all.map((one) => <Taken key={one.id} one={one} order={order} />)}</ul></> : null}
    {may && !menu ? <Button size="sm" variant="outline" onClick={() => setOpen(true)}><PackagePlus aria-hidden="true" />{t.open}</Button> : null}
    <Drawer open={shown} onClose={close} title={t.open} closeLabel={closeLabel}>{shown ? <TakeIn order={order} onDone={close} /> : null}</Drawer>
  </div>
}

function Taken({ one, order }: { one: TradeIn; order: Order }) {
  const box = useBox(), t = useTradeT(), { busy, wrong, setWrong, say } = useOld(), [off, setOff] = useState(false), [why, setWhy] = useState(''), may = oldDoes(box, one, order)
  const take = async (event: FormEvent) => { event.preventDefault(); if (await say({ action: 'undo', id: one.id, why }, one.payment ? t.offDone : t.offPromise)) { setOff(false); setWhy('') } }
  return <li data-off={!isTaken(one) || undefined}>
    <div><b>{one.description}</b><strong>{one.state === 'received' ? '−' : ''}{exact(one.cents, one.currency)}</strong></div>
    <small>{inLine(t[one.state], when(one.undone?.at ?? one.returnedAt ?? one.receivedAt ?? one.at), one.state === 'waiting' && one.pickupAddress, one.undone?.why)}</small>
    {off ? <form onSubmit={(event) => void take(event)}><Field label={t.offWhy} help={t.offWhyHint} {...(wrong ? { error: wrong } : {})}>{(part) => <Input {...part} autoFocus autoComplete="off" maxLength={500} value={why} onChange={(event) => { setWhy(event.target.value); setWrong('') }} />}</Field>
      <div><Button size="sm" type="submit" variant="destructive" disabled={busy || why.trim().length < 3}>{t.off}</Button><Button size="sm" variant="ghost" onClick={() => { setOff(false); setWrong('') }}>{t.keep}</Button></div></form>
      : <>{wrong ? <p role="alert">{wrong}</p> : null}<div>
        {may.here ? <Button size="sm" variant="outline" disabled={busy} onClick={() => void say({ action: 'receive', id: one.id }, t.hereDone)}><PackageCheck aria-hidden="true" />{t.here}</Button> : null}
        {may.back ? <Button size="sm" variant="outline" disabled={busy} onClick={() => void say({ action: 'return', id: one.id }, t.backDone)}><Undo2 aria-hidden="true" />{t.back}</Button> : null}
        {may.off ? <Button size="sm" variant="ghost" onClick={() => setOff(true)}>{t.off}</Button> : null}
      </div></>}
  </li>
}

/** The list, its state and what it is worth. Whoever is no owner takes the sum as it is listed: the book holds them to it. */
export function OldFields({ value, currency, onValue }: { value: OldOne; currency: string; onValue: (next: OldOne) => void }) {
  const box = useBox(), t = useTradeT(), owner = isOwner(useMe()), at = useId(), list = oldList(box, currency), kind = kindOfOld(value, list), free = !list.length || value.kind === OTHER; useHouse()
  const row = (id: string, label: string, field: ReactNode) => <div className="ws-pos-field"><label htmlFor={at + id}>{label}</label>{field}</div>
  return <>
    {list.length ? row('kind', t.what, <Select id={at + 'kind'} className="ws-box" value={value.kind} onChange={(event) => onValue(event.target.value ? { kind: event.target.value, what: value.what, worth: kindOfOld({ ...value, kind: event.target.value }, list)?.cents ?? 0 } : NOTHING)}>
      <option value="">{t.pick}</option>{list.map((one) => <option key={one.id} value={one.id}>{one.name} · {exact(one.cents, currency)}</option>)}{owner ? <option value={OTHER}>{t.other}</option> : null}</Select>) : null}
    {kind || free ? <div className="ws-pos-fields ws-trin-fields">
      {row('what', kind ? t.state : t.name, <Input id={at + 'what'} autoComplete="off" maxLength={200} placeholder={kind ? t.stateHint : t.nameHint} value={value.what} onChange={(event) => onValue({ ...value, what: event.target.value })} />)}
      {owner || free ? <Amount key={value.kind} label={t.worth} value={value.worth} currency={currency} empty onValue={(worth) => onValue({ ...value, worth })} /> : <p className="ws-trin-worth">{fill(t.worthIs, { sum: exact(value.worth, currency) })}</p>}
    </div> : null}
  </>
}

function TakeIn({ order, onDone }: { order: Order; onDone: () => void }) {
  const box = useBox(), t = useTradeT(), house = useHouse(), owner = isOwner(useMe()), { busy, wrong, setWrong, say } = useOld(), [id] = useState(newId), [old, setOld] = useState(NOTHING), [fetch, setFetch] = useState(false), [place, setPlace] = useState('')
  const list = tradeInCatalogOf(box), kind = kindOfOld(old, list), sum = (n: number) => exact(n, order.currency), { now, after, coming, over } = oldLeaves(box, order, old.worth), what = oldWords(old, list), says = wrong || (over ? tradeWords(house.lang).exceeds : '')
  const send = async (event: FormEvent) => { event.preventDefault(); if (await say({ action: 'record', id, order: order.id, ...(kind ? { kindId: kind.id } : {}), cents: old.worth, description: what, ...(fetch && place.trim() ? { pickupAddress: place.trim() } : {}), atCounter: !fetch }, fetch ? t.doneLater : t.done)) onDone() }
  return <form className="ws-pos-form ws-trin-form" onSubmit={(event) => void send(event)}>
    <OldFields value={old} currency={order.currency} onValue={(next) => { setOld(next); setWrong('') }} />
    <label className="ws-ord-tick"><input type="checkbox" checked={fetch} onChange={(event) => setFetch(event.target.checked)} />{t.fetch}</label>
    {fetch ? <><p>{t.fetchWhy}</p><Field label={t.address} help={t.addressHint}>{(part) => <Input {...part} autoComplete="off" maxLength={300} value={place} onChange={(event) => setPlace(event.target.value)} />}</Field></> : null}
    <div className="ws-trin-left" aria-live="polite">{coming ? <p><span>{t.coming}</span>−{sum(coming)}</p> : null}<p><span>{fetch ? t.leftLater : t.left}</span>{old.worth ? <s>{sum(now)}</s> : null}<strong data-over={over || undefined}>{sum(after)}</strong></p></div>
    {says ? <p role="alert">{says}</p> : null}
    <div className="ws-ord-bfs-actions"><Button type="submit" disabled={busy || !what || !old.worth || over}>{t.act}</Button></div>
    {owner && !list.length ? <a className="ws-quiet" href={to('till', 'setup')}>{t.toList}</a> : null}
  </form>
}
