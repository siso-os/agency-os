// origin: siso build. One thing that is wrong: whose, what, whether it is under warranty, what they pay where it is not, the parts
// that went into it, and one button for what comes next. What a step still wants is asked where the button is.
import { useState } from 'react'
import { Ban, CalendarClock, Link2, MapPin, Package, Phone, ReceiptText, RefreshCw, ShieldAlert, Undo2, Wrench } from 'lucide-react'
import { CopyText, minorDigits } from '@siso-blocks/bos'
import { Button, DateField, Field, Input, formatNumber, toDateKey, useToast } from '@siso-blocks/bos/ui'
import { Chips, Line, Lines, MoreMenu, Paper, PaperHead } from '@siso-blocks/bos/desk'
import { NotHere } from '../base/nothing.tsx'
import { ThingFoot } from '../base/thing-foot.tsx'
import { useAll, useBox, useHouse, useOne, usePeople } from '../base/box.ts'
import { newId, type Claim, type ClaimEnd, type ClaimState } from '../base/model.ts'
import { rowName } from '../base/links.ts'
import { go, to } from '../base/words.ts'
import { MoneyBox } from '../base/money-box.tsx'
import { fill, typedCents, typedCount } from '../base/money-say.ts'
import { day } from '../deliver/say.ts'
import { useMoney } from '../deliver/use.ts'
import { potFor } from '../order-rules/pay.ts'
import { outHref } from '../doors/keys.ts'
import { whereabouts } from '../stock/goods.ts'
import { dayAt } from '../fields/values.ts'
import { answered, billSum, goesTo, isOpen, mayQuote, nextClaim, offer, partsCost, putPart, quoteOf, step, swapFor, theirFault, usePart, type ClaimStop } from './claim.ts'
import { Shots } from '../base/shots.tsx'
import { Covered, PickThing, State } from './parts.tsx'
import { claimStatus, requestedWay, claimDo, claimNo, endSays, useT } from './say.ts'
import { inCover, today } from './sold.ts'

type Asks = ClaimState | 'fault' | 'quote' | 'part' | 'swap' | 'day' | 'refuse'
export function ClaimPage({ id, onDone }: { id: string; onDone: () => void }) {
  const one = useOne('claim', id), t = useT(); useAll('order'); useAll('trip'); useAll('payment')
  return one ? <Whole one={one} onDone={onDone} /> : <NotHere bare title={t.gone} onBack={onDone} backLabel={t.claims} />
}
function Whole({ one, onDone }: { one: Claim; onDone: () => void }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), money = useMoney(), people = usePeople(), { toast } = useToast(), [asks, setAsks] = useState<Asks>(), [no, setNo] = useState<ClaimStop>(), [why, setWhy] = useState(''), [end, setEnd] = useState<ClaimEnd>()
  const open = isOpen(one), next = nextClaim(box, one), covered = inCover(one), quote = one.quote, cost = partsCost(box, one.id, one.parts), piece = box.one('piece', one.piece), order = box.one('order', one.order), owes = one.bill ? potFor(box, { order: one.bill })?.owes ?? 0 : 0
  const ask = (what?: Asks) => { setAsks(what); setNo(undefined); setWhy(''); setEnd(undefined) }, told = (stop: ClaimStop | undefined) => { setNo(stop); if (!stop) { toast({ type: 'success', title: t.saved }); ask() } return !stop }
  const press = (state: ClaimState) => { if (state === 'ready' || state === 'off' || (one.state === 'ready' && state === 'seen')) return ask(state); const stop = step(box, one.id, state); if (stop === 'unpaid') { ask('back'); setNo(stop) } else if (told(stop) && state === 'back') onDone() }
  const link = () => { const at = outHref(one.key, !!box.source.rules), full = at.startsWith('/') ? `${location.origin}${at}` : `${location.origin}${location.pathname}${at}`; void navigator.clipboard?.writeText(full).then(() => toast({ type: 'success', title: t.linkCopied })) }
  const ends = (['mended', 'replaced', 'money', 'no'] as const).filter((each) => one.state !== 'in' || each === 'no'), needsWhy = end === 'no' || (!!end && !covered && !quote?.said?.yes)
  return (
    <Paper>
      <PaperHead name={one.row ? <a href={to('customers', one.row)}>{one.who}</a> : one.who} state={<State said={claimStatus(lang, one)} />} facts={[one.phone ? <CopyText key="phone" text={one.phone}><a href={`tel:${one.phone.replace(/[^\d+]/g, '')}`}>{one.phone}</a></CopyText> : null, piece ? <CopyText key="piece" text={piece.code}><a href={to('after', 'piece', piece.id)}>{piece.code}</a></CopyText> : null]} />
      {one.requested ? <p className="ws-aft-said"><b>{requestedWay(lang, one.requested.way)} · {one.requested.count} × {one.what}</b></p> : null}
      {one.requested && order && open && one.state !== 'asked' ? <a className="ws-aft-go" href={to('orders', order.id, 'return')}>{t.settleReturn}</a> : null}
      <p className="ws-aft-said">{one.words}</p>
      <Shots shots={one.photos} label={t.photos} {...(open ? { onChange: (photos) => box.patch('claim', one.id, { photos }) } : {})} />
      <dl className="ws-dlv-facts">
        <div><dt>{t.warranty.split(',')[0]}</dt><dd><Covered claim={one} /></dd></div>
        {order ? <div><dt>{t.sold}</dt><dd><a href={to('orders', order.id)}>{fill(t.order, { n: order.number })}</a>{one.cover.from ? <span>{day(one.cover.from)}</span> : null}</dd></div> : null}
        {open ? <div><dt>{t.byDay}</dt><dd><button type="button" className="ws-quiet" onClick={() => ask('day')}>{one.day ? <span className={one.day < today(box) ? 'text-crit' : undefined}>{day(one.day)}</span> : t.add}</button></dd></div> : null}
        {open ? <div><dt>{t.lies}</dt><dd><input className="ws-aft-lies" key={one.lies} defaultValue={one.lies ?? ''} placeholder={t.liesHint} aria-label={t.lies} maxLength={80} onBlur={(event) => { const lies = event.target.value.trim(); if (lies !== (one.lies ?? '')) box.patch('claim', one.id, { lies: lies || undefined }) }} /></dd></div> : null}
        {one.end ? <div><dt>{t.way}</dt><dd>{endSays(lang, one.end)}{one.swap ? <a href={to('after', 'piece', one.swap)}>{box.one('piece', one.swap)?.code}</a> : null}</dd></div> : null}
      </dl>
      {quote ? <section aria-label={t.quote}><h3 className="ws-dlv-h">{t.quote}</h3>
        <Lines label={t.quote}>{quote.lines.map((line) => <Line key={line.id} name={line.words} hint={line.count === 1 ? undefined : `${formatNumber(line.count)} × ${money(line.price, quote.currency)}`} value={money(quoteOf({ lines: [line] }), quote.currency)} />)}</Lines>
        <p className="ws-aft-sum"><span>{quote.said ? `${fill(quote.said.yes ? t.quoteWas : t.quoteWasNo, { d: day(today(box, quote.said.at)) })}${quote.said.by ? '' : `, ${t.ownPage}`}${quote.said.why ? `: ${quote.said.why}` : ''}` : t.quoteWaits}</span><b>{money(billSum(box, one), quote.currency)}</b></p>
        {!quote.said && open ? <div className="ws-dlv-two"><Button variant="outline" onClick={() => told(answered(box, one.id, true))}>{t.quoteYes}</Button><Button variant="ghost" onClick={() => ask('refuse')}>{t.quoteNo}</Button></div> : null}
        {one.bill && owes > 0 ? <a className="ws-aft-go" href={to('orders', one.bill)}><ReceiptText aria-hidden="true" />{t.paidNow}<b>{money(owes, quote.currency)}</b></a> : one.bill && quote.said?.yes ? <p className="ws-dlv-soft">{t.paid}</p> : null}
      </section> : null}
      {one.parts?.length ? <section aria-label={t.parts}><h3 className="ws-dlv-h">{t.parts}</h3>
        <Lines label={t.parts}>{one.parts.map((part) => <Line key={part.id} data-out={part.back ? '' : undefined} name={rowName(box, part.row) || t.gone} hint={part.back ? t.partWas : undefined} value={<span className="ws-aft-end"><b>{formatNumber(part.n)}</b>{open && one.state !== 'ready' && !part.back && !(one.swap && part.row === one.good) ? <Button variant="ghost" size="icon" aria-label={t.partBack} title={t.partBack} onClick={() => putPart(box, 'claim', one.id, part.id)}><Undo2 aria-hidden="true" /></Button> : null}</span>} />)}</Lines>
        {cost ? <p className="ws-aft-sum"><span>{t.cost}, {t.onlyWe}</span><b>{money(cost)}</b></p> : null}
      </section> : null}
      <section aria-label={t.way}><h3 className="ws-dlv-h">{t.way}</h3><Lines label={t.way}>{[...one.steps].reverse().map((each) => <Line key={each.id} name={each.end ? endSays(lang, each.end) : claimStatus(lang, one, each.to).label} hint={[each.why, people.get(each.by)?.name].filter(Boolean).join(' · ') || undefined} value={<span className="text-muted-foreground">{day(today(box, each.at))}</span>} />)}</Lines></section>
      {!asks ? null : <div className="ws-dlv-ask ws-aft-ask">
        {asks === 'quote' ? <Quote one={one} onOffer={(lines) => told(offer(box, one.id, lines))} />
          : asks === 'part' ? <Part onTake={(row, n) => { const stop = usePart(box, 'claim', one.id, row, n); told(stop) }} />
          : asks === 'swap' ? <Swap one={one} onTake={(id) => told(swapFor(box, one.id, id))} />
          : asks === 'day' ? <DateField label={t.byDay} value={one.day ? new Date(dayAt(one.day) + 43_200_000) : undefined} onChange={(date) => { box.patch('claim', one.id, { day: date ? toDateKey(date) : undefined }); ask() }} />
          : asks === 'ready' ? <><Chips label={t.way} value={end ?? ''} onValueChange={(to) => { setEnd(to as ClaimEnd); setNo(undefined) }} options={ends.map((value) => ({ value, label: endSays(lang, value) }))} />
              {end === 'money' && no === 'back' && order ? <a className="ws-aft-go" href={to('orders', order.id, 'return')}><ReceiptText aria-hidden="true" />{t.moneyLine}</a> : end === 'replaced' && no === 'swap' ? <Button variant="outline" onClick={() => ask('swap')}>{t.swap}</Button> : null}
              {needsWhy ? <Field label={end === 'no' ? t.why : t.whyFree}>{(props) => <Input {...props} value={why} onChange={(event) => { setWhy(event.target.value); setNo(undefined) }} />}</Field> : null}</>
          : <Field label={asks === 'fault' ? t.faultWhy : asks === 'back' ? t.whyUnpaid : t.why}>{(props) => <Input {...props} value={why} autoFocus onChange={(event) => { setWhy(event.target.value); setNo(undefined) }} />}</Field>}
        {no ? <p className="text-crit" role="alert">{claimNo(lang, no)}</p> : null}
      </div>}
      {!open ? null : <ThingFoot asks={!!asks} className="ws-dlv-foot" {...(!asks && (no ?? next?.shut) ? { note: claimNo(lang, no ?? next!.shut!) } : {})}>
        <MoreMenu label={t.more} items={[
          one.phone ? { id: 'call', label: t.phoneIt, icon: <Phone aria-hidden="true" />, onSelect: () => { location.href = `tel:${one.phone!.replace(/[^\d+]/g, '')}` } } : null,
          { id: 'link', label: t.link, icon: <Link2 aria-hidden="true" />, onSelect: link }, { id: 'visit', label: t.visit, icon: <MapPin aria-hidden="true" />, onSelect: () => go('after', 'go', 'claim', one.id) }, piece && { id: 'piece', label: t.history, icon: <Package aria-hidden="true" />, onSelect: () => go('after', 'piece', piece.id) },
          !mayQuote(one) && next?.does !== 'quote' && { id: 'quote', label: quote ? t.quoteAgain : t.quoteNew, icon: <ReceiptText aria-hidden="true" />, separated: true, onSelect: () => ask('quote') },
          ['in', 'seen', 'parts'].includes(one.state) && { id: 'part', label: t.part, icon: <Wrench aria-hidden="true" />, onSelect: () => ask('part') },
          ['seen', 'parts'].includes(one.state) && !!one.good && !one.swap && { id: 'swap', label: t.swap, icon: <RefreshCw aria-hidden="true" />, onSelect: () => ask('swap') },
          ['in', 'seen', 'parts'].includes(one.state) && (one.fault ? !quote && { id: 'fault', label: t.faultOff, icon: <ShieldAlert aria-hidden="true" />, onSelect: () => { theirFault(box, one.id, undefined) } } : inCover(one) && { id: 'fault', label: t.isFault, icon: <ShieldAlert aria-hidden="true" />, onSelect: () => ask('fault') }),
          ...goesTo(one).filter((to) => (to !== next?.does || !!next.shut) && to !== 'off').map((to) => ({ id: to, label: claimDo(lang, to), icon: <CalendarClock aria-hidden="true" />, onSelect: () => press(to) })),
          goesTo(one).includes('off') && { id: 'off', label: claimDo(lang, 'off'), icon: <Ban aria-hidden="true" />, separated: true, onSelect: () => ask('off') }]} />
        {!asks && one.requested && one.state === 'asked' ? <Button variant="ghost" onClick={() => ask('off')}>{t.declineReturn}</Button> : null}
        {asks ? <Button variant="ghost" onClick={() => ask()}>{t.cancel}</Button> : null}
        {asks === 'fault' ? <Button onClick={() => told(theirFault(box, one.id, why))}>{t.save}</Button> : asks === 'refuse' ? <Button onClick={() => told(answered(box, one.id, false, why))}>{t.save}</Button>
          : asks === 'quote' || asks === 'part' || asks === 'swap' || asks === 'day' ? null
          : asks ? <Button disabled={asks === 'ready' && !end} onClick={() => { if (told(step(box, one.id, asks, { why, ...(end ? { end } : {}) })) && asks === 'back') onDone() }}>{one.requested && asks === 'off' ? t.declineReturn : claimDo(lang, asks)}</Button>
          : next ? next.does === 'quote' ? <Button onClick={() => ask('quote')}>{t.quoteNew}</Button> : next.does === 'pay' ? <Button onClick={() => go('orders', one.bill, 'pay')}>{t.paidNow}</Button> : <Button disabled={!!next.shut} onClick={() => press(next.does as ClaimState)}>{one.requested && next.does === 'in' ? t.approveReturn : claimDo(lang, next.does)}</Button> : null}
      </ThingFoot>}
    </Paper>
  )
}
/** The price of a repair, line by line, with the tax in it. When the house keeps a repair price list, staff pick directly from it. */
function Quote({ one, onOffer }: { one: Claim; onOffer: (lines: { id: string; words: string; count: number; price: number; rate?: string }[]) => void }) {
  const t = useT(), house = useHouse(), { currency } = house, money = one.quote?.currency ?? currency, rates = (house.care?.rates ?? []).filter((r) => !r.off), locked = !!house.care?.lockQuote && rates.length > 0
  const digits = minorDigits(money), majorOf = (cents: number) => (digits ? (cents / 10 ** digits).toFixed(digits) : String(cents))
  const blank = () => ({ id: newId(), words: '', count: '1', price: '', rate: undefined as string | undefined })
  const [lines, setLines] = useState(() => (locked ? [] : [blank()])), set = (id: string, part: Partial<ReturnType<typeof blank>>) => setLines((all) => all.map((each) => (each.id === id ? { ...each, ...part } : each)))
  const pickRate = (rate: (typeof rates)[number]) => setLines((all) => [...all.filter((each) => each.words.trim() || each.rate), { id: newId(), words: rate.name, count: '1', price: majorOf(rate.price), rate: rate.id }])
  return <>
    <h3 className="ws-dlv-h">{t.quote}</h3>
    {rates.length ? <div className="ws-aft-rates"><p className="ws-dlv-soft">{locked ? t.quoteLocked : t.quotePick}</p><div className="ws-aft-rate-pills">{rates.map((rate) => <Button key={rate.id} type="button" variant="outline" size="sm" onClick={() => pickRate(rate)}>{rate.name}</Button>)}</div></div> : null}
    {lines.map((line) => <div key={line.id} className="ws-aft-line"><Field label={t.quoteLine}>{(props) => <Input {...props} value={line.words} disabled={locked} maxLength={160} onChange={(event) => set(line.id, { words: event.target.value, rate: undefined })} />}</Field><Field label={t.quoteCount}>{(props) => <Input {...props} inputMode="decimal" value={line.count} onChange={(event) => set(line.id, { count: event.target.value })} />}</Field><MoneyBox label={t.quotePrice} currency={money} value={line.price} disabled={locked} onValueChange={(price) => set(line.id, { price, rate: undefined })} /></div>)}
    <div className="ws-dlv-two">{!locked ? <Button variant="ghost" onClick={() => setLines((all) => [...all, blank()])}>{t.quoteMore}</Button> : null}<Button disabled={!lines.length} onClick={() => onOffer(lines.map((line) => ({ id: line.id, words: line.words.trim(), count: typedCount(line.count), price: line.rate ? (rates.find((r) => r.id === line.rate)?.price ?? 0) : (typedCents(line.price, money) ?? 0), ...(line.rate ? { rate: line.rate } : {}) })))}>{t.quoteSend}</Button></div>
  </>
}
export function Part({ onTake }: { onTake: (row: string, n: number) => void }) {
  const t = useT(), [row, setRow] = useState(''), [n, setN] = useState('1')
  return <><PickThing label={t.partWhich} value={row} onValueChange={setRow} /><Field label={t.partMany}>{(props) => <Input {...props} inputMode="decimal" value={n} onChange={(event) => setN(event.target.value)} />}</Field><Button disabled={!row || !typedCount(n)} onClick={() => onTake(row, typedCount(n))}>{t.part}</Button></>
}
function Swap({ one, onTake }: { one: Claim; onTake: (piece?: string) => void }) {
  const box = useBox(), t = useT(), row = box.one('row', one.good), here = row ? whereabouts(box, row).filter((each) => each.here) : [], [piece, setPiece] = useState(here.find((each) => !each.piece.own)?.piece.id ?? '')
  return <>{here.length ? <Chips label={t.swapWhich} value={piece} onValueChange={(id) => setPiece(id ?? '')} options={here.slice(0, 30).map((each) => ({ value: each.piece.id, label: each.piece.code }))} /> : <p className="ws-dlv-soft">{t.swapAny}: {row ? rowName(box, row.id) : ''}</p>}<Button onClick={() => onTake(piece || undefined)}>{t.swap}</Button></>
}
