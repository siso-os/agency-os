// origin: siso build. The parts of an event: how it stands in a calendar, how it is written down, and which of a repeating one is meant.
import { useState, type ReactElement, type ReactNode } from 'react'
import { CalendarDays, Check, ChevronDown, CircleAlert, Layers, Lock, MapPin, Plus, Repeat as Again, Search, Trash2, UsersRound, X } from 'lucide-react'
import { RepeatPicker, type Repeat } from '@siso-blocks/bos'
import { Button, DateBox, Dialog, DialogContent, DialogTitle, Select, Switch, TimeBox } from '@siso-blocks/bos/ui'
import { Who } from '../agents/face.tsx'
import type { Box } from '../base/box.ts'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import { Glyph, TONE, TONES } from '../base/glyph.tsx'
import { isOwner, works } from '../base/line.ts'
import { rowName } from '../base/links.ts'
import type { Day, Row } from '../base/model.ts'
import { Faces } from '../base/parts.tsx'
import { PickList, Pop } from '../base/pop.tsx'
import { openDay } from '../base/seen.ts'
import { fold, clockSpan, dayStart, to, words } from '../base/words.ts'
import { pageOn } from '../roles/pages.ts'
import { PickPerson } from '../tables/fields.tsx'
import { dayAt, dayKey } from '../fields/values.ts'
import { daysOn } from '../time/hours.ts'
import { unsaid, usual, type Which } from './change.ts'
import type { DayItem } from './days.tsx'
import { clashes, type Clash } from './free.ts'
import { Clocks } from './clocks.tsx'
import { say, sayRepeat, upFirst } from './say.ts'
import type { eventLine } from './event-line.ts'
import { fromWall, wallOf, DAY, MINUTE, dayIn, lastMoment, repeats, turned, zoneOf, type Time } from './times.ts'
import { called } from '../base/called.ts'

const useT = words(
  { add: 'New event', event:'Event', task:'Task', calendar:'Calendar for', name: 'What is it?', all: 'All day', place: 'Where', people: 'Who comes', about: 'About', save: 'Save', bin: 'Take it out', from: 'From', until: 'Until', colour: 'Colour', date: 'Day', last: 'Last day', nobody: 'Nobody yet', once: 'Does not repeat', own: 'Another rule', again: 'How often', hidden: 'Private', takes: 'Room or car', has: 'has', away: 'is off that day', taken: 'is taken:', find: 'Find a time', one: 'This one', after: 'This and after', every: 'All of them', move: 'Move which?', change: 'Change which?', out: 'Take out which?', busy: 'Busy', off: 'Leave out' },
  { add: 'Sự kiện mới', event:'Sự kiện', task:'Việc', calendar:'Lịch của', name: 'Việc gì?', all: 'Cả ngày', place: 'Ở đâu', people: 'Ai tham gia', about: 'Nội dung', save: 'Lưu', bin: 'Bỏ khỏi lịch', from: 'Từ', until: 'Đến', colour: 'Màu', date: 'Ngày', last: 'Ngày cuối', nobody: 'Chưa có ai', once: 'Không lặp lại', own: 'Cách khác', again: 'Bao lâu một lần', hidden: 'Riêng tư', takes: 'Phòng hoặc xe', has: 'có', away: 'nghỉ hôm đó', taken: 'đã có người dùng:', find: 'Tìm giờ trống', one: 'Lần này', after: 'Từ lần này về sau', every: 'Tất cả', move: 'Dời lần nào?', change: 'Sửa lần nào?', out: 'Bỏ lần nào?', busy: 'Bận', off: 'Bỏ ra' },
)
/** An event as it stands in a calendar. What is private of others is an hour that is taken. */
export function itemOf(box: Box, one: Time, busy: string, faces?: boolean): DayItem {
  const owner = isOwner(box.one('person',box.me)), open = openDay(one, box.me) || (owner && !!one.kind), others = one.people.filter((id) => id !== box.me && one.says?.[id] !== 'no'), link = pageOn(box, 'calendar') ? { href: to('calendar', one.id) } : {}
  if (one.resource) return { id: one.id, title: one.title, start: one.start, end: one.end, fixed:true, tone:one.tone, private:one.private, ...link, line:box.one('resource',one.resource)?.name }
  const all=one.kind && one.all
  return open ? { id: one.id, fixed: !owner && one.by !== box.me, title: one.title,
    start: all?dayAt(dayIn(one.start,zoneOf(box))):one.start, end: all?dayAt(dayIn(one.end,zoneOf(box))):one.end, all: one.all, tone: one.tone, ...link, line: one.place, private: one.private, asked: unsaid(one, box.me), no: one.says?.[box.me] === 'no', faces: faces && others.length ? <Faces ids={others} size={20} most={4} /> : undefined }
    : { id: one.id, title: busy, start: one.start, end: one.end, all: one.all, tone: 'neutral', private: true, fixed: true }
}
export function useBusy() { return useT().busy }

export function WhichOne({ how, onPick, onClose }: { how: 'move' | 'change' | 'out' | null; onPick: (which: Which) => void; onClose: () => void }) {
  const t = useT(), [last, setLast] = useState(how)
  if (how && how !== last) setLast(how)
  return <Dialog open={!!how} onOpenChange={(open) => { if (!open) onClose() }}><DialogContent className="ws-which" showCloseButton={false}><DialogTitle>{t[last ?? 'move']}</DialogTitle><div>{([['one', t.one, 1], ['after', t.after, 2], ['all', t.every, 3]] as const).map(([id, label, n]) => <button key={id} type="button" autoFocus={n === 1} onClick={() => onPick(id)}><i data-is={id} aria-hidden="true"><i /><i /><i /><i /></i>{label}</button>)}</div></DialogContent></Dialog>
}

const hhmm = (at: number) => { const day = new Date(at); return `${String(day.getHours()).padStart(2, '0')}:${String(day.getMinutes()).padStart(2, '0')}` }
const at = (date: string, time: string) => { const [hour = 0, minute = 0] = time.split(':').map(Number), day = new Date(dayAt(date)); day.setHours(hour, minute, 0, 0); return day.getTime() }
const bookable = (box: Box): Row[] => box.all('row').filter((row) => !row.bin && box.one('table', row.table)?.use === 'book')
/** What stands in the way, a face and a line each. */
export function Clashes({ found, children }: { found: Clash[]; children?: ReactNode }) {
  const box = useBox(), t = useT(), people = usePeople(), title = (one: Time) => (openDay(one, box.me) ? one.title : t.busy)
  return found.length ? <div className="ws-clash" role="alert"><ul>{found.map((one) => <li key={one.who ?? one.book}>{one.who ? <Who person={people.get(one.who)} size={22} /> : <CircleAlert aria-hidden="true" />}<span>{one.who ? `${called(people.get(one.who), box.one('house', 'house')?.lang)} ${one.off ? t.away : `${t.has} ${title(one.with!)}`}` : `${rowName(box, one.book!)} ${t.taken} ${title(one.with!)}`}{one.with ? <time> {clockSpan(one.with.start, one.with.end)}</time> : null}</span></li>)}</ul>{children}</div> : null
}
/** How often: the usual ones in words, then any other. */
export function RulePop({ rule, first, trigger, onPick }: { rule?: Repeat; first: string; trigger: ReactElement; onPick: (rule: Repeat | undefined) => void }) {
  const t = useT(), { lang } = useHouse(), [own, setOwn] = useState(false), rules = usual(first)
  return <Pop label={t.again} className="ws-rule-pop" trigger={trigger} onOpen={() => setOwn(false)}>{(close) => own ? <RepeatPicker defaultOpen label={t.again} value={rule ?? { every: 'week' }} start={first} onChange={onPick} /> : <ul className="ws-pick">{[undefined, ...Object.values(rules)].map((one, n) => <li key={n}><button type="button" onClick={() => { onPick(one); close() }}><span>{one ? upFirst(sayRepeat(one, first, lang)) : t.once}</span>{JSON.stringify(one) === JSON.stringify(rule) ? <Check aria-hidden="true" /> : null}</button></li>)}<li><button type="button" onClick={() => { if (!rule) onPick(rules.week); setOwn(true) }}><span>{t.own}…</span></button></li></ul>}</Pop>
}
/** Writing an event down. It is kept at "Save"; `onFind` takes what is written along to look for an hour. */
export function EventForm({ day, fresh, onSave, onBin, onFind, parse }: { parse?: typeof eventLine; day: Day; fresh: boolean; onSave: (day: Day) => void; onBin?: () => void; onFind?: (day: Day) => void }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), zone = zoneOf(box), [draft, setDraft] = useState(() => day.all && day.kind
    ? {...day,start:dayAt(dayIn(day.start,zone)),end:dayAt(dayIn(day.end,zone))}
    : day), set = (part: Partial<Day>) => setDraft((now) => ({ ...now, ...part }))
  useAll('day'); useAll('leave')
  const from = dayKey(draft.start), until = dayKey(lastMoment(draft)), rooms = bookable(box), first = dayIn(draft.start, zone), rule = repeats(draft) ? draft.repeat : undefined, length = draft.end - draft.start
  const spans = (start: number, end: number) => set({ start, end: Math.max(end, start + (draft.all ? DAY : 15 * MINUTE)) }), found = clashes(box, { ...draft, repeat: draft.repeat })
  const creating = fresh && !box.one('day',day.id)
  const [line, write] = useState<{text:string; base:Day; preview:ReturnType<typeof eventLine>}>()
  const preview = line?.preview
  const guests = preview?.guest ? box.all('person').filter(person => works(person) && !draft.people.includes(person.id) &&
    [person.name, person.called, ...person.name.split(/\s+/)].some(name=>name && fold(name)===fold(preview.guest!))) : []
  const typeTitle = (text:string) => {
    if (!creating || !parse) return set({title:text})
    const base = line && preview && draft.start === preview.start && draft.end === preview.end ? line.base : draft
    const read = parse(text,base,Date.now())
    write(read ? {text,base,preview:read} : undefined)
    set({title:read?.title ?? text,start:read?.start ?? base.start,end:read?.end ?? base.end})
  }
  const save = () => {
    const kind=creating?draft.kind??'event':draft.kind
    const span=kind && draft.all?{start:fromWall(wallOf(dayKey(draft.start)),zone),end:fromWall(wallOf(dayKey(draft.end)),zone)}:{}
    if (draft.title.trim()) onSave({ ...draft, ...span, ...(kind?{kind}:{}), title: draft.title.trim(), place: draft.place?.trim() || undefined, about: draft.about?.trim() || undefined, private: draft.private || undefined, books: draft.books?.length ? draft.books : undefined }) }
  const days = <><DateBox clear={false} className="ws-box" aria-label={t.date} value={from} onChange={(event) => { if (event.target.value) { const start = at(event.target.value, hhmm(draft.start)); set({ start, end: draft.all ? daysOn(start, Math.max(1, Math.round(length / DAY))) : start + length, repeat: draft.repeat && turned(draft.repeat, first, dayIn(start, zone)) }) } }} /></>
  return (
    <form className="ws-event-form" lang={lang} style={TONE[draft.tone]} onSubmit={(event) => { event.preventDefault(); save() }}>
      <DialogTitle className="sr-only">{draft.title || t.add}</DialogTitle>
      <input autoFocus={fresh} className="ws-event-name" value={line?.text ?? draft.title} placeholder={creating && parse ? (lang==='vi' ? 'Ăn trưa thứ năm 13h' : 'Lunch Thursday 1pm') : t.name} aria-label={t.name} onChange={event => typeTitle(event.target.value)} />
      {preview && line && <div className="ws-event-preview">
        <output aria-live="polite">{draft.title} · {say(draft.start,{weekday:'short',day:'numeric',month:'short'})} · {clockSpan(draft.start,draft.end)}</output>
        {guests.map(person=><button type="button" className="ws-quiet" key={person.id} onClick={()=>{
          set({title:preview.short ?? draft.title,people:[...draft.people,person.id]})
          write(undefined)
        }}>+ {person.name}</button>)}
        <button type="button" className="ws-quiet" onClick={()=>{set({title:line.text,start:line.base.start,end:line.base.end}); write(undefined)}}>{lang==='vi'?'Giữ nguyên tên':'Keep as title'}</button>
      </div>}
      {creating?<div><div className="ws-two">{(['event','task'] as const).map(kind=><button key={kind} type="button" aria-pressed={(draft.kind??'event')===kind} onClick={()=>set({kind})}>{t[kind]}</button>)}</div>
        {isOwner(box.one('person',box.me))?<label>{t.calendar} <Select className="ws-box" value={draft.by} onChange={e=>set({by:e.target.value,people:[...new Set([e.target.value,...draft.people.filter(id=>id!==draft.by)])]})}>{box.all('person').filter(works).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</Select></label>:null}</div>:null}
      <div className="ws-event-when"><CalendarDays aria-hidden="true" />{days}
        {draft.all ? null : <TimeBox className="ws-box" aria-label={t.from} value={hhmm(draft.start)} onChange={(event) => { if (event.target.value) { const start = at(from, event.target.value); set({ start, end: start + length }) } }} />}
        <span aria-hidden="true">–</span>
        {/* A time before the first one is the next morning. */}
        {draft.all ? null : <TimeBox className="ws-box" aria-label={t.until} from={until === from ? hhmm(draft.start) : undefined} value={hhmm(draft.end)} onChange={(event) => { if (event.target.value) { const end = at(until, event.target.value), same = at(from, event.target.value); spans(draft.start, length < DAY ? (same > draft.start ? same : daysOn(same, 1)) : end) } }} />}
        {draft.all || until !== from ? <DateBox clear={false} className="ws-box" aria-label={t.last} min={from} value={draft.all ? until : dayKey(draft.end)} onChange={(event) => { if (event.target.value) spans(draft.start, draft.all ? daysOn(dayAt(event.target.value), 1) : at(event.target.value, hhmm(draft.end))) }} /> : null}
        <label>{t.all}<Switch checked={!!draft.all} hideLabel label={t.all} onCheckedChange={(all: boolean) => { const start = dayStart(draft.start); if (all) set({ all, start, end: daysOn(dayStart(lastMoment(draft)), 1) }); else set({ all: undefined, start: at(from, '09:00'), end: at(from, '10:00') }) }} /></label></div>
      <div><Again aria-hidden="true" /><RulePop first={first} rule={rule} onPick={(repeat) => set({ repeat })} trigger={<button type="button" className="ws-field" data-quiet={!rule || undefined}>{rule ? upFirst(sayRepeat(rule, first, lang)) : t.once}<ChevronDown aria-hidden="true" /></button>} /></div>
      <div className="ws-event-people"><UsersRound aria-hidden="true" />{draft.people.map((id) => <span key={id} data-clash={found.some((one) => one.who === id) || undefined}><Faces ids={[id]} size={24} names /><button type="button" aria-label={`${t.off}: ${box.one('person', id)?.name}`} onClick={() => set({ people: draft.people.filter((one) => one !== id) })}><X aria-hidden="true" /></button></span>)}<Pop label={t.people} trigger={<button type="button" className="ws-quiet"><Plus aria-hidden="true" />{draft.people.length ? '' : t.people}</button>}>{() => <PickPerson label={t.people} chosen={draft.people} onPick={(id) => set({ people: draft.people.includes(id) ? draft.people.filter((one) => one !== id) : [...draft.people, id] })} />}</Pop></div>
      <div><MapPin aria-hidden="true" /><input className="ws-in" value={draft.place ?? ''} placeholder={t.place} aria-label={t.place} onChange={(event) => set({ place: event.target.value })} />{rooms.length ? <Pop label={t.takes} align="end" trigger={<button type="button" className="ws-quiet" data-on={draft.books?.length ? '' : undefined}><Layers aria-hidden="true" />{draft.books?.length ? draft.books.map((id) => rowName(box, id)).join(', ') : t.takes}</button>}>{() => <PickList label={t.takes} items={rooms.map((row) => { const busy = clashes(box, { ...draft, people: [], books: [row.id] })[0]; return { id: row.id, label: rowName(box, row.id), line: busy ? `${t.taken} ${clockSpan(busy.with!.start, busy.with!.end)}` : undefined, mark: <Glyph icon={box.one('table', row.table)?.icon} size={18} /> } })} chosen={draft.books ?? []} onPick={(id) => set({ books: draft.books?.includes(id) ? draft.books.filter((one) => one !== id) : [...(draft.books ?? []), id] })} />}</Pop> : null}</div>
      <Clocks day={draft} />
      <Clashes found={found}>{onFind ? <button type="button" className="ws-quiet" onClick={() => onFind(draft)}><Search aria-hidden="true" />{t.find}</button> : null}</Clashes>
      <textarea className="ws-box" rows={2} value={draft.about ?? ''} placeholder={t.about} aria-label={t.about} onChange={(event) => set({ about: event.target.value })} />
      <footer><div className="ws-tones" role="group" aria-label={t.colour}>{TONES.map((tone) => <button key={tone} type="button" aria-label={tone} aria-pressed={draft.tone === tone} style={TONE[tone]} onClick={() => set({ tone })} />)}</div><button type="button" className="ws-quiet" aria-pressed={!!draft.private} data-on={draft.private || undefined} onClick={() => set({ private: !draft.private })}><Lock aria-hidden="true" />{t.hidden}</button>{onBin ? <button type="button" className="ws-quiet" data-danger="" onClick={onBin} aria-label={t.bin}><Trash2 aria-hidden="true" /></button> : null}<Button size="sm" type="submit" disabled={!draft.title.trim()}><Check aria-hidden="true" />{t.save}</Button></footer>
    </form>
  )
}
