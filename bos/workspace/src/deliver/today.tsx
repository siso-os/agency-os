// origin: a partner's screen, drawn in our own hand. What goes out today: how many on top and by what has to be done with them, then each order with the button for
// its next step. A scanner packs a parcel and, scanned again, hands it over. Under it what came back and waits for the store.
import { ListEnd } from '../base/work-ends.tsx'
import { useState } from 'react'
import { Button, SearchInput, SegmentedControl, StateNotice, useToast } from '@siso-blocks/bos/ui'
import { best, ConfirmDialog, DataTable, FilterGroup, FilterMenu, RowMenu, ScanMany, scanSound, useScanAnywhere, type DeskColumn } from '@siso-blocks/bos/desk'
import { useBox, useHouse } from '../base/box.ts'
import { Top, Two } from '../base/list.tsx'
import type { Parcel } from '../base/model.ts'
import { go } from '../base/words.ts'
import { Things, usePictures } from '../orders/things.tsx'
import { numbered } from '../till/said.ts'
import { mayGo, move, pack } from './acts.ts'
import { DOES, placeOf, type Do, type Task } from './day.ts'
import { carrierOf, carriersOf, ownName } from './parcel.ts'
import { Waits } from './parts.tsx'
import { day, form, fill, noSays, useT } from './say.ts'
import { useMoney, type Deliveries } from './use.ts'

/** Handed to a carrier it is with them; with our own driver it is out for the door. */
export const handsTo = (one: Pick<Parcel, 'carrier'>) => (one.carrier === 'own' ? 'out' as const : 'taken' as const)
export function DayPage({ all: { tasks, back, today } }: { all: Deliveries }) {
  const box = useBox(), t = useT(), house = useHouse(), { lang } = house, money = useMoney(), pictures = usePictures(), { toast } = useToast(), [show, setShow] = useState<Do | ''>(''), [when, setWhen] = useState<'soon' | 'later' | ''>(''), [by, setBy] = useState(''), [q, setQ] = useState(''), [asks, setAsks] = useState(false)
  const now = tasks.filter((one) => !one.ahead), names = { make: t.toMake, pack: t.toPack, hand: t.toHand }, who = (id: string) => (id === 'own' ? ownName(lang, carrierOf(house, id).name) : carrierOf(house, id).name), later = tasks.filter((one) => one.ahead), shown = when || (now.length ? 'soon' : 'later')
  const some = (shown === 'later' ? later : now).filter((one) => (!show || one.do === show) && (!by || one.parcel?.carrier === by)), rows = q.trim() ? best(q.trim(), some, (one) => ({ label: one.order.who, codes: [one.order.number, one.parcel?.number, one.parcel?.code], more: [placeOf(one.order), ...one.order.lines.map((line) => line.words)] })) : some, ready = rows.filter((one) => one.do === 'hand')
  const wrong = (id: string, to: Parcel): string | undefined => { const no = mayGo(box, id, handsTo(to)); return no ? noSays(lang, no) : undefined }
  const hand = (one: Parcel): boolean => { const no = move(box, one.id, handsTo(one)); if (no) toast({ type: 'error', title: fill(t.scanStop, { n: one.number, why: noSays(lang, no) }) }); return !no }
  const step = ({ order, parcel, do: next }: Task) => { if (next === 'make' || !parcel) { go('deliver', 'make', order.id); return } if (next === 'pack') { const no = pack(box, parcel.id); toast(no ? { type: 'error', title: noSays(lang, no) } : { type: 'success', title: fill(t.packed, { n: parcel.number }) }); return } if (hand(parcel)) toast({ type: 'success', title: fill(t.handed, { n: parcel.number }) }) }
  /** Scanned once it is packed, scanned again it goes. */
  const hear = (said: string): string => {
    const code = said.trim().toLowerCase(), task = tasks.find((one) => [one.parcel?.code, one.parcel?.number].some((each) => each?.toLowerCase() === code)), parcel = task?.parcel; if (!parcel) throw new Error(fill(t.scanNone, { n: said }))
    const no = task.do === 'pack' ? pack(box, parcel.id) : move(box, parcel.id, handsTo(parcel)); if (no) throw new Error(fill(t.scanStop, { n: parcel.number, why: noSays(lang, no) }))
    return fill(task.do === 'pack' ? t.scanned : t.handed, { n: parcel.number })
  }
  useScanAnywhere((code) => { try { const title = hear(code); scanSound(true); toast({ type: 'success', title }) } catch (error) { scanSound(false); toast({ type: 'error', title: error instanceof Error ? error.message : String(error) }) } })
  const columns: DeskColumn<Task>[] = [
    { id: 'who', header: t.to, sortable: false, value: ({ order }) => order.who, cell: ({ order, parcel }) => <Two who={order.who || order.number} top={order.who || order.number} under={[order.number, parcel ? who(parcel.carrier) : placeOf(order)].filter(Boolean).join(' · ')} /> },
    { id: 'what', header: t.inside, sortable: false, priority: 3, cell: ({ order }) => <Things lines={order.lines} pictures={pictures} /> },
    { id: 'day', header: t.on, sortable: false, priority: 2, value: ({ order }) => order.day, cell: ({ order, late }) => (order.day ? <span className={late ? 'text-crit' : 'text-muted-foreground'}>{late ? `${t.late}, ` : ''}{order.day === today ? t.today : day(order.day)}{order.time ? ` ${order.time}` : ''}</span> : null) },
    { id: 'cod', header: t.collect, numeric: true, sortable: false, phone: 'sub', value: ({ parcel }) => parcel?.cod, cell: ({ parcel }) => (parcel?.cod ? <span className="ws-dlv-sum">{money(parcel.cod, parcel.currency)}</span> : null) },
    { id: 'do', header: <span className="sr-only">{t.what_}</span>, numeric: true, sortable: false, phone: 'end', cell: (one) => <span className="ws-dlv-do"><Button variant="outline" size="sm" disabled={!!one.parcel && one.do === 'hand' && !!wrong(one.parcel.id, one.parcel)} onClick={() => step(one)}>{{ make: t.make, pack: t.pack, hand: t.hand }[one.do]}</Button><RowMenu items={[{ id: 'order', label: t.order, onSelect: () => go('orders', one.order.id) }, { id: 'slip', label: t.slip, onSelect: () => go('print', 'order', one.order.id, 'delivery') }]} /></span> },
  ]
  const finishedToday = box.all('parcel').some((one) => one.steps.some((each) => each.on === today && (each.to === 'taken' || each.to === 'out' || each.to === 'over')))
  if (!tasks.length && !back.length) return <ListEnd place="delivery" state={finishedToday ? 'done' : 'new'} line={t.nothing} action={<button type="button" onClick={() => go('orders')}>{t.ordered}</button>} />
  const parts = DOES.map((id) => ({ id, sum: now.filter((one) => one.do === id).length, shown: numbered(now.filter((one) => one.do === id).length), says: names[id].toLowerCase(), tone: ({ make: 'warn', pack: 'action', hand: 'ok' } as const)[id], go: () => { setWhen('soon'); setShow(show === id ? '' : id) } }))
  const late = now.filter((one) => one.late).length
  return (
    <div className="ws-dlv-part">
      {now.length ? <Top figure={numbered(now.length)} says={form(now.length, t.goOut)} parts={parts} {...(late ? { line: <span className="text-crit">{fill(t.lateMany, { n: numbered(late) })}</span> } : {})} /> : null}
      {back.length ? <Waits list={back} /> : null}
      {tasks.length ? <>
        <div className="dk-tools" role="group" aria-label={t.today}>
          <SearchInput value={q} onValueChange={setQ} label={t.find} placeholder={t.find} />
          {now.length && later.length ? <div className="ws-dlv-views"><SegmentedControl label={t.show} value={shown} onValueChange={(to) => { setWhen(to as 'soon' | 'later'); setShow('') }} options={[{ value: 'soon', label: `${t.soon} ${numbered(now.length)}` }, { value: 'later', label: `${t.later} ${numbered(later.length)}` }]} /></div> : null}
          <FilterMenu count={Number(!!by) + Number(!!show)} onClear={() => { setBy(''); setShow('') }}>{shown === 'soon' ? <FilterGroup name={t.what_} value={show} onValueChange={(to) => setShow(to as Do | '')} options={DOES.map((value) => ({ value, label: names[value], count: now.filter((one) => one.do === value).length }))} /> : null}<FilterGroup name={t.who_} value={by} onValueChange={setBy} options={carriersOf(house).map((one) => ({ value: one.id, label: who(one.id), count: tasks.filter((each) => each.parcel?.carrier === one.id).length }))} /></FilterMenu>
          <ScanMany onScan={hear} label={t.scan} title={t.scanLine} />
          {show === 'hand' && ready.length > 1 ? <Button onClick={() => setAsks(true)}>{fill(t.handMany, { n: numbered(ready.length) })}</Button> : null}
        </div>
        {rows.length ? <DataTable<Task> label={t.today} columns={columns} rows={rows} rowKey={({ order }) => order.id} columnFilters={false} state="ready" onOpen={({ order, parcel }) => (parcel ? go('deliver', 'at', parcel.id) : go('deliver', 'make', order.id))} /> : <StateNotice kind="no-results" title={t.noneSuch} action={<Button variant="outline" onClick={() => { setQ(''); setBy(''); setShow('') }}>{t.clear}</Button>} />}
      </> : null}
      <ConfirmDialog open={asks} onOpenChange={setAsks} title={fill(t.handAsk, { n: numbered(ready.length), who: [...new Set(ready.map((one) => who(one.parcel!.carrier)))].join(', ') })} confirmLabel={t.hand} onConfirm={() => { const went = ready.filter((one) => hand(one.parcel!)).length; setAsks(false); if (went) toast({ type: 'success', title: fill(t.manyDone, { n: numbered(went) }) }) }} />
    </div>
  )
}
