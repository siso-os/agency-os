// origin: siso build. A day as whoever answers the phone needs it: a column for each person or room, every booking as long as it takes. Press
// an empty place to book it, carry a booking to another hour or another column, pull its lower edge to make it longer.
import { useMemo, useRef, useState } from 'react'
import { MessageCircle, UserRound } from 'lucide-react'
import { formatNumber } from '@siso-blocks/bos/ui'
import { Who } from '../agents/face.tsx'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import { clock, dayStart, go, to, when as sayDay, words } from '../base/words.ts'
import { Pop } from '../base/pop.tsx'
import { DaysHead } from '../calendar/days.tsx'
import { workOf } from '../calendar/free.ts'
import { Hours, type Column } from '../calendar/hours.tsx'
import { stayWith } from '../calendar/hands.ts'
import { Book, type At } from './book.tsx'
import { hourOf, lanesOf, putAt, usualOf, whenOf, withHours, type Lane } from './diary.ts'
import { wants, waysTo, wordsOn } from '../remind/remind.ts'
import { dayAt, dayKey, setValues } from '../fields/api.ts'
import type { ViewProps } from './views.tsx'
import './diary.css'

const useT = words({ nobody: 'Nobody yet', off: 'Off', rest: 'Not in', free: 'free', h: 'h', clash: 'Two at once', tell: 'Remind them', tellOn: 'Remind for' }, { nobody: 'Chưa có người', off: 'Nghỉ', rest: 'Không làm', free: 'trống', h: 'giờ', clash: 'Trùng giờ', tell: 'Nhắc khách', tellOn: 'Nhắc khách' })
const SEP = '~'
export function Diary({ table, view, rows }: ViewProps) {
  const box = useBox(), t = useT(), house = useHouse(), people = usePeople(), duties = useAll('duty'), leaves = useAll('leave'), all = useAll('row'), [at, setAt] = useState(() => Date.now()), [asked, setAsked] = useState<At>(), page = useRef<HTMLDivElement>(null)
  const lanes = useMemo(() => lanesOf(box, table, view, rows, at), [box, table, view, rows, at, duties, leaves, all]), [tall, usual] = useMemo(() => [hourOf(box, table, view, rows), usualOf(box, table, view, rows)], [box, table, view, rows, all]), when = whenOf(table, view), by = table.fields.find((one) => one.id === view.group)
  // How many of that day still have to hear of it; nothing where the day is over, or a row leads to nobody who can be written to.
  // Whoever comes today knows; on today's page it is about the next day somebody comes.
  const tells = useMemo(() => {
    const today = dayKey(Date.now()), here = dayKey(at); if (!when?.hour || here < today || !waysTo(box, table).length) return undefined
    const day = here > today ? here : all.flatMap((one) => { const on = String(one.values[when.id] ?? '').slice(0, 10); return one.table === table.id && !one.bin && on > today ? [on] : [] }).sort()[0]
    return day ? { day, many: wordsOn(box, table, when, day).filter((one) => one.who && wants(one.stand)).length, label: here > today ? '' : sayDay(dayAt(day)) } : undefined
  }, [box, table, when, at, all])
  if (!when) return null
  const hours = () => { if (!when.hour) box.patch('table', table.id, { fields: withHours(table, when.id) }) }
  const head = (one: Lane) => { const person = one.person ? people.get(one.person) : undefined, busy = one.booked.reduce((sum, each) => sum + (each.end - each.start) / 60_000, 0); return (
    <span className="ws-diary-head">{person ? <Who person={person} size={40} /> : one.key ? null : <i><UserRound aria-hidden="true" /></i>}
      <span><b>{one.key ? (person ? person.name.replace(/^(Dr|Mr|Ms|Mrs)\.? (\S+).*$/, '$1 $2').split(' ').slice(0, /^(Dr|Mr|Ms|Mrs)\b/.test(person.name) ? 2 : 1).join(' ') : one.name) : by ? t.nobody : table.name}</b><small>{one.off ? t.off : one.booked.length ? `${one.booked.length} · ${formatNumber(Math.round(busy / 6) / 10)} ${t.h}` : one.rest ? t.rest : t.free}</small></span>
    </span>) }
  const columns = lanes.map((one): Column => ({ key: one.key, day: dayStart(at), head: head(one), off: one.off ? t.off : undefined, rest: one.rest, work: one.work, items: one.booked.map((each) => ({ id: `${each.row.id}${SEP}${one.key}`, title: each.title, line: [each.clash ? t.clash : '', each.line].filter(Boolean).join(' · ') || undefined, clash: each.clash, start: each.start, ...(each.loose ? { all: true } : { end: each.end }), tone: each.tone, href: to('tables', table.id, 'row', each.row.id) })) }))
  // It opens where the day begins to matter: at the first who comes, or now; an evening with nobody before it opens in the evening.
  const first = Math.min(...lanes.flatMap((one) => one.booked.filter((each) => !each.loose && each.start >= dayStart(at)).map((each) => each.start))), now = Date.now(), from = Number.isFinite(first) ? new Date(dayStart(at) === dayStart(now) && first - now < 3 * 3_600_000 ? Math.min(first, now) : first).getHours() : workOf(house).from, opens = Math.max(0, from - .4)
  const move = (id: string, start: number, end: number, key?: string) => { const [item, from] = [id.slice(0, id.lastIndexOf(SEP)), id.slice(id.lastIndexOf(SEP) + 1)], row = box.one('row', item); if (row) box.together(() => { hours(); setValues(box, row, putAt(table, view, row.values, start, end, from, key)) }) }
  const add = (start: number, end: number, _all: boolean, key: string) => setAsked({ start, end, key })
  const done = (id: string, open: boolean) => { const key = asked?.key ?? ''; setAsked(undefined); if (open) go('tables', table.id, 'row', id); else stayWith(page.current, `${id}${SEP}${key}`) }
  const held = asked && columns.find((one) => one.key === asked.key)
  if (asked && held) held.items = [...held.items, { id: 'asked', title: '', start: asked.start, end: asked.end, tone: 'action', fixed: true, around: (card) => <Pop label={`${table.one} ${clock(asked.start)}`} side="right" className="ws-book-pop" open onOpen={(open) => { if (!open) setAsked(undefined) }} trigger={card}><Book table={table} view={view} rows={rows} at={asked} lane={lanes.find((one) => one.key === asked.key)?.name ?? ''} onLong={(end) => setAsked({ ...asked, end })} onKeep={hours} onDone={done} /></Pop> }]
  return (
    <div className="ws-diary" ref={page}>
      <DaysHead at={at} onAt={setAt} by="day">{tells ? <a className="ws-quiet ws-diary-tell" href={to('tables', table.id, 'remind', tells.day)}><MessageCircle aria-hidden="true" />{tells.label ? `${t.tellOn} ${tells.label}` : t.tell}{tells.many ? <b>{tells.many}</b> : null}</a> : null}</DaysHead>
      <div className="ws-calendar-hours" data-people=""><Hours key={dayStart(at)} columns={columns} work={workOf(house)} days={false} across opens={opens} tall={tall} press={usual} lasts={table.fields.find((one) => one.id === view.until)?.type === 'sum'} onMove={move} onAdd={add} /></div>
    </div>
  )
}
