// origin: siso build. One record on a full page: where it stands, whose it is, what has been paid and everything that has happened to it.
import { useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { Button, formatMoney, formatVnDate, vnDateKey } from '@siso-blocks/ui'
import { CustomerCard, Face, Facts, PaymentProgress, StageRail, TimelineFeed, type TimelineFeedEntry } from '@siso-blocks/bos'
import { dayAt, hoursAgo } from '../business.ts'
import { useDesk } from '../desk.tsx'
import { Panel, Two } from './bits.tsx'

export function Record({ id }: { id: string }) {
  const desk = useDesk(), { b, t, me } = desk, rec = desk.recs.find((one) => one.id === id)
  const [said, setSaid] = useState<TimelineFeedEntry[]>([])
  if (!rec) return <Panel><p className="st-none">{t.nothing}</p></Panel>
  const at = b.stages.findIndex((one) => one.id === rec.stage), next = b.stages[at + 1], with_ = desk.person(rec.by), actor = (who: typeof with_) => ({ id: who.id, name: who.name, avatar: desk.photo(who.id) })
  const story: TimelineFeedEntry[] = [
    ...said,
    ...(at > 0 ? [{ id: 'move', kind: 'change' as const, actor: actor(with_), at: hoursAgo(3), summary: `${t.moved} ${b.stages[at]!.label}`, changes: [{ field: t.stage, before: b.stages[at - 1]!.label, after: b.stages[at]!.label }] }] : []),
    { id: 'call', kind: 'comment', actor: actor(b.people[2] ?? me), at: hoursAgo(20), summary: `${(b.people[2] ?? me).name} ${t.note}` },
    { id: 'made', kind: 'system', actor: { id: 'system', name: b.name, kind: 'system' }, at: hoursAgo(52), summary: `${t.received}: ${rec.who}` },
  ]
  return (
    <>
      <header className="st-rec">
        {rec.picture ? <img src={rec.picture} alt="" /> : <span className="st-rec-mark" aria-hidden="true">{b.thing.icon}</span>}
        <div><p>{rec.id}{rec.tag ? ` · ${rec.tag}` : ''}</p><h1>{rec.title}</h1></div>
        {next ? <Button onClick={() => { desk.move(rec.id, next.id); desk.say(`${t.moved} ${next.label}`, rec.title) }}>{next.label}<ArrowRight aria-hidden="true" /></Button> : null}
      </header>
      <Panel><StageRail label={t.stage} current={rec.stage} stages={b.stages.map((one, i) => ({ id: one.id, name: one.label, kind: one.kind === 'done' ? 'done' : i ? 'open' : 'start' }))} /></Panel>
      <Two side={<>
        <CustomerCard code={`C-${String(100 + rec.who.length * 7)}`} name={rec.who} debt={Math.round(rec.value * (1 - (rec.paid ?? 0)))} orders={3 + (rec.who.length % 9)} lastOrderAt={dayAt(-rec.who.length)} formatDate={formatVnDate} />
        <Panel title={t.payment}><PaymentProgress total={rec.value} paid={Math.round(rec.value * (rec.paid ?? 0))} dueDate={dayAt(Math.max(rec.day, 3))} today={vnDateKey()} /></Panel>
      </>}>
        <Panel title={t.about}><Facts rows={[[t.withWho, <span className="st-who" key="w"><Face name={with_.name} src={desk.photo(with_.id)} size={24} />{with_.name}</span>], [t.due, `${formatVnDate(dayAt(rec.day))}${rec.time ? `, ${rec.time}` : ''}`], [t.value, formatMoney(rec.value)], [t.stage, desk.mark(rec)]]} /></Panel>
        <TimelineFeed title={t.story} entries={story} mentions={b.people.map((one) => ({ id: one.id, name: one.name })) as never} onComment={(text) => setSaid((now) => [{ id: `said-${now.length}`, kind: 'comment', actor: actor(me), at: new Date().toISOString(), summary: text }, ...now])} />
      </Two>
    </>
  )
}
