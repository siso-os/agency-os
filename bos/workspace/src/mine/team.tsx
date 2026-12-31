// origin: siso build. Your people beside each other: what each has, how full their week is, and what nobody has. Drag a card to give it to
// somebody else.
import { useMemo, useState, type PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { UserPlus, UserRoundX } from 'lucide-react'
import { useNow } from '@siso-blocks/bos'
import { Who } from '../agents/face.tsx'
import { useAll, useBox } from '../base/box.ts'
import { called } from '../base/called.ts'
import type { Person } from '../base/model.ts'
import { Glyph } from '../base/glyph.tsx'
import { Pop } from '../base/pop.tsx'
import { daysTo, to, words } from '../base/words.ts'
import { grip } from '../calendar/hands.ts'
import { offOn } from '../calendar/free.ts'
import { say } from '../calendar/say.ts'
import { PickPerson } from '../tables/fields.tsx'
import { dayAt, dayKey, num } from '../fields/api.ts'
import { Turn } from './day.tsx'
import { staffOf } from './staff.ts'
import { dayOf, handTo, loadOf, workOf, type Work } from './work.ts'

const useT = words(
  { title: 'This week', none: 'Nobody has it', give: 'Give to', of: 'of', h: 'h', d: 'd', today: 'Today', off: 'Off today', more: 'more', empty: 'Nothing yet' },
  { title: 'Tuần này', none: 'Chưa ai nhận', give: 'Giao cho', of: 'trên', h: 'giờ', d: 'ngày', today: 'Hôm nay', off: 'Hôm nay nghỉ', more: 'nữa', empty: 'Chưa có việc' },
)
interface Hold { one: Work; from: string | null; x: number; y: number; over?: string }
const SHOWN = 9
export default function Team() {
  const box = useBox(), t = useT(), now = useNow(60_000), people = useAll('person'), rows = useAll('row'), days = useAll('day'), leaves = useAll('leave'), tables = useAll('table'), [hold, setHold] = useState<Hold | null>(null)
  const { staff, loose } = useMemo(() => { const order = (some: Work[]) => some.filter((one) => one.of === 'row').sort((a, z) => ((dayOf(a) ?? '9') < (dayOf(z) ?? '9') ? -1 : 1)); return { staff: staffOf(box, box.me).map((person) => ({ person, work: order(workOf(box, person.id, now)), load: loadOf(box, person, now) })), loose: order(workOf(box, null, now)) } }, [box, now, people, rows, days, leaves, tables])
  const most = Math.max(60, ...staff.map(({ load }) => Math.max(load.minutes, load.of)))
  const take = (one: Work, from: string | null) => (event: PointerEvent<HTMLElement>) => {
    if ((event.target as Element).closest('button')) return
    let over: string | undefined
    grip(event, { onHold: () => setHold({ one, from, x: event.clientX, y: event.clientY }), onMove: ({ x, y }) => { over = [...document.querySelectorAll<HTMLElement>('.ws-my-people [data-who]')].find((each) => { const at = each.getBoundingClientRect(); return x >= at.left && x <= at.right && y >= at.top && y <= at.bottom })?.dataset.who; setHold({ one, from, x, y, over }) }, onDrop: () => { setHold(null); if (over !== undefined) handTo(box, one, from, over || null) }, onStop: () => setHold(null) })
  }
  const column = (id: string | null, work: Work[], person?: Person) => <Column key={id ?? ''} id={id} work={work} person={person} over={hold?.over === (id ?? '') && hold.from !== id} held={hold?.one.key} onTake={take} load={staff.find((one) => one.person.id === id)?.load} most={most} off={person && !!offOn(box, person, dayKey(now), dayKey(now))} />
  return (
    <div className="ws-my-people">
      <header><h1>{t.title}</h1><Turn at="team" /></header>
      <div className="ws-team-all">{loose.length || hold ? column(null, loose) : null}{staff.map(({ person, work }) => column(person.id, work, person))}</div>
      {hold ? createPortal(<div className="ws-ghost" style={{ translate: `${hold.x + 10}px ${hold.y - 20}px` }}>{hold.one.title}</div>, document.body) : null}
    </div>
  )
}
function Column({ id, work, person, load, most, over, held, off, onTake }: { id: string | null; work: Work[]; person?: Person; load?: ReturnType<typeof loadOf>; most: number; over: boolean; held?: string; off?: boolean; onTake: (one: Work, from: string | null) => (event: PointerEvent<HTMLElement>) => void }) {
  const box = useBox(), t = useT(), [all, setAll] = useState(false), h = (minutes: number) => num(Math.round(minutes / 30) / 2), much = !!load && load.minutes > load.of, today = dayKey(Date.now())
  return (
    <section data-who={id ?? ''} data-over={over || undefined} data-off={off || undefined} aria-label={person?.name ?? t.none}>
      <header>{person ? <Who person={person} size={52} /> : <i><UserRoundX aria-hidden="true" /></i>}<h2>{person ? <a href={to('people', person.id)}>{called(person)}</a> : t.none}{off ? <small>{t.off}</small> : null}</h2>
        {load ? <div data-much={much || undefined}><span className="ws-load" style={{ '--all': most } as object} aria-hidden="true"><i style={{ inlineSize: `${load.meetings / most * 100}%` }} /><i style={{ inlineSize: `${load.tasks / most * 100}%` }} /><s style={{ insetInlineStart: `${load.of / most * 100}%` }} /></span><p><b>{h(load.minutes)}</b> {t.of} {h(load.of)} {t.h}</p></div> : <div><p><b>{work.length}</b></p></div>}</header>
      <ul>{(all ? work : work.slice(0, SHOWN)).map((one) => { const day = dayOf(one), away = day ? daysTo(dayAt(day)) : 0; return (
        <li key={one.key} data-held={held === one.key || undefined} onPointerDown={onTake(one, id)}><a href={one.href} draggable={false}><b>{one.title}</b><small>{one.icon ? <Glyph icon={one.icon} size={14} /> : null}{day ? <time data-late={day < today || undefined}>{day < today ? `${-away} ${t.d}` : day === today ? t.today : say(dayAt(day), away < 7 ? { weekday: 'long' } : { day: 'numeric', month: 'short' })}</time> : one.where}</small></a>
          <Pop label={t.give} align="end" trigger={<button type="button" aria-label={`${t.give}: ${one.title}`}><UserPlus aria-hidden="true" /></button>}>{(close) => <PickPerson label={t.give} chosen={id ? [id] : []} onPick={(who) => { handTo(box, one, id, who === id ? null : who); close() }} />}</Pop></li>) })}</ul>
      {!work.length ? <p className="ws-none">{t.empty}</p> : null}
      {work.length > SHOWN && !all ? <button type="button" className="ws-quiet" onClick={() => setAll(true)}>{work.length - SHOWN} {t.more}</button> : null}
    </section>
  )
}
