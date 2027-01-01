// origin: siso build. Where money goes: the account of whoever is paid, on the bill that is paid to it, and by itself with all that stood there before. And
// ours, which stands on every invoice. A changed one asks for a second person first.
import { useState } from 'react'
import { ArrowLeft, Check, Landmark, ShieldAlert } from 'lucide-react'
import { Button, Field, Input, useToast } from '@siso-blocks/bos/ui'
import { vnBankBin } from '@siso-blocks/bos'
import { ActionFoot } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse, useMe, useOne, usePeople } from '../base/box.ts'
import type { Payee, PayTo } from '../base/model.ts'
import { NotHere } from '../base/nothing.tsx'
import { Head } from '../base/parts.tsx'
import { to } from '../base/words.ts'
import { isOwner } from '../base/line.ts'
import { limitsOf, raises } from '../roles/rights.ts'
import { accountIs, asWritten, hearsOf, holderName, inFours, isChanged, isNewTo, lookedAt, maySee, newSays, setAccount } from './payee.ts'
import { put, useT } from './say.ts'
import { sinceOf } from './words.ts'
import { useT as useLogin } from '../logins/say.ts'
import { Locked } from '../logins/sure.tsx'
import './proof.css'

/** Whoever sees the books sees where money goes, and may write it down. */
export function useBooks(): boolean { const box = useBox(), me = useMe(); useAll('role'); return isOwner(me) || raises(limitsOf(box, me), me, 'payee') }
function Number_({ one }: { one: Pick<PayTo, 'holder' | 'number' | 'bank'> }) { return <><b className="tabular-nums">{inFours(one.number)}</b><small>{[one.holder, one.bank].filter(Boolean).join(' · ')}</small></> }

/** On a bill: which account it goes to, whether that one is new, and whether somebody has looked at it. */
export function PaidTo(of: { id: string; of: Payee['of']; name: string }) { const lock = useLogin(); return useBooks() ? <Locked title={lock.payTo} small={lock.accountShow}><PaidThere {...of} /></Locked> : null }
function PaidThere({ id, of, name }: { id: string; of: Payee['of']; name: string }) {
  const box = useBox(), t = useT(), house = useHouse(), payee = useOne('payee', id), books = useBooks(), [edits, setEdits] = useState(false), last = payee?.accounts.at(-1), fresh = (useAll('bill'), useAll('buy'), isNewTo(box, id)), waits = !!last && isChanged(payee) && !last.seen
  if (!books) return null
  return (
    <section className="ws-proof-to" data-waits={waits || undefined} aria-label={t.payTo}>
      <div className="ws-proof-acc"><Landmark aria-hidden="true" /><span>{last ? <Number_ one={last} /> : <><b>{t.payTo}</b><small>{t.noAccount}</small></>}</span>{edits ? null : <button type="button" className="ws-quiet" onClick={() => setEdits(true)}>{last ? t.change : t.setAccount}</button>}{payee && isChanged(payee) ? <a className="ws-quiet" href={to('money', 'payee', id)}>{t.before}</a> : null}</div>
      {fresh ? <p className="ws-proof-new" data-tone={waits ? 'crit' : 'warn'}><ShieldAlert aria-hidden="true" /><span><b>{newSays(fresh, house.zone, house.lang)}</b>{waits ? ` · ${t.waits}. ${t.waitsLine}` : ''}</span></p> : null}
      {payee && maySee(box, payee, box.me) ? <Button variant="outline" onClick={() => lookedAt(box, id)}><Check aria-hidden="true" />{t.right}</Button> : null}
      {edits ? <Edit id={id} of={of} name={name} had={last} onDone={() => setEdits(false)} /> : null}
    </section>
  )
}
function Edit({ id, of, name, had, onDone }: { id: string; of: Payee['of']; name: string; had?: PayTo; onDone: () => void }) {
  const box = useBox(), t = useT(), { toast } = useToast(), [holder, setHolder] = useState(had?.holder ?? name), [number, setNumber] = useState(''), [bank, setBank] = useState(had?.bank ?? ''), [why, setWhy] = useState('')
  const save = () => { const said = setAccount(box, id, of, { holder, number, bank, why }); if (typeof said === 'string') { toast({ type: 'error', title: { number: t.wrongNumber, same: t.sameNumber, why: t.needWhy }[said] }); return } toast({ type: 'success', title: had && hearsOf(box, box.me).length ? t.told : t.saved }); onDone() }
  return (
    <form className="ws-proof-form" onSubmit={(event) => { event.preventDefault(); save() }}>
      <Field label={t.holder}>{(props) => <Input {...props} value={holder} autoComplete="off" onChange={(event) => setHolder(event.target.value)} />}</Field>
      <Field label={t.number}>{(props) => <Input {...props} value={number} autoFocus autoComplete="off" onChange={(event) => setNumber(event.target.value)} />}</Field>
      <Field label={t.bankName}>{(props) => <Input {...props} value={bank} autoComplete="off" onChange={(event) => setBank(event.target.value)} />}</Field>
      {had ? <Field label={t.changeWhy}>{(props) => <Input {...props} value={why} placeholder={t.changeHint} autoComplete="off" onChange={(event) => setWhy(event.target.value)} />}</Field> : null}
      <footer><Button type="submit" disabled={!accountIs({ holder, number }) || (!!had && !why.trim())}>{t.save}</Button><Button variant="ghost" onClick={onDone}>{t.cancel}</Button></footer>
    </form>
  )
}
/** Every account of one, the newest first: who wrote it down, how they knew, and who looked at it. */
export function PayeePage({ id }: { id: string }) {
  const box = useBox(), t = useT(), house = useHouse(), payee = useOne('payee', id), people = usePeople(), books = useBooks()
  if (!payee || !books) return <NotHere title={t.noAccount} why={!books ? 'locked' : 'gone'} back={['money']} backLabel={t.toMoney} />
  const who = holderName(box, id, payee.of) || payee.accounts.at(-1)!.holder, name = (one: string) => people.get(one)?.name ?? '', at = (one: number) => put(t.since, { d: sinceOf(one, house.zone, house.lang) })
  return (
    <div className="ws-sheet ws-proof-page">
      <a data-up="" className="ws-quiet" href={to('money')}><ArrowLeft aria-hidden="true" />{t.toMoney}</a>
      <Head title={put(t.accountOf, { who })} />
      <PaidTo id={id} of={payee.of} name={who} />
      <ol>{[...payee.accounts].reverse().map((one, n) => <li key={one.id} data-old={n > 0 || undefined}><Number_ one={one} /><small>{[name(one.by), at(one.at), one.why].filter(Boolean).join(' · ')}</small>{one.seen ? <small>{put(t.seen, { who: name(one.seen.by) })} · {at(one.seen.at)}</small> : null}</li>)}</ol>
    </div>
  )
}
/** Ours, on an invoice that is being written: asked once, and then a line with a way to change it. */
export function OurAccount() {
  const box = useBox(), t = useT(), house = useHouse(), me = useMe(), said = house.payto, own = said && said !== 'cash' ? said : undefined, [edits, setEdits] = useState(false), [holder, setHolder] = useState(own?.holder ?? house.name), [number, setNumber] = useState(own?.number ?? ''), [bank, setBank] = useState(own?.bank ?? '')
  const savedUnknown = house.currency === 'VND' && !!own?.bank?.trim() && !vnBankBin(own.bank)
  if (!isOwner(me)) return said ? null : <p className="ws-proof-ours" role="status"><b>{t.ours}</b><small>{t.oursLine}</small></p>
  if (said && !edits) return <p className="ws-proof-ours"><small>{own ? `${t.oursIs} ${inFours(own.number)}` : t.handIs}</small><button type="button" className="ws-quiet" onClick={() => setEdits(true)}>{t.edit}</button>{savedUnknown ? <small className="ws-proof-new" data-tone="warn" role="status">{t.unknownBank}</small> : null}</p>
  const save = () => { const cleanBank = bank.trim(); const resolved = cleanBank ? (vnBankBin(cleanBank) ?? cleanBank) : undefined; box.patch('house', 'house', { payto: { holder: holder.trim(), number: asWritten(number), ...(resolved ? { bank: resolved } : {}) } }); setEdits(false) }
  const unknownBank = house.currency === 'VND' && !!bank.trim() && !vnBankBin(bank)
  return (
    <form className="ws-proof-ours ws-proof-form" onSubmit={(event) => { event.preventDefault(); save() }}>
      <p><b>{t.ours}</b><small>{t.oursLine}</small></p>
      <Field label={t.holder}>{(props) => <Input {...props} value={holder} onChange={(event) => setHolder(event.target.value)} />}</Field>
      <Field label={t.number}>{(props) => <Input {...props} value={number} autoComplete="off" onChange={(event) => setNumber(event.target.value)} />}</Field>
      <Field label={t.bankName}>{(props) => <Input {...props} value={bank} onChange={(event) => setBank(event.target.value)} />}</Field>
      {unknownBank ? <p className="ws-proof-new" data-tone="warn" role="status">{t.unknownBank}</p> : null}
      <ActionFoot><Button type="submit" variant="outline" disabled={!accountIs({ holder, number })}>{t.save}</Button><Button variant="ghost" onClick={() => { box.patch('house', 'house', { payto: 'cash' }); setEdits(false) }}>{t.byHand}</Button></ActionFoot>
    </form>
  )
}
