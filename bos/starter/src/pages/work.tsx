// origin: siso build. The records the business runs on, three ways: a list to search and sort, a board to carry them along, a calendar.
import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Button, SegmentedControl, formatMoney, formatMoneyShort, formatVnDate, type Column } from '@siso-blocks/ui'
import { CalendarBoard, Face, StageBoard, WorkList } from '@siso-blocks/bos'
import { dayAt, momentAt, type Rec } from '../business.ts'
import { useDesk } from '../desk.tsx'
import { Head, Panel } from './bits.tsx'

type View = 'list' | 'board' | 'calendar'
export function Work({ onNew }: { onNew: (stage?: string) => void }) {
  const desk = useDesk(), { b, t, recs } = desk
  const [view, setView] = useState<View>(() => (['board', 'calendar'].includes(location.hash.split('?')[1] ?? '') ? location.hash.split('?')[1] as View : 'list'))
  const stage = (id: string) => b.stages.find((one) => one.id === id)!, open = (rec: { id: string }) => desk.go(`work/${rec.id}`)
  const due = (rec: Rec) => (rec.day < 0 && stage(rec.stage).kind !== 'done' ? 'crit' : rec.day === 0 ? 'warn' : 'quiet') as 'crit' | 'warn' | 'quiet'
  const columns: Column<Rec>[] = [
    { id: 'title', header: b.thing.one, sortable: true, cell: (r) => <span className="st-cell"><b>{r.title}</b><small>{r.id}</small></span> },
    { id: 'who', header: b.buyer.one, sortable: true, phone: 'sub' },
    { id: 'stage', header: t.stage, sortable: true, phone: 'sub', cell: (r) => desk.mark(r) },
    { id: 'by', header: t.withWho, sortable: true, priority: 2, cell: (r) => <span className="st-who"><Face name={desk.person(r.by).name} src={desk.photo(r.by)} size={24} />{desk.person(r.by).name}</span> },
    { id: 'day', header: t.due, sortable: true, priority: 2, cell: (r) => <span data-late={due(r) === 'crit' || undefined} className="st-day">{formatVnDate(dayAt(r.day))}</span> },
    { id: 'value', header: t.value, numeric: true, sortable: true, phone: 'end', cell: (r) => formatMoney(r.value) },
  ]
  return (
    <>
      <Head title={b.thing.many} note={`${recs.length} · ${formatMoneyShort(recs.reduce((sum, one) => sum + one.value, 0))}`}>
        <SegmentedControl label={b.thing.many} value={view} onValueChange={(next) => setView(next as View)} options={[{ value: 'list', label: t.list }, { value: 'board', label: t.board }, { value: 'calendar', label: t.calendar }]} />
        <Button onClick={() => onNew()}><Plus aria-hidden="true" />{b.thing.add}</Button>
      </Head>
      {view === 'list' ? <WorkList rows={recs} columns={columns} rowKey={(r) => r.id} label={b.thing.many} pageSize={12} onOpen={open} words={(r) => [r.id, r.tag, desk.person(r.by).name]}
        facets={[{ id: 'stage', name: t.stage, of: (r) => r.stage, options: b.stages.map((one) => ({ value: one.id, label: one.label })) }, { id: 'by', name: t.withWho, of: (r) => desk.person(r.by).name }]} /> : null}
      {view === 'board' ? <StageBoard stages={b.stages} sum={formatMoneyShort} onOpen={open} onAdd={(id) => onNew(id)} onMove={(card, to, before) => { desk.move(card.id, to, before); if (card.stage !== to) desk.say(`${t.moved} ${stage(to).label}`, card.title) }}
        cards={recs.map((r) => ({ id: r.id, stage: r.stage, title: r.title, line: r.who, who: desk.person(r.by).name, photo: desk.photo(r.by), value: r.value, picture: r.picture, tags: r.tag ? [r.tag] : undefined, due: { text: formatVnDate(dayAt(r.day)), tone: due(r) } }))} /> : null}
      {view === 'calendar' ? <Panel bare><CalendarBoard resources={b.people.map((one) => ({ id: one.id, name: one.name, role: one.role, avatar: desk.photo(one.id) }))} anchorDay={dayAt(0)} startHour={7} endHour={21} defaultTimeZone={b.zone} timeZones={[b.zone]} initialView="week" title=""
        events={recs.map((r) => ({ id: r.id, title: `${r.who} · ${r.title}`, start: momentAt(r.day, r.time), end: momentAt(r.day, r.ends ?? (r.time ? `${String(Number(r.time.slice(0, 2)) + 1).padStart(2, '0')}${r.time.slice(2)}` : '10:00')), resourceId: r.by, allDay: !r.time, refCode: r.id, tone: due(r) === 'crit' ? 'crit' : stage(r.stage).kind === 'done' ? 'ok' : 'action' }))} /></Panel> : null}
    </>
  )
}
