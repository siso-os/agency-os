// origin: siso build. "/" on the line you write on: what it can become, and how it is understood while it is being typed.
import { useMemo, type ComponentType, type SVGProps } from 'react'
import { ChartNoAxesColumn, CalendarPlus, Check, Clock, FileText, Bot, X } from 'lucide-react'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import type { Room } from '../base/model.ts'
import { Faces } from '../base/parts.tsx'
import type { Pickable } from '../base/pop.tsx'
import { clock, fold, words } from '../base/words.ts'
import { offOn } from '../calendar/free.ts'
import { say, upFirst } from '../calendar/say.ts'
import { dayIn, zoneOf } from '../calendar/times.ts'
import { JotSays, type useLiteralDates } from '../mine/jot.tsx'
import { dayAt } from '../fields/values.ts'
import { MAKES, readJob, readMeet, readTask, readVote, type Make } from './make.ts'

const ICON: Record<Make, ComponentType<SVGProps<SVGSVGElement>>> = { task: Check, meet: CalendarPlus, vote: ChartNoAxesColumn, job: Bot, page: FileText }
export const useMakeWords = words(
  { make: 'Make something', task: 'Task', meet: 'Meeting', vote: 'Question', job: 'Job for an agent', page: 'Page', task_: 'Call Mai tomorrow 9am @Hana', meet_: 'Plan for spring Friday 14:00', vote_: 'Where do we eat? Pho, pizza, salad', job_: 'Find three rooms for sixty people', page_: 'What it is called', stop: 'Back to a message' },
  { make: 'Tạo mới', task: 'Việc', meet: 'Cuộc họp', vote: 'Câu hỏi', job: 'Giao cho trợ lý', page: 'Trang', task_: 'Gọi Mai mai 9h @Hana', meet_: 'Họp kế hoạch thứ sáu 14:00', vote_: 'Trưa nay ăn gì? Phở, bún chả, cơm', job_: 'Tìm ba phòng cho sáu mươi người', page_: 'Tên trang', stop: 'Trở lại tin nhắn' },
)
/** "/" alone brings up all, "/me" the ones that begin so. */
export function useMakes(asked: string | null): Pickable[] {
  const t = useMakeWords()
  return useMemo(() => (asked === null ? [] : MAKES.filter((one) => !asked || [one, fold(t[one])].some((name) => name.startsWith(fold(asked))) || fold(t[one]).split(' ').some((word) => word.startsWith(fold(asked)))).map((one) => { const Icon = ICON[one]; return { id: one, label: t[one], line: t[`${one}_`], mark: <Icon width={18} height={18} aria-hidden="true" /> } })), [asked, t])
}
export const isMake = (said: string | undefined): said is Make => MAKES.includes(said as Make)
/** "/task Call Mai": the word and what follows it. */
export const madeOf = (words: string): { make: Make; rest: string } | null => { const met = /^\/(\p{L}+)\s([\s\S]*)$/u.exec(words), make = met?.[1]!.toLowerCase(); return isMake(make) ? { make, rest: met![2]! } : null }
export function DoesChip({ make, onStop }: { make: Make; onStop: () => void }) { const t = useMakeWords(), Icon = ICON[make]; return <span className="ws-does"><Icon aria-hidden="true" />{t[make]}<button type="button" aria-label={t.stop} title={t.stop} onClick={onStop}><X aria-hidden="true" /></button></span> }

/** What it will be, if it were sent now. */
export function Becomes({ make, line, said, room, literal }: { literal?: ReturnType<typeof useLiteralDates>; make: Make; line: string; said: string; room: Room }) {
  const box = useBox(), { lang } = useHouse(); useAll('row')
  if (!line.trim() || make === 'page') return null
  if (make === 'task') { const read = readTask(box, line, literal?.marks); return read.marks.length || read.table ? <div className="ws-becomes"><JotSays said={read} line={line} onPlain={literal?.plain} /></div> : null }
  if (make === 'vote') return <div className="ws-becomes">{readVote(line, lang).options.map((one) => <span key={one}>{one}</span>)}</div>
  if (make === 'job') { const { agent } = readJob(box, room, said); return agent ? <div className="ws-becomes"><Faces ids={[agent.id]} size={24} names /></div> : null }
  const meet = readMeet(box, room, line)
  return <div className="ws-becomes"><span><Clock aria-hidden="true" />{upFirst(say(meet.start, { weekday: 'long', day: 'numeric', month: 'short' }))}, {clock(meet.start)} – {clock(meet.end)}</span><Faces ids={meet.people} size={24} most={8} /></div>
}
