// origin: siso build. The invoices for our share: all of them, a new one worked out while it is asked for, and one with every line it stands on.
import { useState } from 'react'
import { ActionFoot, DataTable, type DeskColumn } from '@siso-blocks/bos/desk'
import { Button, Field, Input, StatusBadge, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import { ClientPick, useClients } from '../base/clients.tsx'
import { Top, Two } from '../base/list.tsx'
import { newId } from '../base/model.ts'
import { fill, sum } from '../base/money-say.ts'
import { MonthPick, monthAfter, monthOf } from '../base/month-pick.tsx'
import { Nothing } from '../base/nothing.tsx'
import { readNumber } from '../base/number.ts'
import { formatDate, go, to, when } from '../base/words.ts'
import { resolveMonthWindow } from '../targets/index.ts'
import { closeInvoice, makeInvoice, tried } from './acts.ts'
import type { ShareInvoice, ShareLine } from './kinds.ts'
import { lastShare, newestInvoices, owedIn, useInvoices, useLate } from './look.ts'
import { MoneyPick } from './money-pick.tsx'
import { RateLines } from './rates.tsx'
import { daysOf, INVOICE_TONE, percent, useT, wrongSays } from './words.ts'

/** How it stands. One that is past its day says by how much. */
const Stands = ({ one, late }: { one: ShareInvoice; late: number }) => { const t = useT(); return <StatusBadge tone={late ? 'crit' : INVOICE_TONE[one.state]}>{late ? fill(t.late, { n: late }) : t[one.state]}</StatusBadge> }

export function Invoices() {
  const t = useT(), { currency } = useHouse(), { name } = useClients(), all = useInvoices(), late = useLate()
  if (!all.length) return <Nothing under scene="payday" title={t.empty} line={t.emptyLine}><Button onClick={() => go('revshare', 'new')}>{t.newInvoice}</Button></Nothing>
  const waits = owedIn(all, currency)
  const columns: DeskColumn<ShareInvoice>[] = [
    { id: 'client', header: t.client, sortable: false, value: (one) => name(one.client), cell: (one) => <Two top={name(one.client)} under={`${daysOf(one)} · ${percent(one.bps)}`} /> },
    { id: 'gross', header: t.gross, sortable: false, numeric: true, priority: 2, value: (one) => one.gross, cell: (one) => sum(one.gross, one.currency) },
    { id: 'state', header: t.state, sortable: false, value: (one) => t[one.state], cell: (one) => <Stands one={one} late={late(one)} /> },
    { id: 'share', header: t.share, sortable: true, numeric: true, phone: 'end', value: (one) => one.share, cell: (one) => <b className="rv-sum">{sum(one.share, one.currency)}</b> },
  ]
  return <><Top figure={sum(waits, currency)} says={t.waiting} /><DataTable<ShareInvoice> label={t.tabInvoices} columns={columns} rows={newestInvoices(all)} rowKey={(one) => one.id} openIn="client" columnFilters={false} maxHeight="none" state="ready" onOpen={(one) => go('revshare', one.id)} /></>
}

export function NewInvoice({ onDone }: { onDone: (id: string) => void }) {
  const t = useT(), box = useBox(), house = useHouse(), { list } = useClients(), { toast } = useToast(), vi = house.lang === 'vi', zone = house.zone || Intl.DateTimeFormat().resolvedOptions().timeZone, now = monthOf(Date.now(), zone), [id] = useState(newId)
  const [client, setClient] = useState(''), [month, setMonth] = useState(() => monthAfter(now, -1)), [currency, setCurrency] = useState(house.currency), [typed, setTyped] = useState<string>(); useAll('sharesale'); useAll('fxrate'); useAll('rate')
  // What was agreed last time is what they start with.
  const last = lastShare(useInvoices(), client), share = typed ?? (last === undefined ? '' : String(last / 100)), bps = share.trim() ? Math.round(readNumber(share) * 100) : NaN
  const window = resolveMonthWindow(month, zone), said = { id, client, from: window.startMs, until: window.endMs, currency, bps }, would = client && Number.isFinite(bps) ? tried(box, said) : undefined, rateWrong = typeof would === 'string' && would.startsWith('FX_')
  const make = () => { const wrong = makeInvoice(box, said); if (wrong) toast({ type: 'error', title: wrongSays(wrong, vi) }); else { toast({ type: 'success', title: t.done }); onDone(id) } }
  return (
    <form className="rv-form" onSubmit={(event) => { event.preventDefault(); if (typeof would === 'object') make() }}>
      <ClientPick list={list} value={client} onPick={setClient} />
      <MonthPick value={month} now={now} onPick={setMonth} />
      <Field label={t.pct}>{(part) => <Input {...part} inputMode="decimal" value={share} onChange={(event) => setTyped(event.target.value)} />}</Field>
      <MoneyPick label={t.currency} value={currency} onPick={setCurrency} />
      <div className="rv-would" aria-live="polite">
        {!would ? <p>{t.pickFirst}</p> : typeof would === 'string' ? <><p role="alert" data-wrong="">{wrongSays(would, vi)}</p>{rateWrong ? <a href={to('revshare', 'rates')}>{t.newRate}</a> : null}</> : <><span>{t.makes}</span><strong>{sum(would.share, would.currency)}</strong><p>{fill(t.of, { sum: sum(would.gross, would.currency), n: would.lines.length })}</p><RateLines rates={would.rates} /></>}
      </div>
      <ActionFoot stick><Button type="submit" disabled={typeof would !== 'object'}>{t.make}</Button></ActionFoot>
    </form>
  )
}

export function OneInvoice({ one }: { one: ShareInvoice }) {
  const t = useT(), box = useBox(), people = usePeople(), { name } = useClients(), late = useLate(), [why, setWhy] = useState<string>(), { closed } = one
  const columns: DeskColumn<ShareLine>[] = [
    { id: 'words', header: t.words, sortable: false, value: (line) => line.words, cell: (line) => <Two top={line.words || '–'} under={formatDate(line.on)} /> },
    { id: 'net', header: t.amount, sortable: false, numeric: true, priority: 2, value: (line) => line.net, cell: (line) => sum(line.net, line.currency) },
    { id: 'converted', header: t.gross, sortable: false, numeric: true, priority: 3, value: (line) => line.converted, cell: (line) => sum(line.converted, one.currency) },
    { id: 'share', header: t.share, sortable: false, numeric: true, phone: 'end', value: (line) => line.share, cell: (line) => <b className="rv-sum">{sum(line.share, one.currency)}</b> },
  ]
  return (
    <div className="rv-one">
      <header><strong>{sum(one.share, one.currency)}</strong><Stands one={one} late={late(one)} /><p>{name(one.client)} · {percent(one.bps)} · {fill(t.of, { sum: sum(one.gross, one.currency), n: one.lines.length })}</p></header>
      <DataTable<ShareLine> label={t.tabSales} columns={columns} rows={one.lines} rowKey={(line) => line.sale} columnFilters={false} maxHeight="none" state="ready" />
      {one.rates.length ? <section><h2>{t.tabRates}</h2><RateLines rates={one.rates} /></section> : null}
      {closed ? <p className="rv-soft">{fill(t.closed, { who: people.get(closed.by)?.name ?? '–', when: when(closed.at) })}{closed.why ? <><br />{fill(t.reason, { why: closed.why })}</> : null}</p> : null}
      {one.state !== 'issued' ? null : why === undefined ? <div className="rv-acts"><Button onClick={() => closeInvoice(box, one, 'paid')}>{t.markPaid}</Button><Button variant="outline" onClick={() => setWhy('')}>{t.takeBack}</Button></div>
        : <form className="rv-form" onSubmit={(event) => { event.preventDefault(); if (why.trim()) closeInvoice(box, one, 'void', why) }}><Field label={t.why} help={t.whyHelp}>{(part) => <Input {...part} autoFocus value={why} maxLength={300} onChange={(event) => setWhy(event.target.value)} />}</Field><Button type="submit" disabled={!why.trim()}>{t.takeBack}</Button></form>}
    </div>
  )
}
