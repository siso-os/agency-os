// origin: siso build. Exchange rates as somebody wrote them down. Each counts for one day; after that nothing is billed on it.
import { useState } from 'react'
import { useNow } from '@siso-blocks/bos'
import { ActionFoot, DataTable, type DeskColumn } from '@siso-blocks/bos/desk'
import { Button, Field, Input, StatusBadge, Switch, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Two } from '../base/list.tsx'
import { Nothing } from '../base/nothing.tsx'
import { isOwner } from '../base/line.ts'
import { formatDate, when } from '../base/words.ts'
import { ratesOf } from '../pay/index.ts'
import { addRate } from './acts.ts'
import type { FxRate, ShareInvoice } from './kinds.ts'
import { DEFAULT_MAX_FX_AGE_MS } from './model.ts'
import { MoneyPick } from './money-pick.tsx'
import { useT, wrongSays } from './words.ts'

/** Each rate an invoice stands on: typed or fetched, of which day and from whom. */
export function RateLines({ rates }: { rates: ShareInvoice['rates'] }) {
  const t = useT()
  return <ul className="rv-rates">{rates.map((one) => <li key={one.id}><b translate="no">1 {one.from} = {one.rate} {one.into}</b><span>{one.auto ? '' : `${t.typed} · `}{formatDate(one.asOf, undefined, one.auto ? { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' } : undefined)} · {one.source}</span></li>)}</ul>
}

/** The rates fetched for today, and the switch for it: the same one the buying page has, an owner's. */
function Fetched() {
  const t = useT(), box = useBox(), house = useHouse(), today = new Date(useNow(60_000)).toISOString().slice(0, 10); useAll('rate')
  const here = ratesOf(box).filter((one) => one.source && one.from === today), owner = isOwner(box.one('person', box.me))
  return (
    <section className="rv-fetched">
      {owner ? <label><span><b>{t.fetch}</b><small>{t.fetchWhy}</small></span><Switch hideLabel label={t.fetch} checked={!!house.readsRates} onCheckedChange={(on) => box.patch('house', 'house', { readsRates: on ? true : undefined })} /></label> : null}
      {here.length ? <><h2>{t.fetched}</h2><ul className="rv-rates">{here.map((one) => <li key={one.id}><b translate="no">{one.per === 'ours' ? `1 ${house.currency} = ${one.rate} ${one.currency}` : `1 ${one.currency} = ${one.rate} ${house.currency}`}</b><span>{one.source}</span></li>)}</ul></> : house.readsRates ? <p className="rv-soft">{t.noneToday}</p> : null}
      {house.readsRates || here.length ? <a className="rv-soft" href="https://www.exchangerate-api.com" target="_blank" rel="noreferrer">Rates By Exchange Rate API</a> : null}
    </section>
  )
}

export function Rates() {
  const t = useT(), now = useNow(60_000), all = useAll('fxrate'); if (!all.length) return <><Fetched /><Nothing under scene="reading-room" title={t.noRates} line={t.noRatesLine} /></>
  const columns: DeskColumn<FxRate>[] = [
    { id: 'rate', header: t.rate, sortable: false, value: (one) => one.rate, cell: (one) => <span translate="no"><Two top={`1 ${one.from} = ${one.rate} ${one.into}`} under={one.source} /></span> },
    { id: 'asOf', header: t.asOf, sortable: true, priority: 2, value: (one) => one.asOf, cell: (one) => when(one.asOf) },
    { id: 'state', header: t.state, sortable: false, phone: 'end', cell: (one) => { const old = now - one.asOf > DEFAULT_MAX_FX_AGE_MS; return <StatusBadge tone={old ? 'quiet' : 'ok'}>{old ? t.stale : t.fresh}</StatusBadge> } },
  ]
  return <><Fetched /><DataTable<FxRate> label={t.tabRates} columns={columns} rows={all.slice().sort((a, z) => z.asOf - a.asOf)} rowKey={(one) => one.id} columnFilters={false} maxHeight="none" pageSize={50} state="ready" /></>
}
export function NewRate({ onDone }: { onDone: () => void }) {
  const t = useT(), box = useBox(), house = useHouse(), { toast } = useToast(), [from, setFrom] = useState(house.currency === 'USD' ? 'EUR' : 'USD'), [into, setInto] = useState(house.currency), [rate, setRate] = useState(''), [source, setSource] = useState(''), ready = from !== into && !!rate.trim() && !!source.trim()
  const save = () => { const wrong = addRate(box, { from, into, rate, source, asOf: Date.now() }); if (wrong) toast({ type: 'error', title: wrongSays(wrong, house.lang === 'vi') }); else { toast({ type: 'success', title: t.saved }); onDone() } }
  return (
    <form className="rv-form" onSubmit={(event) => { event.preventDefault(); if (ready) save() }}>
      <MoneyPick label={t.from} value={from} onPick={setFrom} /><MoneyPick label={t.into} value={into} onPick={setInto} />
      <Field label={t.rate} help={t.rateHelp}>{(part) => <Input {...part} inputMode="decimal" value={rate} maxLength={24} onChange={(event) => setRate(event.target.value)} />}</Field>
      <Field label={t.source}>{(part) => <Input {...part} value={source} maxLength={128} onChange={(event) => setSource(event.target.value)} />}</Field>
      <ActionFoot stick note={ready ? undefined : t.rateNeeds}><Button type="submit" disabled={!ready}>{t.addRate}</Button></ActionFoot>
    </form>
  )
}
