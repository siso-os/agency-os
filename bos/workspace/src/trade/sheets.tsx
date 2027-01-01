// origin: siso build. The sheets beside a customer who buys all year: their terms, their addresses, their own page, and what is set off.
import { useState, type FormEvent } from 'react'
import { Check, ClipboardCopy, Plus, Trash2 } from 'lucide-react'
import { ActionFoot, Drawer, SearchSelect } from '@siso-blocks/bos/desk'
import { Button, Field, Input, SegmentedControl, Switch, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, useMe, usePeople } from '../base/box.ts'
import { go, to, when } from '../base/words.ts'
import type { BuyerPlace, PlaceKind } from '../base/model.ts'
import { pagesOf } from '../customers/join.ts'
import { sellersOf } from '../buying/find.ts'
import { cents } from '../money/sums.ts'
import { isOwner } from '../base/line.ts'
import { dayKey } from '../fields/values.ts'
import { exact, numbered } from '../till/said.ts'
import { Agreement } from './agreement.tsx'
import { useFirmT } from './firm-say.ts'
import { FirmForm, Kind, Partner, People, SentBy } from './firm.tsx'
import { Look } from './look.tsx'
import { answer, answerersOf, isTakenBack, mayAnswer, mayTakeBack, mostOf, offsetSays, papersOf, propose, sidesOf, takeBack, type Paper, undo, type No } from './offset.ts'
import type { At } from './part.tsx'
import { accordFor, buyerOf, daysField, groupsIn } from './price.ts'
import { fill, useT } from './say.ts'
import { newPlace, setBuyer, setDays, sharesWay, wholeOf } from './set.ts'
import { useLatch } from './use.ts'
import { WaitNote } from '../yes/door.ts'

const KINDS: PlaceKind[] = ['shop', 'store', 'site', 'office', 'home']
export function Sheets({ row, name, at, write }: { row: string; name: string; at?: At; write: boolean }) {
  const t = useT(), f = useFirmT(), back = () => go('customers', row), [last, setLast] = useState(at); if (at && at !== last) setLast(at)
  const title = last ? { terms: t.terms, agreement: t.accord, places: t.places, page: t.page, setoff: t.offset, look: name, kind: f.who, people: f.people, sent: f.sent, partner: f.partner, firm: f.firm }[last] : ''
  return <Drawer open={!!at} onClose={back} title={title} closeLabel={t.close}>{last === 'terms' ? <Terms key={row} row={row} write={write} onDone={back} /> : last === 'places' ? <Places key={row} row={row} write={write} onDone={back} /> : last === 'page' ? <Page key={row} row={row} write={write} /> : last === 'setoff' ? <SetOff key={row} row={row} name={name} write={write} /> : last === 'agreement' ? <Agreement key={row} row={row} name={name} write={write} /> : last === 'look' ? <Look key={row} row={row} /> : last === 'kind' ? <Kind key={row} row={row} write={write} onDone={back} /> : last === 'people' ? <People key={row} row={row} write={write} onDone={back} /> : last === 'sent' ? <SentBy key={row} row={row} write={write} onDone={back} /> : last === 'partner' ? <Partner key={row} row={row} name={name} write={write} /> : last === 'firm' ? <FirmForm key={row} row={row} onDone={back} /> : null}</Drawer>
}

function Terms({ row, write, onDone }: { row: string; write: boolean; onDone: () => void }) {
  const box = useBox(), t = useT(), { toast } = useToast(), owner = isOwner(useMe()), had = buyerOf(box, row), one = box.one('row', row), field = daysField(box.one('table', one?.table)), was = field && typeof one?.values[field.id] === 'number' ? String(one.values[field.id]) : '', accord = accordFor(box, row)
  const [group, setGroup] = useState(had?.group ?? ''), [days, setDays_] = useState(was), [seller, setSeller] = useState(had?.seller ?? ''), [wrong, setWrong] = useState(false), groups = groupsIn(box), sellers = sellersOf(box)
  const save = (event: FormEvent) => {
    event.preventDefault(); const n = wholeOf(days); if (days.trim() && n === undefined) return setWrong(true)
    box.together(() => { setBuyer(box, row, { ...(owner && group !== (had?.group ?? '') ? { group: group || undefined } : {}), ...(seller !== (had?.seller ?? '') ? { seller: seller || undefined } : {}) }); if (days.trim() !== was) setDays(box, row, n, t.own) })
    toast({ type: 'success', title: t.saved }); onDone()
  }
  return (
    <form className="ws-trade-form" onSubmit={save}>
      <SearchSelect label={t.group} description={owner ? undefined : t.groupOwner} disabled={!owner || !write} value={group || 'none'} onValueChange={(id) => setGroup(id && id !== 'none' ? id : '')} options={[{ value: 'none', label: t.groupNone }, ...groups.map((each) => ({ value: each.id, label: each.name, hint: Number(each.less) ? `−${each.less}%` : '' }))]} />
      <Field label={t.own} help={accord?.days === undefined ? t.ownWhy : fill(t.ownAccord, { n: numbered(accord.days) })} {...(wrong ? { error: t.needRight } : {})}>{(part) => <Input {...part} inputMode="numeric" autoComplete="off" placeholder={t.ownHint} disabled={!write} value={days} onChange={(event) => { setDays_(event.target.value); setWrong(false) }} />}</Field>
      {sellers.length ? <SearchSelect label={t.seller} description={t.sellerWhy} placeholder={t.sellerHint} emptyMessage={t.sellerNone} disabled={!write} value={seller || null} onValueChange={(id) => setSeller(id ?? '')} options={sellers.map((each) => ({ value: each.id, label: each.name }))} /> : null}
      {had ? <p className="ws-trade-soft">{t.code} <b>{had.code}</b>. {t.codeWhy}</p> : null}
      {write ? <ActionFoot stick><Button type="submit">{t.save}</Button></ActionFoot> : null}
    </form>
  )
}

function Places({ row, write, onDone }: { row: string; write: boolean; onDone: () => void }) {
  const box = useBox(), t = useT(), { toast } = useToast(), [all, setAll] = useState<BuyerPlace[]>(() => { const had = buyerOf(box, row)?.places ?? []; return had.length || !write ? had : [newPlace()] }), [wrong, setWrong] = useState(false)
  const set = (id: string, part: Partial<BuyerPlace>) => { setAll((was) => was.map((one) => (one.id === id ? { ...one, ...part } : one))); setWrong(false) }
  const save = (event: FormEvent) => {
    event.preventDefault(); const kept = all.filter((one) => [one.name, one.place, one.who, one.phone].some((said) => said?.trim())).map(({ id, kind, name, place, who, phone }): BuyerPlace => ({ id, kind, name: name.trim(), place: place.trim(), ...(who?.trim() ? { who: who.trim() } : {}), ...(phone?.trim() ? { phone: phone.trim() } : {}) }))
    if (kept.some((one) => !one.name || !one.place)) return setWrong(true)
    setBuyer(box, row, { places: kept.length ? kept : undefined }); toast({ type: 'success', title: t.saved }); onDone()
  }
  const input = (one: BuyerPlace, key: 'name' | 'place' | 'who' | 'phone', label: string) => <Field label={label}>{(part) => <Input {...part} autoComplete="off" inputMode={key === 'phone' ? 'tel' : 'text'} disabled={!write} value={one[key] ?? ''} onChange={(event) => set(one.id, { [key]: event.target.value })} />}</Field>
  return (
    <form className="ws-trade-form" onSubmit={save}>
      {all.length ? null : <p className="ws-trade-soft">{t.placesNone}</p>}
      {all.map((one) => <fieldset key={one.id}><legend>{one.name || t.placeAdd}</legend>
        <SegmentedControl label={t.kind} value={one.kind} onValueChange={(kind) => { if (write) set(one.id, { kind: kind as PlaceKind }) }} options={KINDS.map((kind) => ({ value: kind, label: t[`k_${kind}`] }))} />
        {input(one, 'name', t.placeName)}{input(one, 'place', t.placeAt)}<div className="ws-trade-pair">{input(one, 'who', t.placeWho)}{input(one, 'phone', t.placePhone)}</div>
        {write ? <Button type="button" size="sm" variant="ghost" onClick={() => setAll((was) => was.filter((each) => each.id !== one.id))}><Trash2 aria-hidden="true" />{t.drop}</Button> : null}</fieldset>)}
      {wrong ? <p role="alert" className="ws-trade-wrong">{t.placeNeed}</p> : null}
      {write ? <><Button type="button" variant="outline" onClick={() => setAll((was) => [...was, newPlace()])}><Plus aria-hidden="true" />{t.placeAdd}</Button><ActionFoot stick><Button type="submit">{t.save}</Button></ActionFoot></> : null}
    </form>
  )
}

function Page({ row, write }: { row: string; write: boolean }) {
  const box = useBox(), t = useT(), { toast } = useToast(), buyer = useAll('buyer').find((one) => one.id === row), on = !!buyer?.page, { source } = box, latch = useLatch(on ? source.trade : undefined, row), [copied, setCopied] = useState(false), shares = on ? sharesWay(box, row) : undefined
  const copy = async () => { try { await navigator.clipboard.writeText(latch.made!.link); setCopied(true) } catch { setCopied(false) } }
  return (
    <div className="ws-trade-form">
      <p className="ws-trade-soft">{t.pageWhy}</p>
      <Switch label={t.pageSwitch} checked={on} disabled={!write} onCheckedChange={(open) => { setBuyer(box, row, { page: open || undefined }) }} />
      {shares ? <p className="ws-trade-note" role="status">{shares === 'none' ? t.pageNoWay : t.pageShared}</p> : null}
      <Button variant="outline" onClick={() => go('customers', row, 'look')}>{t.pageLook}</Button>
      {!on ? null : !source.trade ? <p className="ws-trade-soft">{t.pageServer}</p> : <>
        <section><h3>{t.pageLink}</h3><p className="ws-trade-soft">{t.pageLinkWhy}</p>{latch.made ? <div className="ws-trade-link"><Input readOnly aria-label={t.pageLink} value={latch.made.link} onFocus={(event) => event.target.select()} /><Button onClick={() => void copy()}>{copied ? <Check aria-hidden="true" /> : <ClipboardCopy aria-hidden="true" />}{copied ? t.copied : t.copy}</Button></div> : <Button disabled={latch.busy || !write} onClick={() => { setCopied(false); latch.make() }}>{t.pageLink}</Button>}{latch.wrong ? <p role="alert" className="ws-trade-wrong">{latch.wrong}</p> : null}</section>
        <section><h3>{t.pageIn}</h3>{latch.inside.length ? <><ul className="ws-trade-rows">{latch.inside.map((one) => <li key={one.at}><b>{one.on || t.device}</b><small>{when(one.at)}</small></li>)}</ul>{write ? <Button size="sm" variant="outline" onClick={() => { latch.shut(() => toast({ type: 'success', title: t.pageOutDone })) }}>{t.pageOut}</Button> : null}</> : <p className="ws-trade-soft">{t.pageInNone}</p>}</section>
      </>}
    </div>
  )
}

const AT = { order: 'orders', bill: 'money', buy: 'buying', openingDebt: 'debts' } as const
/** The papers of both sides, each with how much of it. */
function Touched({ theirs, ours, says, v }: { theirs: Paper[]; ours: Paper[]; says: [string, string]; v: (n: number) => string }) {
  return theirs.length || ours.length ? <ul>{([[says[0], theirs], [says[1], ours]] as const).map(([name, all]) => <li key={name}><small>{name}</small><span>{all.map((one, n) => <span key={`${one.id}${n}`}><a href={to(AT[one.of], one.id)}>{one.number}</a> {v(one.cents)}</span>)}</span></li>)}</ul> : null
}
function SetOff({ row, name, write }: { row: string; name: string; write: boolean }) {
  const box = useBox(), t = useT(), house = useHouse(), people = usePeople(), { toast } = useToast(), { currency, lang } = house, all = useAll('offset').filter((one) => pagesOf(box, row).has(one.row)).sort((a, z) => z.at - a.at); useAll('payment'); useAll('bill'); useAll('order'); useAll('buy')
  const seller = buyerOf(box, row)?.seller ?? '', today = dayKey(Date.now()), sides = sidesOf(box, row, seller, currency, today), most = mostOf(sides), waits = all.find((one) => one.state === 'asks' || one.state === 'undo'), [typed, setTyped] = useState(''), [why, setWhy] = useState(''), [asking, setAsking] = useState<string>(), [reason, setReason] = useState(''), v = (n: number) => exact(n, currency)
  const tell = (no: No | undefined, done?: string) => { if (no) toast({ type: 'error', title: offsetSays(no, lang) }); else if (done) toast({ type: 'success', title: done }); return !no }
  const ask = (event: FormEvent) => { event.preventDefault(); const made = propose(box, { row, seller, who: name, cents: typed.trim() ? cents(typed, currency) : most, why }); if (tell('id' in made ? undefined : made, t.offAsked)) { setTyped(''); setWhy('') } }
  return (
    <div className="ws-trade-form">
      <div className="ws-trade-sides"><p><span>{t.theyOwe}</span><strong>{v(sides.theirs)}</strong></p><p><span>{t.weOwe}</span><strong>{v(sides.ours)}</strong></p></div>
      {write && !waits && most > 0 ? <form className="ws-trade-form" onSubmit={ask}><Field label={t.offNew} help={fill(t.offHint, { sum: v(most) })}>{(part) => <Input {...part} inputMode="decimal" autoComplete="off" placeholder={v(most)} value={typed} onChange={(event) => setTyped(event.target.value)} />}</Field><Field label={t.why}>{(part) => <Input {...part} autoComplete="off" value={why} onChange={(event) => setWhy(event.target.value)} />}</Field><div><Button type="submit">{t.offAsk}</Button></div></form> : null}
      {all.length ? <ul className="ws-trade-rows" data-tall="">{all.map((one) => { const last = one.steps.at(-1)!, mine = mayAnswer(box, box.me, one) && (one.state === 'asks' || one.state === 'undo'), open = asking === one.id; return <li key={one.id}><span><b>{v(one.cents)}</b><small>{isTakenBack(box, one) ? t.offTook : t[`s_${one.state}`]} · {fill(t.offBy, { name: people.get(last.by)?.name ?? '', day: when(last.at) })}{last.why ? ` · ${last.why}` : ''}</small></span>
        {mayTakeBack(box, box.me, one) ? <span className="ws-trade-acts"><WaitNote className="ws-trade-soft" who={answerersOf(box, one)} own /><Button size="sm" variant="outline" onClick={() => { tell(takeBack(box, one.id), t.saved) }}>{t.offTake}</Button></span> : mine ? <span className="ws-trade-acts"><Button size="sm" onClick={() => { tell(answer(box, one.id, true), t.saved) }}>{t.yes}</Button><Button size="sm" variant="outline" onClick={() => { setAsking(open ? undefined : one.id); setReason('') }}>{t.no}</Button></span> : write && one.state === 'done' ? <Button size="sm" variant="outline" onClick={() => { setAsking(open ? undefined : one.id); setReason('') }}>{t.offUndo}</Button> : null}
        <Touched {...papersOf(box, one, box.me)} says={[t.theirPapers, t.ourPapers]} v={v} />
        {open ? <form className="ws-trade-reason" onSubmit={(event) => { event.preventDefault(); if (tell(mine ? answer(box, one.id, false, reason) : undo(box, one.id, reason), t.saved)) setAsking(undefined) }}><Input aria-label={t.why} placeholder={t.why} autoFocus value={reason} onChange={(event) => setReason(event.target.value)} /><Button type="submit" size="sm">{t.save}</Button></form> : null}</li> })}</ul> : <p className="ws-trade-soft">{t.offNone}</p>}
    </div>
  )
}
