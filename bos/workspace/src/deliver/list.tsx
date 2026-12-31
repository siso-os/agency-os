// origin: a partner's screen, drawn in our own hand. Every parcel there is: how many are between us and a door on top, then the list, those first.
import { useState } from 'react'
import { SearchInput, SegmentedControl, StateNotice, Button } from '@siso-blocks/bos/ui'
import { best, DataTable, FilterGroup, FilterMenu, type DeskColumn } from '@siso-blocks/bos/desk'
import { useHouse } from '../base/box.ts'
import { Top, Two } from '../base/list.tsx'
import type { Parcel, ParcelState } from '../base/model.ts'
import { Nothing } from '../base/nothing.tsx'
import { go } from '../base/words.ts'
import { numbered } from '../till/said.ts'
import { carrierOf, carriersOf, isGoing, ownName, STATES } from './parcel.ts'
import { State } from './parts.tsx'
import { day, form, stateSays, useT } from './say.ts'
import { useMoney, type Deliveries } from './use.ts'

type Show = 'way' | 'over' | 'all'
const fits = (one: Parcel, show: Show) => show === 'all' || (show === 'way' ? isGoing(one) : one.state === 'over')
export function ListPage({ all: { all } }: { all: Deliveries }) {
  const t = useT(), house = useHouse(), { lang } = house, money = useMoney(), [q, setQ] = useState(''), [show, setShow] = useState<Show>('all'), [state, setState] = useState(''), [by, setBy] = useState('')
  const who = (id: string) => (id === 'own' ? ownName(lang, carrierOf(house, id).name) : carrierOf(house, id).name), some = all.filter((one) => fits(one, show) && (!state || one.state === state) && (!by || one.carrier === by)), rows = q.trim() ? best(q.trim(), some, (one) => ({ label: one.to.name, codes: [one.number, one.code], more: [one.to.place, who(one.carrier)] })) : some
  const going = all.filter(isGoing), tone = { taken: 'info', out: 'action' } as const
  const columns: DeskColumn<Parcel>[] = [
    { id: 'who', header: t.to, sortable: false, value: (one) => one.to.name, cell: (one) => <Two who={one.to.name} top={one.to.name} under={[one.number, who(one.carrier), one.code].filter(Boolean).join(' · ')} /> },
    { id: 'state', header: t.way, sortable: false, phone: 'end', value: (one) => one.state, cell: (one) => <State one={one} /> },
    { id: 'on', header: t.on, sortable: true, priority: 2, value: (one) => one.steps.at(-1)?.on, cell: (one) => <span className="text-muted-foreground">{day(one.steps.at(-1)!.on)}</span> },
    { id: 'cod', header: t.collect, numeric: true, sortable: true, priority: 3, value: (one) => one.cod, cell: (one) => (one.cod ? <span className="ws-dlv-sum">{money(one.cod, one.currency)}</span> : null) },
  ]
  if (!all.length) return <Nothing under scene="out-for-delivery" title={t.noParcel} line={t.nothingLine}><Button onClick={() => go('orders')}>{t.ordered}</Button></Nothing>
  return (
    <div className="ws-dlv-part">
      <Top figure={numbered(going.length)} says={form(going.length, t.onWay)} parts={(['taken', 'out'] as const).map((id) => { const n = going.filter((one) => one.state === id).length; return { id, sum: n, shown: numbered(n), says: stateSays(lang, { state: id }).label.toLowerCase(), tone: tone[id], go: () => { setShow('way'); setState(id) } } })} />
      <div className="dk-tools" role="group" aria-label={t.all}>
        <SearchInput value={q} onValueChange={setQ} label={t.find} placeholder={t.find} />
        <div className="ws-dlv-views"><SegmentedControl label={t.show} value={show} onValueChange={(to) => { setShow(to as Show); setState('') }} options={(['all', 'way', 'over'] as const).map((value) => ({ value, label: `${{ all: t.every, way: t.under, over: t.over }[value]} ${numbered(all.filter((one) => fits(one, value)).length)}` }))} /></div>
        <FilterMenu count={Number(!!state) + Number(!!by)} onClear={() => { setState(''); setBy('') }}>
          <FilterGroup name={t.way} value={state} onValueChange={(to) => { setState(to); setShow('all') }} options={STATES.flatMap((value: ParcelState) => { const n = all.filter((one) => one.state === value).length; return n ? [{ value, label: stateSays(lang, { state: value }).label, count: n }] : [] })} />
          <FilterGroup name={t.who_} value={by} onValueChange={setBy} options={carriersOf(house).map((one) => ({ value: one.id, label: who(one.id), count: all.filter((each) => each.carrier === one.id).length }))} />
        </FilterMenu>
      </div>
      {rows.length ? <DataTable<Parcel> label={t.all} columns={columns} rows={rows} rowKey={(one) => one.id} columnFilters={false} state="ready" onOpen={(one) => go('deliver', 'at', one.id)} /> : <StateNotice kind="no-results" title={t.noneSuch} action={<Button variant="outline" onClick={() => { setQ(''); setShow('all'); setState(''); setBy('') }}>{t.clear}</Button>} />}
    </div>
  )
}
