// origin: a partner's screen, drawn in our own hand. The money carriers took at the door and still hold: all of it on top and whose it is, then parcel by parcel,
// those first that have to be asked after, with the last day to complain.
import { useState } from 'react'
import { SearchInput, SegmentedControl, StateNotice, Button } from '@siso-blocks/bos/ui'
import { best, DataTable, type DeskColumn } from '@siso-blocks/bos/desk'
import { useHouse } from '../base/box.ts'
import { Top, Two } from '../base/list.tsx'
import type { Tone } from '../base/model.ts'
import { Nothing } from '../base/nothing.tsx'
import { go } from '../base/words.ts'
import { exact, numbered } from '../till/said.ts'
import { holders, type Held } from './held.ts'
import { ownName } from './parcel.ts'
import { day, fill, useT } from './say.ts'
import { useMoney, type Deliveries } from './use.ts'

const TONES: Tone[] = ['action', 'info', 'warn', 'ok', 'neutral']
export function HeldPage({ all: { held } }: { all: Deliveries }) {
  const t = useT(), { lang, currency } = useHouse(), money = useMoney(), [q, setQ] = useState(''), [by, setBy] = useState(''), [due, setDue] = useState(''), who = (one: Held) => (one.carrier.id === 'own' ? ownName(lang, one.carrier.name) : one.carrier.name), all = holders(held, currency), sum = all.reduce((n, one) => n + one.left, 0), past = held.filter((one) => one.level === 'past').length
  const some = held.filter((one) => (!by || one.carrier.id === by) && (!due || one.due)), rows = q.trim() ? best(q.trim(), some, (one) => ({ label: one.parcel.to.name, codes: [one.parcel.number, one.parcel.code], more: [who(one)] })) : some
  const columns: DeskColumn<Held>[] = [
    { id: 'who', header: t.who_, sortable: false, value: who, cell: (one) => <Two who={who(one)} top={who(one)} under={[one.parcel.number, one.parcel.to.name].join(' · ')} /> },
    { id: 'left', header: t.held, numeric: true, sortable: true, phone: 'end', value: (one) => one.left, cell: (one) => <span className="ws-dlv-sum">{money(one.left, one.parcel.currency)}</span> },
    { id: 'days', header: t.waited, numeric: true, sortable: true, priority: 3, value: (one) => one.days, cell: (one) => <span className="text-muted-foreground">{one.days ? (one.days === 1 ? t.day1 : fill(t.days, { n: one.days })) : t.day0}</span> },
    { id: 'by', header: t.claim, sortable: true, phone: 'sub', value: (one) => one.by, cell: (one) => <span className={one.level === 'past' ? 'text-crit' : one.level === 'last' ? 'text-warn' : 'text-muted-foreground'}>{one.level === 'past' ? fill(t.wasDue, { d: day(one.by) }) : one.level === 'last' ? t.last : fill(t.by_, { d: day(one.by) })}</span> },
    { id: 'chased', header: t.asked, sortable: false, priority: 2, cell: (one) => { const n = one.transit.chased?.length ?? 0; return <span className="text-muted-foreground">{n ? (n === 1 ? t.chasedOne : fill(t.chased, { n })) : t.chaseNone}</span> } },
  ]
  if (!held.length) return <Nothing under scene="payday" title={t.none} line={t.noneLine} />
  return (
    <div className="ws-dlv-part">
      <Top figure={exact(sum, currency)} says={t.heldAll} parts={all.map((one, n) => ({ id: one.carrier.id, sum: one.left, shown: money(one.left), says: one.carrier.id === 'own' ? ownName(lang, one.carrier.name) : one.carrier.name, tone: TONES[n % TONES.length]!, go: () => setBy(by === one.carrier.id ? '' : one.carrier.id) }))} {...(past ? { line: <span className="text-crit">{fill(past === 1 ? t.pastOne : t.past, { n: numbered(past) })}</span> } : {})} />
      <div className="dk-tools" role="group" aria-label={t.money}>
        <SearchInput value={q} onValueChange={setQ} label={t.find} placeholder={t.find} />
        <div className="ws-dlv-views"><SegmentedControl label={t.show} value={due} onValueChange={setDue} options={[{ value: '', label: `${t.every} ${numbered(held.length)}` }, { value: 'due', label: `${t.due} ${numbered(held.filter((one) => one.due).length)}` }]} /></div>
        {by ? <Button variant="outline" size="sm" onClick={() => setBy('')}>{t.clear}</Button> : null}
      </div>
      {rows.length ? <DataTable<Held> label={t.money} columns={columns} rows={rows} rowKey={(one) => one.parcel.id} columnFilters={false} state="ready" onOpen={(one) => go('deliver', 'money', one.parcel.id)} /> : <StateNotice kind="no-results" title={t.noneSuch} action={<Button variant="outline" onClick={() => { setQ(''); setBy(''); setDue('') }}>{t.clear}</Button>} />}
    </div>
  )
}
