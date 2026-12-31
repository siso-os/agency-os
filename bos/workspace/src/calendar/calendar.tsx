// origin: siso build. The calendar: everyone's days, and every date in every table laid over them. A month, a week, one day, or people
// beside each other; on a phone, day after day.
import { useContext, useMemo, useState, useSyncExternalStore } from 'react'
import { Check, ChevronDown, Ellipsis, Building2, Layers, Plus, Search, UserPlus, X } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle, useToast } from '@siso-blocks/bos/ui'
import { useNow, useMedia } from '@siso-blocks/bos'
import { Who } from '../agents/face.tsx'
import { useAll, useBox, useHouse, useMe, useOne, usePeople, useHeard } from '../base/box.ts'
import { newId, type Day } from '../base/model.ts'
import { Glyph } from '../base/glyph.tsx'
import { BarContext } from '../base/bar.ts'
import { called } from '../base/called.ts'
import { Head } from '../base/parts.tsx'
import { Pop } from '../base/pop.tsx'
import { Do } from '../base/do.tsx'
import { clockSpan, dayStart, go, to, words } from '../base/words.ts'
import { isOwner, under, works } from '../base/line.ts'
import { hrefOn, useHas } from '../modules.tsx'
import { Panel } from './panel.tsx'
import { defaultRules, overlaps, schedule } from './sources.ts'
import { PickPerson } from '../tables/fields.tsx'
import { dayAt, dayKey } from '../fields/values.ts'
import { daysOn, mondayOf } from '../time/hours.ts'
import { PhoneDay } from './phone-day.tsx'
import { Agenda } from './agenda.tsx'
import { change, plan, type Which } from './change.ts'
import { ListEnd } from '../base/work-ends.tsx'
import { DaysHead, Month, onDay, type DayItem } from './days.tsx'
import { eventLine } from './event-line.ts'
import { EventPage } from './event.tsx'
import { Resources } from './reserve.tsx'
import { FindTime } from './find.tsx'
import type { Dated } from './dated.ts'
import { isIn, offOn, workOf } from './free.ts'
import { Hours, type Column } from './hours.tsx'
import { EventForm, WhichOne, itemOf, useBusy } from './parts.tsx'
import { say } from './say.ts'
import { useDated } from './use-dated.ts'
import { HOUR, dayIn, repeats, timeBy, turned } from './times.ts'
import './calendar.css'

const useT = words(
  { title: 'Calendar', freeDay: 'No events on this day', missDay: 'No matching events', resetDay: 'Clear filters', today:'Today', back:'Previous', forward:'Next', month: 'Month', week: 'Week', day: 'Day', people: 'People', list: 'List', undo:'Undo', retry:'Retry', failed:'Couldn’t save', tell:'Notify', offline:'Offline', loading:'Loading…', add: 'New event', days: 'Events', shifts: 'My shifts', mine: 'Only mine', layers: 'Show', view: 'View', resources:'Rooms & equipment', find: 'Find a time', who: 'Whose days', out: 'Take away', off: 'Off', moved: 'Moved' },
  { title: 'Lịch', freeDay: 'Ngày này không có sự kiện', missDay: 'Không có sự kiện phù hợp', resetDay: 'Xoá bộ lọc', today:'Hôm nay', back:'Trước', forward:'Sau', month: 'Tháng', week: 'Tuần', day: 'Ngày', people: 'Mọi người', list: 'Danh sách', undo:'Hoàn tác', retry:'Thử lại', failed:'Không thể lưu', tell:'Thông báo cho', offline:'Ngoại tuyến', loading:'Đang tải…', add: 'Sự kiện mới', days: 'Sự kiện', shifts: 'Ca của tôi', mine: 'Chỉ của tôi', layers: 'Hiện', view: 'Cách xem', resources:'Phòng và thiết bị', find: 'Tìm giờ trống', who: 'Lịch của ai', out: 'Bỏ ra', off: 'Nghỉ', moved: 'Đã dời' },
)
const VIEWS = ['month', 'week', 'day', 'people', 'list'] as const
type By = (typeof VIEWS)[number]
/** What stays as it was while somebody looks at one event and comes back. */
let kept: { person?:string; at?: number; by?: By; off: string[]; who?: string[] } = { off: [] }
export default function Calendar({ path: [first] }: { path: string[] }) {
  const person = useMe().id
  const selected = useOne('day', first ?? '')
  if (first === 'resources' || selected?.resource) return <Resources key={first} selected={selected}/>
  return <Schedule first={first} key={person}/>
}
function listenNetwork(update:()=>void) {
  window.addEventListener('online',update)
  window.addEventListener('offline',update)
  return () => { window.removeEventListener('online',update); window.removeEventListener('offline',update) }
}
function Schedule({first}:{first?:string}) {
  const barred = !!useContext(BarContext), resources = useAll('resource')
  const box = useBox(), t = useT(), has = useHas(), me = useMe(), house = useHouse(), people = usePeople(), busy = useBusy(), heard=useHeard(), now = useNow(60_000), { toast } = useToast(), narrow = useMedia('(max-width: 720px)')
  if (kept.person !== me.id) kept = {person:me.id,off:[]}
  const online = useSyncExternalStore(listenNetwork,()=>navigator.onLine,()=>true)
  const preference = 'calendar.view.' + me.id
  const [phone, setPhone] = useState<'day'|'list'>(() => {
    try { return localStorage.getItem(preference) === 'list' ? 'list' : 'day' } catch { return 'day' }
  })
  const choose = (view:By) => {
    if (narrow && (view === 'list' || view === 'day')) {
      setPhone(view)
      try { localStorage.setItem(preference,view) } catch { /* Session only. */ }
    }
    go('calendar',view)
  }
  const rules=useOne('agenda','agenda')??defaultRules, [query,search]=useState('')
  const said = VIEWS.find((one) => one === first), finds = first === 'find', id = first && first !== 'new' && !said && !finds ? first : undefined
  const [at, setAt] = useState(() => kept.at ?? Date.now()), [off, setOff] = useState(kept.off), [who, setWho] = useState(() => kept.who ?? [me.id, ...under(box, me.id).filter(works).map((one) => one.id)].slice(0, 5)), [draft, setDraft] = useState<Day | null>(null), [ask, setAsk] = useState<{ id: string; start: number; end: number } | null>(null)
  const by: By = said ?? (narrow ? phone : kept.by && kept.by !== 'list' ? kept.by : 'week'); kept = { person:me.id, at, by, off, who }
  const work = workOf(house), zone = house.zone, [from, until] = by === 'month' ? [daysOn(at, -45), daysOn(at, 45)] : [daysOn(mondayOf(at), -1), daysOn(mondayOf(at), 30)]
  const lo=dayStart(from), hi=dayStart(until), {groups}=useMemo(()=>schedule(box,lo,hi,rules),[box,lo,hi,rules,heard,me,zone])
  const {linked,loading,pending,retry}=useDated(lo,hi,rules), bands=[...groups,...linked], needle=query.trim().toLocaleLowerCase()
  const matches=(title:string)=>!needle || title.toLocaleLowerCase().includes(needle)
  const masked = (d:Day) => d.private && d.by !== me.id && !d.people.includes(me.id)
  const times=groups.filter(g=>!off.includes(g.id)).flatMap(g=>g.days).filter(d=>matches(masked(d) ? busy : d.title)&&(!off.includes('others')||d.people.includes(me.id)))
  const others=linked.filter(b=>!off.includes(b.id)).map(b=>({...b,days:b.days.filter(d=>matches(d.title)&&(!off.includes('others')||d.who?.includes(me.id)))}))
  const dated = (one: Dated, icon: string, source:string): DayItem => ({
    ...one, fixed:true, mark:<Glyph icon={icon} size={14}/>,
    href: hrefOn(box, one.href, me) ? one.href : undefined,
    ...(one.all&&!source.startsWith('of-')?{start:dayAt(dayIn(one.start,zone)),end:dayAt(dayIn(one.end,zone))}:{}),
  })
  const visitIds=new Set(groups.find(b=>b.id==='visits')?.days.map(d=>d.id))
  const showEvent=(one:typeof times[number])=>{
    if (masked(one)) return {id:one.id, title:busy, start:one.start, end:one.end, all:one.all, private:true, fixed:true, tone:'neutral' as const}
    const item=itemOf(box,one,busy,by==='day'||by==='list')
    if(visitIds.has(one.id)) return {...item,fixed:true,href:has('outside')?to('outside'):undefined}
    return item
  }
  const events=times.map(showEvent)
  const items:DayItem[]=[...events,...others.flatMap(b=>b.days.map(d=>dated(d,b.icon,b.id)))]
  const count=(days:number)=>items.filter(d=>overlaps(d.start,d.end??d.start+1,dayStart(now),daysOn(dayStart(now),days))).length
  const [confirm, setConfirm] = useState<{id:string;start:number;end:number;which?:Which;names:string[]}>()
  const move = (item: string, start: number, end?: number, which?: Which, confirmed = false) => {
    const one = timeBy(box, item), to = end ?? start + (one ? one.end - one.start : HOUR)
    if (!one || masked(one) || visitIds.has(item) || itemOf(box,one,busy).fixed) return
    if (repeats(one) && !which) return setAsk({ id: item, start, end: to })
    setAsk(null)
    const names = one.people.flatMap(id => {
      const person = people.get(id)
      return id !== me.id && person && !person.left && !person.agent && !(one.kind && one.private && id !== one.by) ? [called(person)] : []
    })
    if (names.length && !confirmed && (to >= Date.now() || repeats(one))) return setConfirm({id:item,start,end:to,which,names})
    const changed = change(box, one, { start, end: to }, which)
    const edit = box.changes.at(-1)
    const followed = narrow && by === 'day' && (to <= dayStart(at) || start >= daysOn(dayStart(at),1))
    if (followed) setAt(start)
    toast({ title: t.moved + ' · ' + clockSpan(start,to), action: {label:t.undo, onClick:() => {
      if (box.one('day',changed.id) !== changed) return
      if (!repeats(one) && !names.length) change(box,{...changed,root:changed.id},{start:one.start,end:one.end})
      else if (box.changes.at(-1) === edit) box.undo()
      else return
      if (followed) setAt(at)
    }} })
    void box.settled().then(result => {
      if (result.state === 'refused' && box.one('day',changed.id) !== changed)
        toast({title:t.failed + ' · ' + clockSpan(start,to),action:{label:t.retry,onClick:()=>move(item,start,to,which)}})
    })
  }
  const add = (start: number, end: number, all = false, more: Partial<Day> = {}) => setDraft({ id: newId(), title: '', start, end, people: [box.me], tone: 'action', by: box.me, ...(all ? { all } : {}), ...more })
  const addMonth = (start: number, all: boolean, end = daysOn(start, 1)) => (end - start > 90_000_000 ? add(start, end, all) : add(start + work.from * HOUR, start + (work.from + 1) * HOUR))
  const soon = () => { const start = dayStart(at) === dayStart(Date.now()) ? Math.ceil(Date.now() / HOUR) * HOUR : dayStart(at) + work.from * HOUR; add(start, start + HOUR) }
  // Asked for from another page: begun as soon as this one is open.
  const [came, setCame] = useState<string>()
  if (came !== first) { setCame(first); if (first === 'new' && !draft) soon() }
  const shut = () => { setDraft(null); if (first === 'new') go('calendar', by) }
  const lookFor = (day: Day) => { setDraft(day); go('calendar', 'find') }
  if (finds) return <FindTime who={draft?.people ?? who} draft={draft ?? undefined} onBack={() => { setDraft(null); history.back() }} onPick={(start, end, some, books) => { const { all: _all, ...rest } = draft ?? { id: newId(), title: '', tone: 'action' as const, by: box.me }; setDraft({ ...rest, ...(draft?.repeat ? { repeat: turned(draft.repeat, dayIn(draft.start, zone), dayIn(start, zone)) } : {}), start, end, people: some, ...(books.length ? { books } : {}) }); setAt(start); go('calendar', kept.by ?? 'week') }} />
  if (id) return <EventPage id={id} onFind={lookFor} />
  const save = (day: Day) => { const was = box.one('day', day.id); if (was) change(box, { ...was, root: was.id }, day, 'all'); else plan(box, day); setAt(day.start); shut() }
  const head = (day: number) => <button type="button" className="ws-hours-day" onClick={() => { setAt(day); go('calendar', 'day') }}><span>{say(day, { weekday: narrow ? 'narrow' : 'short' })}</span><b>{new Date(day).getDate()}</b></button>, resting = (day: number) => !work.days.includes(((new Date(day).getDay() + 6) % 7) + 1), today = dayStart(at)
  const own: Column[] = by === 'week' ? Array.from({ length: 7 }, (_, n) => daysOn(mondayOf(at), n)).map((day) => ({ key: dayKey(day), day, head: head(day), items, rest: resting(day) })) : by === 'day' ? [{ key: 'day', day: today, head: null, items, rest: resting(today) }]
    : who.flatMap((one): Column[] => { const person = people.get(one); return person ? [{ key: one, day: today, rest: resting(today), off: offOn(box, person, dayKey(today), dayKey(now)) ? t.off : undefined, items: [...times.filter((time) => isIn(time, one)).map(showEvent), ...others.flatMap((each) => each.days.filter((day) => day.who?.includes(one)).map((day) => dated(day, each.icon, each.id)))], head: <div className="ws-hours-who"><Who person={person} size={44} /><a href={to(person.agent ? 'agents' : 'people', one)}>{called(person)}</a><button type="button" aria-label={`${t.out}: ${person.name}`} onClick={() => setWho(who.filter((other) => other !== one))}><X aria-hidden="true" /></button></div> }] : [] })
  const shows = bands.filter(b=>b.status==='ok' && (b.days.length||off.includes(b.id))), turn = (one: string) => setOff(off.includes(one) ? off.filter((other) => other !== one) : [...off, one])
  // With a bar over the page its name and the button stand there; without one the month is the name, and the button is beside the views.
  const layers = <ul className="ws-pick" role="group">{[{ id: 'others', name: t.mine, icon: 'Users:info' }, ...shows].map((one, n) => <li key={one.id}><button type="button" aria-pressed={n ? !off.includes(one.id) : off.includes(one.id)} onClick={() => turn(one.id)}><Glyph icon={one.icon} size={18} /><span>{one.name}</span>{(n ? !off.includes(one.id) : off.includes(one.id)) ? <Check aria-hidden="true" /> : null}</button></li>)}</ul>
  const panel = <Panel compact={narrow} bands={bands} rules={rules} today={count(1)} week={count(7)} query={query} search={search} date={dayKey(at)} jump={d=>setAt(dayAt(d))}/>
  const step = (n:number) => {
    if (by !== 'month') return setAt(daysOn(at,by === 'list' ? n*7 : n))
    const d = new Date(at)
    setAt(d.setMonth(d.getMonth()+n,1))
  }
  const make = <Do data-square="" icon={<Plus aria-hidden="true" />} label={t.add} onClick={soon} />
  const filtered = !!needle || !!off.length
  const dayEnd = (by !== 'day' && by !== 'list') || onDay(items, today).length ? undefined : filtered
    ? <ListEnd small place="calendar" state="miss" line={t.missDay} action={<button type="button" onClick={() => { search(''); setOff([]) }}>{t.resetDay}</button>} />
    : <ListEnd small place="calendar" state="done" line={t.freeDay} action={<button type="button" onClick={soon}>{t.add}</button>} />
  const dayStatus = !online ? <p role="status">{t.offline}</p> : linked.some(b=>b.status==='error') ? <button type="button" className="ws-quiet" onClick={retry}>{t.retry}</button> : loading ? <span aria-busy="true" role="status">{pending ? t.loading : null}</span> : dayEnd
  return (
    <div className="ws-calendar" data-by={by}>
      {barred ? <Head title={t.title}>{make}</Head> : null}
      {narrow ? <div className="ws-day-tools">
        <button type="button" onClick={()=>choose(by==='month' ? phone : 'month')}>
          {say(at,by==='month' ? {month:'long',year:'numeric'} : {day:'numeric',month:'long'})}<ChevronDown aria-hidden="true"/>
        </button>
        <button type="button" onClick={()=>setAt(Date.now())}>{t.today}</button>
        <Pop label={t.view} align="end" className="ws-day-menu" trigger={<button type="button" data-on={query || off.length ? '' : undefined} aria-label={t.view}><Ellipsis aria-hidden="true"/></button>}>
          {close=><>
            <div className="ws-two" role="group" aria-label={t.view}>{(['day','list','month','people'] as const).map(one =>
              <button key={one} type="button" aria-pressed={by===one} onClick={()=>{close();choose(one)}}>{t[one]}</button>)}</div>
            <button type="button" className="ws-quiet" onClick={()=>{close();go('calendar','find')}}><Search aria-hidden="true"/>{t.find}</button>
            {resources.length || isOwner(me) ? <a className="ws-quiet" href={to('calendar','resources')} onClick={close}><Building2 aria-hidden="true"/>{t.resources}</a> : null}
            <details><summary>{t.layers}</summary>{layers}</details>
            {panel}
            {by!=='day' && <div><button type="button" className="ws-quiet" onClick={()=>{step(-1);close()}}>{t.back}</button><button type="button" className="ws-quiet" onClick={()=>{step(1);close()}}>{t.forward}</button></div>}
          </>}
        </Pop>
        {barred ? null : make}
      </div> : <DaysHead at={at} onAt={setAt} by={by === 'month' ? 'month' : by === 'week' || by === 'list' ? 'week' : 'day'}>
        <div className="ws-calendar-do">
          <button type="button" className="ws-quiet" onClick={() => go('calendar', 'find')}><Search aria-hidden="true" /><span>{t.find}</span></button>
          {resources.length || isOwner(me) ? <a className="ws-quiet" href={to('calendar','resources')} aria-label={t.resources} title={t.resources}><Building2 aria-hidden="true" /></a> : null}
          <Pop label={t.layers} align="end" trigger={<button type="button" className="ws-quiet" data-on={off.length ? '' : undefined}><Layers aria-hidden="true" /><span>{t.layers}</span></button>}>{layers}</Pop>
          <div className="ws-two" role="group" aria-label={t.view}>{(['month', 'week', 'day', 'people'] as const).map((one) => <button key={one} type="button" aria-pressed={by === one} onClick={() => choose(one)}>{t[one]}</button>)}</div>
        </div>
        {barred ? null : make}
        {panel}
      </DaysHead>}
      {by === 'month' ? <Month tall items={items} at={at} onMove={(one, start) => move(one, start)} onAdd={addMonth} />
        : by === 'list' ? <Agenda firstStatus={dayStatus} items={items} at={at} onAt={setAt} onMove={(one, start) => move(one, start)} />
        : by === 'day' && narrow ? <PhoneDay key={today} column={own[0]!} work={work} onAt={setAt} onMove={move} onAdd={add}
          status={dayStatus}/>
        : <div className="ws-calendar-hours" data-people={by === 'people' || undefined} style={by === 'day' ? { display: 'flex', flexDirection: 'column' } : undefined}>
          {by === 'day' && dayStatus}
          <Hours key={by} columns={own} work={work} days={by !== 'people'} onMove={(id, start, end) => move(id, start, end)} onAdd={(start, end, all, key) => add(start, end, all, by === 'people' ? { people: [...new Set([box.me, key])] } : {})} />
          {by === 'people' ? <Pop label={t.who} align="end" trigger={<button type="button" className="ws-free-add" aria-label={t.who}><UserPlus aria-hidden="true" /></button>}>{() => <PickPerson label={t.who} chosen={who} onPick={(one) => setWho(who.includes(one) ? who.filter((other) => other !== one) : [...who, one])} />}</Pop> : null}</div>}
      <Dialog open={!!draft} onOpenChange={(open) => { if (!open) shut() }}><DialogContent className="ws-event">{draft ? <EventForm key={`${draft.id}${draft.start}`} day={draft} fresh parse={eventLine} onSave={save} onFind={lookFor} /> : null}</DialogContent></Dialog>
      <Dialog open={!!confirm} onOpenChange={open => { if (!open) setConfirm(undefined) }}><DialogContent className="ws-event">
        {confirm && <><DialogTitle>{t.tell} · {clockSpan(confirm.start,confirm.end)}</DialogTitle>
          <p>{confirm.names.join(', ')}</p>
          <button type="button" className="ws-quiet" onClick={() => { setConfirm(undefined); move(confirm.id,confirm.start,confirm.end,confirm.which,true) }}>{t.tell}</button></>}
      </DialogContent></Dialog>
      <WhichOne how={ask ? 'move' : null} onClose={() => setAsk(null)} onPick={(which) => ask && move(ask.id, ask.start, ask.end, which)} />
    </div>
  )
}
