import { useState } from 'react'
import { Ban, ExternalLink } from 'lucide-react'
import { Button, DateField, Field, Input, SearchInput, SegmentedControl, toDateKey, useToast } from '@siso-blocks/bos/ui'
import { Chips, DataTable, Fold, Line, Lines, MoreMenu, Paper, PaperHead, best, type DeskColumn } from '@siso-blocks/bos/desk'
import { NotHere } from '../base/nothing.tsx'
import { ThingFoot } from '../base/thing-foot.tsx'
import { useBox, useHouse, usePeople } from '../base/box.ts'
import type { Chased } from '../base/model.ts'
import { to } from '../base/words.ts'
import { Top, Two } from '../base/list.tsx'
import { ClosedTop } from '../base/reading.tsx'
import { dayKey } from '../fields/values.ts'
import { comesIn, chase, setExpected, willNot } from './acts.ts'
import { day, daysSays, fill, shortDay, toDay, useMoney, useT, whyNot } from './say.ts'
import { useOwedClosed } from './use.ts'
import type { Way } from './way.ts'

const transferChannels: Chased['how'][] = ['phone', 'other']
const carrierChannels: Chased['how'][] = ['app', 'phone', 'driver', 'other']
const chasedBy = (t: ReturnType<typeof useT>, how: Chased['how']) => (how === 'other' ? t.else : t[how])

export function OnTheWay({ ways, open, onOpen }: { ways: Way[]; open: string | null; onOpen: (id: string) => void }) {
  const t = useT(), money = useMoney(), closed = useOwedClosed(), { currency } = useHouse(), people = usePeople(), [asked, setAsked] = useState(''), [only, setOnly] = useState<'transfer' | 'carrier' | 'late' | ''>(''), [carrier, setCarrier] = useState(''), q = asked.trim(), name = (id: string | undefined) => people.get(id ?? '')?.name ?? ''
  const carrierKey = (one: Way) => one.transit.holder?.trim() || '__none__'
  const carrierLabel = (key: string) => (key === '__none__' ? t.codUnknownCarrier : key)
  const found = q ? best(q, ways, (one) => ({ label: one.who, codes: [one.number, one.transit.code], more: [one.transit.holder, name(one.whose)] })) : ways, rows = found.filter((one) => (!only || (only === 'late' ? one.late : one.transit.how === only)) && (!carrier || (one.transit.how === 'carrier' && carrierKey(one) === carrier))), of = (test: (one: Way) => boolean) => { const all = ways.filter((one) => test(one) && one.transit.currency === currency); const sum = all.reduce((n, one) => n + one.left, 0); return { n: all.length, sum, v: money(sum) } }
  const all = of(() => true), turn = (to: typeof only) => () => { setOnly(only === to ? '' : to); if (to !== 'carrier') setCarrier('') }, transfers = of((one) => one.transit.how === 'transfer'), carriers = of((one) => one.transit.how === 'carrier'), late = of((one) => one.late), anyChased = ways.some((one) => one.transit.chased?.length)
  const codWays = ways.filter((one) => one.transit.how === 'carrier' && one.transit.currency === currency)
  const carrierRows = [...codWays.reduce((map, one) => {
    const key = carrierKey(one), prev = map.get(key) ?? { key, count: 0, sum: 0, over30: 0 }
    prev.count += 1; prev.sum += one.left; if (one.days > 30) prev.over30 += 1
    map.set(key, prev); return map
  }, new Map<string, { key: string; count: number; sum: number; over30: number }>()).values()].sort((a, z) => z.sum - a.sum || z.count - a.count)
  const codAges = codWays.reduce((acc, one) => {
    const b = one.days <= 30 ? 'd30' : one.days <= 60 ? 'd60' : one.days <= 90 ? 'd90' : 'older'
    acc[b].count += 1; acc[b].sum += one.left; return acc
  }, { d30: { count: 0, sum: 0 }, d60: { count: 0, sum: 0 }, d90: { count: 0, sum: 0 }, older: { count: 0, sum: 0 } })
  function identity({ number, transit, who }: Way) {
    const route = transit.how === 'transfer' ? t.aTransfer : [t.aCarrier, transit.holder].filter(Boolean).join(', ')
    const date = transit.expected && fill(t.expectedFact, { d: shortDay(transit.expected) })
    return <Two top={who || number} who={who || number} under={[number, route, date].filter(Boolean).join(' · ')} />
  }
  const latest = (row: Way) => row.transit.chased?.at(-1)
  const columns: DeskColumn<Way>[] = [
    { id: 'what', cell: identity, header: t.awaited, value: row => row.who },
    { id: 'left', phone: 'end', numeric: true, header: t.much2, sortable: true, value: row => row.left,
      cell: row => <span className="ws-owe-sum">{money(row.left, row.transit.currency)}</span> },
    { id: 'days', phone: 'sub', numeric: true, header: t.waited, sortable: true, value: row => row.days,
      cell: ({ late, days }) => <span className={late ? 'text-warn' : undefined}>{days ? daysSays(t, days) : t.now}</span> },
    { id: 'since', priority: 3, header: t.since, sortable: true, value: row => row.transit.on,
      cell: ({ transit }) => <span className="tabular-nums text-muted-foreground">{day(transit.on)}</span> },
    { id: 'whose', priority: 2, header: t.whose, sortable: true, value: row => name(row.whose) || null,
      cell: ({ whose }) => <span className="text-muted-foreground">{name(whose)}</span> },
  ]
  if (anyChased) columns.push({ id: 'chased', priority: 2, header: t.chased, sortable: true, value: row => latest(row)?.at ?? null,
    cell: row => {
      const last = latest(row)
      return last ? <span className="text-muted-foreground">{[chasedBy(t, last.how), shortDay(dayKey(last.at))].join(' · ')}</span> : null
    } })
  if (closed && !ways.length) return <ClosedTop says={t.comes} of={closed} />
  return (
    <section className="ws-owe-view">
      {closed ? <ClosedTop says={t.comes} of={closed} /> : ways.length ? <Top figure={all.v} says={t.comes} parts={[{ id: 'transfer', sum: transfers.sum, shown: transfers.v, says: t.aTransfers, tone: 'action', go: turn('transfer') }, { id: 'carrier', sum: carriers.sum, shown: carriers.v, says: t.withCarriers, tone: 'info', go: turn('carrier') }]}
        line={late.n ? <button type="button" className="ws-owe-late-line" onClick={turn('late')}><b>{late.v}</b> {t.dueNow}</button> : undefined} /> : null}
      {!closed && codWays.length ? (
        <section className="ws-cod-strip" aria-label={t.codTitle}>
          <header>
            <h3>{t.codTitle}</h3>
            <span className="tabular-nums"><b>{money(carriers.sum)}</b> · {fill(t.codInvoices, { n: carriers.n })}</span>
          </header>
          <div className="ws-cod-carriers" role="group" aria-label={t.holder}>
            {carrierRows.map((item) => (
              <button key={item.key} type="button" className="ws-cod-pill" aria-pressed={carrier === item.key}
                onClick={() => { setCarrier(carrier === item.key ? '' : item.key); setOnly(carrier === item.key ? '' : 'carrier') }}>
                <strong>{carrierLabel(item.key)}</strong>
                <span className="tabular-nums">{money(item.sum)}</span>
                <small>{fill(t.codInvoices, { n: item.count })}{item.over30 ? ` · ${fill(t.codOver30, { n: item.over30 })}` : ''}</small>
              </button>
            ))}
          </div>
          <dl className="ws-cod-ages">
            {([['d30', t.codAge30], ['d60', t.codAge60], ['d90', t.codAge90], ['older', t.codAgeOlder]] as const).map(([id, label]) => (
              <div key={id} data-age={id}>
                <dt>{label}</dt>
                <dd className="tabular-nums">{money(codAges[id].sum)} <small>({codAges[id].count})</small></dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
      {ways.length > 7 || q || only || carrier ? <div className="dk-tools ws-work-line"><SearchInput value={asked} onValueChange={setAsked} label={t.waySearch} placeholder={t.waySearchHint} />{only || carrier ? <Button variant="outline" size="sm" onClick={() => { setOnly(''); setCarrier('') }}>{t.clear}</Button> : null}</div> : null}
      <DataTable<Way> label={t.way} rows={rows} columns={columns} openIn="what" rowKey={(one) => one.transit.id} columnFilters={false} maxHeight="none" state="ready" onOpen={(one) => onOpen(one.transit.id)} activeKey={open}
        empty={q || only || carrier ? { title: t.wayNoMatch, action: <Button variant="outline" size="sm" onClick={() => { setAsked(''); setOnly(''); setCarrier('') }}>{t.clear}</Button> } : { title: t.wayNone, why: t.wayNoneWhy }} />
    </section>
  )
}

export function OneWay({ way, onDone }: { way: Way; onDone: () => void }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), money = useMoney(), people = usePeople(), { toast } = useToast(), { transit } = way, [how, setHow] = useState<Chased['how'] | ''>(''), [again, setAgain] = useState(''), [expected, setExpectedDay] = useState(transit.expected ?? ''), [expectedErr, setExpectedErr] = useState(''), [words, setWords] = useState(''), [doing, setDoing] = useState<'here' | 'off' | null>(null), [into, setInto] = useState<'transfer' | 'cash'>('transfer'), [wrong, setWrong] = useState(''), paper = transit.bill ?? transit.order
  const policy = useHouse().collections
  const channels = transit.how === 'transfer' ? transferChannels : policy?.carrierChannels ?? carrierChannels
  const options = channels.map(value => ({ label: chasedBy(t, value), value }))
  const keep = () => { if (!how) return; chase(box, transit.id, how, words, again || undefined); toast({ type: 'success', title: t.saved }); setHow(''); setAgain(''); setWords('') }
  const saveExpected = (next: string | undefined) => {
    const stop = setExpected(box, transit.id, next)
    if (stop) { setExpectedErr(t.expectedBad); return }
    setExpectedErr(''); setExpectedDay(next ?? ''); toast({ type: 'success', title: t.saved })
  }
  const here = () => { const stop = comesIn(box, way, into); if (stop) { setWrong(whyNot(t, stop, lang)); return } toast({ type: 'success', title: fill(t.arrivedDone, { v: money(way.left, transit.currency) }) }); onDone() }
  const never = () => { willNot(box, transit.id, words); toast({ type: 'success', title: t.offDone }); onDone() }
  return (
    <Paper>
      <PaperHead name={money(way.left, transit.currency)} state={<small className="ws-owe-owing">{t.holds}</small>} facts={[way.who, transit.how === 'carrier' ? fill(t.heldBy, { v: [transit.holder, transit.code].filter(Boolean).join(' · ') }) : t.aTransfer, <span key="days" className={way.late ? 'text-warn' : undefined}>{fill(t.waitedFor, { n: way.days })}</span>, transit.expected ? fill(t.expectedFact, { d: day(transit.expected) }) : null, fill(t.sold, { d: day(transit.on) })]} />
      {transit.how === 'transfer' ? (
        <section className="ws-owe-part" aria-label={t.expectedDay}>
          <h3>{t.expectedDay}</h3>
          <div className="ws-owe-form">
            <DateField label={t.expectedDay} value={toDay(expected)} onChange={(date) => { setExpectedDay(date ? toDateKey(date) : ''); setExpectedErr('') }} />
            {expectedErr ? <p className="text-crit" role="alert">{expectedErr}</p> : null}
            <div className="ws-owe-pair">
              {transit.expected ? <Button variant="ghost" onClick={() => saveExpected(undefined)}>{t.expectedClear}</Button> : <span />}
              <Button variant="outline" disabled={!expected || expected === (transit.expected ?? '')} onClick={() => saveExpected(expected)}>{t.expectedSave}</Button>
            </div>
          </div>
        </section>
      ) : null}
      <section className="ws-owe-part" aria-label={t.chase}>
        <h3>{t.chase}</h3>
        <Chips label={t.chase} options={options} value={how} className="ws-owe-chips"
          onValueChange={value => { setDoing(null); setHow(value as typeof how) }} />
        {how && <div className="ws-owe-form">
          <DateField value={toDay(again)} onChange={date => setAgain(date ? toDateKey(date) : '')} label={t.again} />
          <Field label={t.note}>{props => <Input {...props} onChange={e => setWords(e.target.value)} value={words} />}</Field>
          <Button onClick={keep} variant="outline">{t.keepChase}</Button>
        </div>}
      </section>
      {doing === 'here' ? <section className="ws-owe-part"><h3>{t.where}</h3><SegmentedControl label={t.where} value={into} onValueChange={(to) => setInto(to as typeof into)} options={[{ value: 'transfer', label: t.transfer }, { value: 'cash', label: t.cash }]} />{wrong ? <p className="text-crit" role="alert">{wrong}</p> : null}</section> : null}
      {doing === 'off' ? <section className="ws-owe-part"><Field label={t.offWhy}>{(props) => <Input {...props} value={words} onChange={(event) => setWords(event.target.value)} />}</Field></section> : null}
      {transit.chased?.length ? <div className="ds-folds"><Fold title={t.history} says={String(transit.chased.length)}><Lines label={t.history}>{[...transit.chased].reverse().map((one) => <Line key={one.id} name={chasedBy(t, one.how)} hint={[day(dayKey(one.at)), people.get(one.by ?? '')?.name, one.words].filter(Boolean).join(' · ')} />)}</Lines></Fold></div> : null}
      <ThingFoot asks={!!doing}>
        <MoreMenu label={t.more} items={[!!paper && { id: 'open', label: fill(t.paperOpen, { n: way.number }), icon: <ExternalLink aria-hidden="true" />, render: <a href={to(transit.bill ? 'money' : 'orders', paper)} /> }, { id: 'off', label: t.off, icon: <Ban aria-hidden="true" />, separated: true, onSelect: () => { setDoing('off'); setHow(''); setWords('') } }]} />
        {doing ? <Button variant="ghost" onClick={() => setDoing(null)}>{t.close}</Button> : null}
        {doing === 'off' ? <Button disabled={!words.trim()} onClick={never}>{t.off}</Button> : <Button onClick={doing === 'here' ? here : () => { setDoing('here'); setHow('') }}>{t.arrived}</Button>}
      </ThingFoot>
    </Paper>
  )
}
/** It came, or somebody said it will not, while the drawer was open. */
export const WayGone = ({ onBack }: { onBack?: () => void }) => { const t = useT(); return <NotHere bare title={t.wayNone} back={['debts', 'way']} {...(onBack ? { onBack } : {})} backLabel={t.way} /> }
