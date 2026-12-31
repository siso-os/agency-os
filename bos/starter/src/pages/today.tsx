// origin: siso build. The first page: what waits for this person, what comes next, how the business stands, and the one thing only this trade has.
import { Suspense, lazy } from 'react'
import { Plus } from 'lucide-react'
import { Button, intlLocale, vnDateKey } from '@siso-blocks/ui'
import { ApprovalCard, Backdrop, DayAgenda, DayHero, FigureRow, WinsCard, WorkQueue, type WorkRow } from '@siso-blocks/bos'
import { calledBy, dayAt, hoursAgo } from '../business.ts'
import { useDesk } from '../desk.tsx'
import { Panel, Two } from './bits.tsx'

// The charts are the heaviest thing here, so the words and the work stand before they come.
const Takings = lazy(() => import('./takings.tsx'))

export function Today({ onNew }: { onNew: () => void }) {
  const desk = useDesk(), { b, t, me, recs, asks } = desk, today = vnDateKey(), hour = new Date().getHours()
  const open = recs.filter((one) => b.stages.find((stage) => stage.id === one.stage)?.kind !== 'done')
  const rows: WorkRow[] = [...open].sort((a, z) => a.day - z.day).slice(0, 7).map((one) => ({ id: one.id, title: `${one.who} · ${one.title}`, note: one.id, icon: b.thing.icon, day: dayAt(one.day), days: one.day, time: one.time, late: one.day < 0, state: desk.mark(one), href: desk.href(`work/${one.id}`) }))
  return (
    <>
      <DayHero title={`${hour < 12 ? t.morning : hour < 18 ? t.afternoon : t.evening}, ${calledBy(me.name, b.lang)}`}
        date={new Date(`${today}T00:00:00Z`).toLocaleDateString(intlLocale(b.lang), { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })} clear={t.clear}
        lines={[{ id: 'late', count: open.filter((one) => one.day < 0).length, label: t.late, tone: 'crit', href: desk.href('work') }, { id: 'yes', count: asks.length, label: t.yes, tone: 'warn', href: '#asks' },
          { id: 'day', count: open.filter((one) => one.day === 0).length, label: t.dueToday, href: desk.href('work') }, { id: 'soon', count: open.filter((one) => one.day > 0 && one.day < 7).length, label: t.soon, href: desk.href('work') }].map((one) => (one.href === '#asks' ? { ...one, href: undefined, onOpen: () => document.getElementById('asks')?.scrollIntoView({ behavior: 'smooth' }) } : one)) as never}
        actions={<Button onClick={onNew}><Plus aria-hidden="true" />{b.thing.add}</Button>} cover={<Backdrop value={desk.ground} preview quiet="start" />} />
      <FigureRow figures={b.figures(desk)} />
      <Two side={<>
        {b.own?.(desk)}
        <Panel title={t.day}><DayAgenda date={today} events={b.agenda} now={new Date().toTimeString().slice(0, 5)} /></Panel>
        <Panel><WinsCard standing={desk.game.mine} href={desk.href('wins')} /></Panel>
      </>}>
        {asks.length ? <Panel flat title={t.waits}><div className="st-asks" id="asks">{asks.map((ask) => (
          <ApprovalCard key={ask.id} title={ask.title} kind={ask.kind} amount={ask.amount} requestedBy={desk.person(ask.by).name} requestedAt={hoursAgo(ask.hoursAgo)} reason={ask.reason} me={me.name}
            onApprove={() => { desk.answer(ask.id); desk.say(t.approved, ask.title) }} onReject={() => { desk.answer(ask.id); desk.say(t.refused, ask.title) }} />
        ))}</div></Panel> : null}
        <Panel title={t.next} more={{ label: t.all, href: desk.href('work') }}><WorkQueue rows={rows} clear={t.clear} /></Panel>
        <Panel title={b.takings.title}>
          <Suspense fallback={<div style={{ height: 230 }} aria-busy="true" />}><Takings /></Suspense>
        </Panel>
      </Two>
    </>
  )
}
