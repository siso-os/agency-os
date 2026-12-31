// origin: siso build. Somebody leaves: one page with everything they hold, each heap beside whoever gets it, and one press for all of it.
import { useMemo, useState } from 'react'
import { ArrowLeft, ArrowRight, CalendarClock, CalendarDays, ChevronDown, FileText, Flag, Inbox, KeyRound, ListTodo, MessageCircle, ShieldCheck, ShoppingBag, UserRound, UserCheck, UsersRound } from 'lucide-react'
import { DateBox, useToast } from '@siso-blocks/bos/ui'
import { Face } from '@siso-blocks/bos'
import { AgentFace } from '../agents/face.tsx'
import { useAll, useBox, usePeople } from '../base/box.ts'
import { Glyph } from '../base/glyph.tsx'
import { rowName } from '../base/links.ts'
import type { Person } from '../base/model.ts'
import { Faces } from '../base/parts.tsx'
import { PickList, Pop } from '../base/pop.tsx'
import { Do } from '../base/do.tsx'
import { go, to, words } from '../base/words.ts'
import { fill } from '../profit/say.ts'
import { gateSays } from '../yes/say.ts'
import { useToday } from '../profit/use.ts'
import { dayKey, dayWords } from '../fields/api.ts'
import { isLast, isOwner, may, works } from '../base/line.ts'
import { endOf, handOver, heapsOf, planLeave, suggest, type Heap } from './leaving.ts'
import { firstName } from './who.tsx'

const useT = words(
  { leaves: 'is leaving', all: 'Everything to', nobody: 'Nobody', choose: 'Choose', go: 'Hand it over', people: 'Their people', agents: 'Their agents', lists: 'Checklists', pages: 'Pages', rooms: 'Rooms', days: 'Days ahead', customers: 'Customers', orders: 'Open orders', yes: 'Gives a yes for', shifts: 'Shifts ahead', teams: 'Leads the team', logins: 'Shared logins', change: 'Each asks for a new password then', done: 'has left', undo: 'Undo', only: 'is the only owner. Make somebody else one first.', settings: 'Who may do what', not: 'Only an owner, or somebody above them, can do this.', free: 'They hold nothing. You can say goodbye.', bye: 'Say goodbye', last: 'Last day', laterLine: 'Until the end of that day they work as before. Then their access ends by itself, all of this is handed over, and pay stops.', nowLine: 'Their access ends at once. Pay counts up to and with that day.', plan: 'Leaves {d}', planned: '{who} has their last day {d}', same: 'Goes to whoever does the same work and has the least of it', open: 'Will stand open in the rota', more: 'more' },
  { leaves: 'nghỉ việc', all: 'Giao hết cho', nobody: 'Không ai', choose: 'Chọn', go: 'Bàn giao', people: 'Người của họ', agents: 'Trợ lý của họ', lists: 'Việc định kỳ', pages: 'Trang', rooms: 'Phòng', days: 'Lịch sắp tới', customers: 'Khách', orders: 'Đơn đang làm', yes: 'Duyệt cho', shifts: 'Ca sắp tới', teams: 'Trưởng nhóm', logins: 'Tài khoản chung', change: 'Mỗi tài khoản sẽ cần đổi mật khẩu', done: 'đã nghỉ việc', undo: 'Hoàn tác', only: 'là chủ duy nhất. Hãy chọn thêm một chủ khác trước.', settings: 'Ai được làm gì', not: 'Chỉ chủ hoặc cấp trên của họ mới làm được.', free: 'Không có gì phải bàn giao.', bye: 'Chia tay', last: 'Ngày làm cuối', laterLine: 'Đến hết ngày đó họ vẫn làm như thường. Sau đó quyền vào tự khép lại, mọi việc được bàn giao và ngừng tính lương.', nowLine: 'Quyền vào khép lại ngay. Lương tính đến hết ngày đó.', plan: 'Nghỉ từ sau {d}', planned: '{who} làm ngày cuối vào {d}', same: 'Giao cho người cùng việc đang ít việc nhất', open: 'Để trống trong lịch ca', more: 'nữa' },
)
const ICON = { people: UsersRound, agents: UsersRound, rows: ListTodo, lists: ListTodo, pages: FileText, rooms: MessageCircle, days: CalendarDays, customers: Inbox, orders: ShoppingBag, yes: ShieldCheck, shifts: CalendarClock, teams: Flag, logins: KeyRound } as const
export function Leaving({ person }: { person: Person }) {
  const box = useBox(), t = useT(), { toast } = useToast(), people = usePeople(), all = useAll('person'), rows = useAll('row'), [given, setGiven] = useState<Record<string, string | null | undefined>>({}), able = may(box, box.me, 'leave', person.id), owner = isOwner(box.one('person', box.me)), today = useToday(), planned = useAll('stay').find((one) => one.id === person.id)?.leaves, [last, setLast] = useState(planned?.on ?? today), later = last > today, /** What there still is after that day. */ held = useMemo(() => heapsOf(box, person.id, later ? endOf(box, last) : undefined), [box, person, all, rows, later, last])
  // Who gives a yes and who leads a team stands on the house, and only an owner writes there: whoever is asked for them finds it done by the owners.
  const heaps = held.filter((one) => owner || (one.kind !== 'yes' && one.kind !== 'teams' && one.kind !== 'logins')), hints = useMemo(() => new Map(held.map((one) => [one.id, suggest(box, person.id, one)])), [box, person, held])
  const whom = (heap: Heap) => { const said = heap.id in given ? given[heap.id] : planned && heap.id in planned.to ? planned.to[heap.id] : hints.get(heap.id)?.to; return said ?? undefined }, chosen = () => Object.fromEntries(heaps.map((one) => [one.id, whom(one)]))
  const plan = () => { planLeave(box, person.id, last, chosen()); go('people', person.id); toast({ type: 'success', title: fill(t.planned, { who: person.name, d: dayWords(last, true) }), action: { label: t.undo, onClick: () => { box.undo() } } }) }
  const run = () => { if (later) { plan(); return } handOver(box, person.id, chosen(), Date.now(), last < today ? endOf(box, last) : Date.now()); go('people', person.id); toast({ type: 'success', title: `${person.name} ${t.done}`, action: { label: t.undo, onClick: () => { box.undo() } } }) }
  const whole = [...new Set(heaps.map(whom))]
  return (
    <div className="ws-sheet ws-leaving">
      <a data-up="" className="ws-quiet" href={to('people', person.id)}><ArrowLeft aria-hidden="true" />{person.name}</a>
      <header><Face name={person.name} src={person.photo} size={104} /><h1>{person.name}{able || isLast(box, person.id) ? ` ${t.leaves}` : ''}</h1></header>
      {!able ? isLast(box, person.id) ? <div className="ws-leaving-last"><p>{person.name} {t.only}</p><a className="ws-do" data-quiet="" href={to('settings', 'people')}>{t.settings}</a></div> : <p className="ws-none">{t.not}</p> : <>
        <label className="ws-leaving-day"><span><b>{t.last}</b><small>{later ? t.laterLine : t.nowLine}</small></span><DateBox required className="ws-box" value={last} onChange={(event) => { if (event.target.value) setLast(event.target.value) }} /></label>
        {heaps.length ? <>
          <p className="ws-leaving-all">{t.all}<Whom value={whole.length === 1 ? whole[0] : undefined} mixed={whole.length > 1} not={person.id} onPick={(id) => setGiven(Object.fromEntries(heaps.map((one) => [one.id, id ?? null])))} /></p>
          <ul>{heaps.map((heap) => { const Icon = ICON[heap.kind], names = namesOf(heap); return <li key={heap.id}>
            <strong>{heap.items.length}</strong>
            <div><b>{heap.table ? <Glyph icon={heap.table.icon} size={18} /> : <Icon aria-hidden="true" />}{heap.table?.name ?? t[heap.kind as Exclude<Heap['kind'], 'rows'>]}</b>{heap.kind === 'people' ? <Faces ids={heap.items} size={30} most={9} /> : heap.kind === 'agents' ? <span className="ws-leaving-agents">{heap.items.map((id) => <AgentFace key={id} person={people.get(id)} size={30} />)}</span> : <small>{names.slice(0, 3).join(', ')}{names.length > 3 ? ` +${names.length - 3} ${t.more}` : ''}</small>}{!(heap.id in given) && hints.get(heap.id)?.same ? <small>{t.same}</small> : heap.kind === 'shifts' && !whom(heap) ? <small>{t.open}</small> : heap.kind === 'logins' ? <small>{t.change}</small> : null}</div>
            <ArrowRight aria-hidden="true" /><Whom value={whom(heap)} not={person.id} onPick={(id) => setGiven({ ...given, [heap.id]: id ?? null })} />
          </li> })}</ul></> : <p className="ws-none">{t.free}</p>}
        <footer><Do icon={<UserCheck aria-hidden="true" />} label={later ? fill(t.plan, { d: dayWords(last) }) : heaps.length ? t.go : t.bye} onClick={run} /></footer>
      </>}
    </div>
  )
  function namesOf(heap: Heap): string[] { return heap.items.map((id) => (heap.kind === 'rows' ? rowName(box, id) : heap.kind === 'lists' ? box.one('list', id)?.name : heap.kind === 'pages' ? box.one('doc', id)?.title : heap.kind === 'rooms' ? box.one('room', id)?.name : heap.kind === 'customers' ? box.one('thread', id)?.who.name : heap.kind === 'days' ? box.one('day', id)?.title : heap.kind === 'orders' ? box.one('order', id)?.number : heap.kind === 'yes' ? gateSays(box, box.one('gate', id)!, box.one('house', 'house')!.lang) : heap.kind === 'shifts' ? dayWords(dayKey(box.one('duty', id)?.start ?? 0)) : heap.kind === 'logins' ? box.one('login', id)?.name : heap.kind === 'teams' ? box.one('house', 'house')?.teams?.find((one) => one.id === id)?.name : '') || '…') }
}
function Whom({ value, mixed, not, onPick }: { value: string | undefined; mixed?: boolean; not: string; onPick: (id: string | undefined) => void }) {
  const t = useT(), people = useAll('person').filter((one) => works(one) && one.id !== not), one = people.find((each) => each.id === value)
  return <Pop label={t.all} align="end" trigger={<button type="button" className="ws-whom">{one ? <Face name={one.name} src={one.photo} size={32} /> : <UserRound aria-hidden="true" />}<b>{one ? firstName(one) : mixed ? t.choose : t.nobody}</b><ChevronDown aria-hidden="true" /></button>}>{(close) => <PickList label={t.all} chosen={value ? [value] : []} onPick={(id) => { onPick(id || undefined); close() }} items={[...people.map((each) => ({ id: each.id, label: each.name, line: each.role, mark: <Face name={each.name} src={each.photo} size={26} /> })), { id: '', label: t.nobody, mark: <UserRound aria-hidden="true" /> }]} />}</Pop>
}
