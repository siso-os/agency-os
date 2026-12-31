// origin: siso build. One event as a page: its day as large as it can be, who comes, the page of its notes and the tasks that came of it.
import { useState } from 'react'
import { Wrench, ArrowLeft, FileText, Layers, ListTodo, Lock, MapPin, PencilLine, Repeat as Again, Trash2 } from 'lucide-react'
import { Dialog, DialogContent, useToast } from '@siso-blocks/bos/ui'
import { Who } from '../agents/face.tsx'
import { NotHere } from '../base/nothing.tsx'
import { useAll, useBox, useHouse, useMe, useOne, usePeople } from '../base/box.ts'
import { called } from '../base/called.ts'
import { WhoDid } from '../agents/who-did.tsx'
import type { Coming, Day } from '../base/model.ts'
import { TONE } from '../base/glyph.tsx'
import { hrefOf, rowName } from '../base/links.ts'
import { isOwner } from '../base/line.ts'
import { detailsFor } from './access.ts'
import { Do } from '../base/do.tsx'
import { dayStart, daysTo, go, to, words } from '../base/words.ts'
import { DocCard } from '../docs/card.tsx'
import { makeDoc } from '../docs/pages.ts'
import { write } from '../docs/door.ts'
import { Jot } from '../mine/jot.tsx'
import { isDone, dayKey, doneOf, setValue } from '../fields/values.ts'
import { Visitors } from '../outside/visitor.tsx'
import { change, takeOut, type Which } from './change.ts'
import { clashes } from './free.ts'
import { Answer } from './answer.tsx'
import { Clocks } from './clocks.tsx'
import { Clashes, EventForm, WhichOne } from './parts.tsx'
import { say, sayRepeat, sayWhen, upFirst } from './say.ts'
import { dayIn, lastMoment, repeats, timeBy, zoneOf } from './times.ts'

const useT = words(
  { back: 'Calendar', edit: 'Change', bin: 'Take it out', gone: 'This event is not here', secret: 'This one is private', yes: 'Coming', maybe: 'Maybe', no: 'Not coming', none: 'Awaiting reply', who: 'There', notes: 'Notes', begin: 'Begin the notes', tasks: 'Tasks', add: 'A task from this', goals: 'What it is about', said: 'What was said', next: 'Next', done: 'Done', today: 'today', out: 'Taken out' },
  { back: 'Lịch', edit: 'Sửa', bin: 'Bỏ khỏi lịch', gone: 'Không có sự kiện này', secret: 'Sự kiện riêng tư', yes: 'Có đến', maybe: 'Có thể', no: 'Không đến', none: 'Chưa trả lời', who: 'Người tham gia', notes: 'Ghi chép', begin: 'Bắt đầu ghi chép', tasks: 'Công việc', add: 'Việc cần làm sau buổi này', goals: 'Nội dung', said: 'Đã nói gì', next: 'Tiếp theo', done: 'Xong', today: 'hôm nay', out: 'Đã bỏ' },
)
export function EventPage({ id, onFind }: { id: string; onFind: (day: Day) => void }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), me = useMe(), people = usePeople(), rows = useAll('row'), { toast } = useToast(), [root] = id.split('~'), [edit, setEdit] = useState(false), [asks, setAsks] = useState<{ how: 'change' | 'out'; day?: Day } | null>(null)
  useOne('day', root!); useAll('day')
  const one = timeBy(box, id), key = one?.on ?? 'one', page = useOne('doc', one?.notes?.[key] ?? ''), back = <a data-up="" className="ws-quiet ws-event-back" href={to('calendar')}><ArrowLeft aria-hidden="true" />{t.back}</a>
  if (!one || !detailsFor(one,me)) return <NotHere title={t.gone} back={['calendar']} backLabel={t.back} />
  const again = repeats(one) && !!one.on, zone = zoneOf(box), last = lastMoment(one), long = dayStart(last) !== dayStart(one.start) && one.all, came = (is: Coming | undefined) => one.people.filter((who) => one.says?.[who] === is), groups = (one.says ? (['yes', 'maybe', undefined, 'no'] as const) : ([null] as const)).map((is) => ({ is, who: is === null ? one.people : came(is) })).filter((each) => each.who.length)
  const save = (day: Day, which?: Which) => { if (again && !which) return setAsks({ how: 'change', day }); const { root: _root, on: _on, id: _id, ...rest } = day as typeof one, now = change(box, one, rest, which); setEdit(false); setAsks(null); go('calendar', repeats(now) ? `${now.id}~${dayIn(day.start, zone)}` : now.id) }
  const bin = (which?: Which) => { if (again && !which) return setAsks({ how: 'out' }); go('calendar'); takeOut(box, one, which); toast({ title: `${t.out}: ${one.title}` }) }
  const begin = () => box.together(() => { const doc = makeDoc(box, { title: `${one.title}, ${say(one.start, { day: 'numeric', month: 'long' })}`, icon: 'FileText:action', ...(one.private ? { only: [...new Set([box.me, ...one.people])] } : {}), body: write(`${one.people.map((who) => `@[person:${who}]`).join(' ')}\n## ${t.goals}\n- ${one.about ?? ' '}\n## ${t.said}\n- \n## ${t.next}\n[ ] `) }); box.patch('day', one.root, { notes: { ...box.one('day', one.root)!.notes, [key]: doc.id } }); go('docs', doc.id) })
  const tasks = rows.filter((row) => row.from === one.id && !row.bin), off = daysTo(one.start), found = last > Date.now() ? clashes(box, { ...one, id: one.root, repeat: undefined }).filter((each) => !!each.book || each.who === box.me || one.by === box.me) : []
  return (
    <div className="ws-sheet ws-event-page" style={TONE[one.tone]}>
      {back}
      <header>
        <div className="ws-event-day" aria-hidden="true"><span>{say(one.start, { weekday: 'long' })}</span><strong>{new Date(one.start).getDate()}{long ? <i>–{new Date(last).getDate()}</i> : null}</strong><span>{say(one.start, { month: 'long' })}</span></div>
        <div><h1>{one.title}</h1>
          <p className="ws-event-at">{upFirst(sayWhen(one))}{off === 0 ? <span className="ws-tag" style={TONE.action}>{t.today}</span> : null}</p>
          <ul className="ws-event-facts">{again ? <li><Again aria-hidden="true" />{upFirst(sayRepeat(one.repeat, dayIn(box.one('day', one.root)!.start, zone), lang))}</li> : null}{one.place ? <li><MapPin aria-hidden="true" />{one.place}</li> : null}{one.books?.filter((book) => rowName(box, book) !== one.place).map((book) => <li key={book}><Layers aria-hidden="true" /><a className="ws-reach" href={hrefOf(box, { of: 'row', id: book })}>{rowName(box, book)}</a></li>)}{one.private ? <li><Lock aria-hidden="true" />{t.secret}</li> : null}{one.row ? <li><ListTodo aria-hidden="true" /><a className="ws-reach" href={hrefOf(box, { of: 'row', id: one.row })}>{rowName(box, one.row)}</a></li> : null}{box.all('errand').filter((each) => each.day === (one.root ?? id)).map((each) => <li key={each.id}><Wrench aria-hidden="true" /><a className="ws-reach" href={to('after', 'visit', each.id)}>{each.about || each.who}</a></li>)}</ul>
          {one.about ? <p className="ws-event-about">{one.about}</p> : null}
          {one.says && one.people.includes(me.id) ? <Answer day={{ ...one, id: one.root }} big /> : null}
          <Clocks day={one} /><Clashes found={found} /></div>
        {one.by === me.id || isOwner(me) ? <div className="ws-event-do"><button type="button" className="ws-quiet" data-danger="" aria-label={t.bin} title={t.bin} onClick={() => bin()}><Trash2 aria-hidden="true" /></button><Do data-square="" icon={<PencilLine aria-hidden="true" />} label={t.edit} onClick={() => setEdit(true)} /></div> : null}
      </header>
      <section className="ws-event-who">{groups.map(({ is, who }) => <div key={is ?? 'none'} data-is={is ?? 'none'}><h2>{is === null ? t.who : is ? t[is] : t.none}<small>{who.length}</small></h2><ul>{who.map((each) => <li key={each}><a href={hrefOf(box, { of: 'person', id: each })}><Who person={people.get(each)} size={52} /><span>{called(people.get(each))}</span></a></li>)}</ul></div>)}</section>
      <Visitors day={one.root} />
      <div className="ws-event-more">
        <section><h2>{t.notes}</h2>{page && !page.bin ? <DocCard doc={page} /> : one.by === me.id || isOwner(me) ? <button type="button" className="ws-event-notes" onClick={begin}><FileText aria-hidden="true" />{t.begin}</button> : null}</section>
        <section><h2>{t.tasks}{tasks.length ? <small>{tasks.length}</small> : null}</h2>
          {tasks.length ? <ul className="ws-due">{tasks.map((row) => { const table = box.one('table', row.table)!, done = doneOf(table), over = isDone(table, row); return <li key={row.id} data-done={over || undefined}><button type="button" className="ws-tick" data-on={over || undefined} aria-label={`${t.done}: ${rowName(box, row.id)}`} onClick={() => { if (done) setValue(box, row, done.field.id, over ? done.field.options?.[0]?.id : done.done.id) }} /><a href={hrefOf(box, { of: 'row', id: row.id })}>{rowName(box, row.id)}</a></li> })}</ul> : null}
          <Jot from={one.id} placeholder={t.add} day={off >= 0 ? undefined : dayKey(Date.now())} /></section>
        <WhoDid of="day" id={one.id} />
      </div>
      <Dialog open={edit && !asks} onOpenChange={setEdit}><DialogContent className="ws-event">{edit ? <EventForm day={asks?.day ?? one} fresh={false} onSave={save} onBin={() => { setEdit(false); bin() }} onFind={onFind} /> : null}</DialogContent></Dialog>
      <WhichOne how={asks?.how ?? null} onClose={() => setAsks(null)} onPick={(which) => (asks?.how === 'out' ? bin(which) : asks?.day && save(asks.day, which))} />
    </div>
  )
}
