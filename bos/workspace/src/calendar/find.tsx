// origin: siso build. Find a time: the days side by side as wide lanes, what everybody has as thin lines through them, and the hours all
// of them have as open spaces to press.
import { useState } from 'react'
import { ArrowLeft, Clock, Layers, Plus, X } from 'lucide-react'
import { Switch } from '@siso-blocks/bos/ui'
import { useMedia, useNow } from '@siso-blocks/bos'
import { Who } from '../agents/face.tsx'
import { useAll, useBox, useHouse, useMe, usePeople } from '../base/box.ts'
import { called } from '../base/called.ts'
import { rowName } from '../base/links.ts'
import type { Day } from '../base/model.ts'
import { Glyph } from '../base/glyph.tsx'
import { PickList, Pop } from '../base/pop.tsx'
import { clock, dayStart, to, words } from '../base/words.ts'
import { PickPerson } from '../tables/fields.tsx'
import { isOwner } from '../base/line.ts'
import { daysOn, hm, mondayOf } from '../time/hours.ts'
import { WeekStep } from '../time/parts.tsx'
import { dayKey } from '../fields/values.ts'
import { freeFor, hoursOf, isIn, offOn, without, workOf } from './free.ts'
import { say, upFirst } from './say.ts'
import { HOUR, MINUTE, timesIn } from './times.ts'

const useT = words(
  { title: 'Find a time', back: 'Calendar', off: 'Off', none: 'No hour that everybody has', add: 'Who has to be there', out: 'Leave out', long: 'How long', resources: 'Rooms & equipment', room: 'Room or car', hours: 'Working hours', from: 'From', until: 'Until', free: 'free', nobody: 'Say who has to be there' },
  { title: 'Tìm giờ trống', back: 'Lịch', off: 'Nghỉ', none: 'Không có giờ nào mọi người cùng trống', add: 'Ai cần có mặt', out: 'Bỏ ra', long: 'Bao lâu', resources: 'Phòng và thiết bị', room: 'Phòng hoặc xe', hours: 'Giờ làm việc', from: 'Từ', until: 'Đến', free: 'trống', nobody: 'Chọn người cần có mặt' },
)
const LENGTHS = [30, 60, 90, 120, 240]
export function FindTime({ who: first, draft, onPick, onBack }: { who: string[]; /** What was being written when somebody went to look. */ draft?: Day; onPick: (start: number, end: number, who: string[], books: string[]) => void; onBack: () => void }) {
  const box = useBox(), t = useT(), me = useMe(), narrow = useMedia('(max-width: 720px)'), house = useHouse(), people = usePeople(), now = useNow(60_000), work = workOf(house), rows = useAll('row'), long = draft && !draft.all ? Math.round((draft.end - draft.start) / MINUTE) : 60
  const [who, setWho] = useState(first), [books, setBooks] = useState(draft?.books ?? []), [minutes, setMinutes] = useState(long), [monday, setMonday] = useState(() => mondayOf(Math.max(draft?.start ?? 0, Date.now())))
  useAll('day'); useAll('leave'); const resources = useAll('resource')
  const rooms = rows.filter((row) => !row.bin && box.one('table', row.table)?.use === 'book'), this_ = mondayOf(now), start = Math.max(monday, dayStart(now)), days = Array.from({ length: 14 }, (_, n) => daysOn(start, n)).filter((day) => work.days.includes(((new Date(day).getDay() + 6) % 7) + 1)).slice(0, 5)
  const span = work.until - work.from, spot = (at: number, day: number) => Math.max(0, Math.min(100, ((at - day) / HOUR - work.from) / span * 100)), place = (from: number, until: number, day: number) => ({ insetInlineStart: `${spot(from, day)}%`, inlineSize: `${spot(until, day) - spot(from, day)}%` })
  const times = days.length ? timesIn(box, days[0]!, daysOn(days.at(-1)!, 1)).filter((one) => one.root !== draft?.id) : [], soon = Math.ceil(now / (15 * MINUTE)) * 15 * MINUTE, open = days.map((day) => (who.length || books.length ? freeFor(box, who, Math.max(day, soon), daysOn(day, 1), minutes, { books, not: draft?.id }) : []))
  return (
    <div className="ws-sheet ws-free">
      <button type="button" className="ws-quiet ws-event-back" onClick={onBack}><ArrowLeft aria-hidden="true" />{t.back}</button>
      <header className="ws-head"><h1>{draft?.title || t.title}</h1><WeekStep monday={monday} now={this_} ahead onStep={(next) => setMonday(Math.max(this_, next))} /></header>
      <div className="ws-free-ask">
        <ul>{who.map((id) => <li key={id}><Who person={people.get(id)} size={40} /><span>{called(people.get(id))}</span><button type="button" aria-label={`${t.out}: ${people.get(id)?.name}`} onClick={() => setWho(who.filter((one) => one !== id))}><X aria-hidden="true" /></button></li>)}<li><Pop label={t.add} trigger={<button type="button" className="ws-free-add" aria-label={t.add}><Plus aria-hidden="true" /></button>}>{() => <PickPerson label={t.add} chosen={who} onPick={(id) => setWho(who.includes(id) ? who.filter((one) => one !== id) : [...who, id])} />}</Pop></li></ul>
        <div className="ws-two" role="group" aria-label={t.long}>{[...new Set([...LENGTHS, minutes])].sort((a, z) => a - z).map((one) => <button key={one} type="button" aria-pressed={minutes === one} onClick={() => setMinutes(one)}>{hm(one)}</button>)}</div>
        {!draft && (resources.length || isOwner(me)) ? <a className="ws-quiet" href={to('calendar','resources')}><Layers/>{t.resources}</a> : null}
        {rooms.length ? <Pop label={t.room} trigger={<button type="button" className="ws-quiet"><Layers aria-hidden="true" />{books.length ? books.map((id) => rowName(box, id)).join(', ') : t.room}</button>}>{() => <PickList label={t.room} items={rooms.map((row) => ({ id: row.id, label: rowName(box, row.id), mark: <Glyph icon={box.one('table', row.table)?.icon} size={18} /> }))} chosen={books} onPick={(id) => setBooks(books.includes(id) ? books.filter((one) => one !== id) : [...books, id])} />}</Pop> : null}
        {isOwner(me) ? <Pop label={t.hours} align="end" trigger={<button type="button" className="ws-quiet"><Clock aria-hidden="true" />{work.from}–{work.until}</button>}><div className="ws-work-hours"><b>{t.hours}</b><div>{(['from', 'until'] as const).map((key) => <label key={key}>{t[key]}<input type="number" className="ws-box" min={key === 'from' ? 0 : work.from + 1} max={key === 'from' ? work.until - 1 : 24} value={work[key]} onChange={(event) => { const n = Math.round(Number(event.target.value)); if (n >= 0 && n <= 24 && (key === 'from' ? n < work.until : n > work.from)) box.patch('house', 'house', { work: { ...work, [key]: n } }) }} /></label>)}</div><ul>{[1, 2, 3, 4, 5, 6, 7].map((day) => { const name = say(new Date(2026, 0, 4 + day).getTime(), { weekday: 'long' }), on = work.days.includes(day); return <li key={day}><Switch checked={on} label={upFirst(name)} disabled={on && work.days.length === 1} onCheckedChange={() => box.patch('house', 'house', { work: { ...work, days: on ? work.days.filter((one) => one !== day) : [...work.days, day].sort((a, z) => a - z) } })} /></li> })}</ul></div></Pop> : null}
      </div>
      {!who.length && !books.length ? <p className="ws-none">{t.nobody}</p> : <ol className="ws-free-days" style={{ '--span': span } as object}>
        <li aria-hidden="true"><span /><div>{Array.from({ length: Math.floor(span / 2) + 1 }, (_, n) => <time key={n} style={{ insetInlineStart: `${n * 2 / span * 100}%` }}>{String(work.from + n * 2).padStart(2, '0')}</time>)}</div></li>
        {days.map((day, n) => { const off = who.filter((id) => offOn(box, people.get(id)!, dayKey(day), dayKey(now))); return (
          <li key={day} data-today={day === dayStart(now) || undefined}><span><b>{new Date(day).getDate()}</b>{say(day, { weekday: narrow ? 'short' : 'long' })}</span>
            <div className="ws-free-lane" style={{ '--who': Math.max(1, who.length + books.length) } as object}>
              {[...who.map((id) => ({ id, own: times.filter((one) => isIn(one, id)) })), ...books.map((id) => ({ id, own: times.filter((one) => one.books?.includes(id)) }))].map(({ id, own }, row) => own.filter((one) => one.end > day + work.from * HOUR && one.start < day + work.until * HOUR).map((one) => <i key={`${id}${one.id}`} aria-hidden="true" title={`${people.get(id)?.name ?? rowName(box, id)} ${clock(one.start)} – ${clock(one.end)}`} style={{ ...place(one.start, one.end, day), '--row': row } as object} />))}
              {off.length ? null : who.flatMap((id, row) => { const person = people.get(id); return !person || person.agent ? [] : without([{ from: day + work.from * HOUR, until: day + work.until * HOUR }], hoursOf(box, person, day, daysOn(day, 1))).map((one) => <i key={`${id}${one.from}`} data-shut="" aria-hidden="true" title={person.name} style={{ ...place(one.from, one.until, day), '--row': row } as object} />) })}
              {off.length ? <em>{off.map((id) => <Who key={id} person={people.get(id)} size={24} />)}{t.off}</em> : null}
              {open[n]!.map((one) => { const whole = one.until - one.from; return <button key={one.from} type="button" style={place(one.from, one.until, day)} onClick={(event) => { const box = event.currentTarget.getBoundingClientRect(), part = event.detail ? (event.clientX - box.left) / box.width : 0, steps = Math.floor(Math.min(whole - minutes * MINUTE, part * whole) / (30 * MINUTE)), start = one.from + Math.max(0, steps) * 30 * MINUTE; onPick(start, start + minutes * MINUTE, who, books) }}><b>{clock(one.from)}</b><span>{hm(whole / MINUTE)} {t.free}</span></button> })}
              {!open[n]!.length && !off.length ? <span className="sr-only">{t.none}</span> : null}
            </div></li>) })}
      </ol>}
    </div>
  )
}
