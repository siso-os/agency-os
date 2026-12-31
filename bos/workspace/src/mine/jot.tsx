// origin: siso build. One line that becomes a task: what it understood lights up while you type, and stands beside it as it will be kept.
import type { ReactNode } from 'react'
import { X, CalendarDays, CircleHelp, Clock, CornerDownLeft, Hourglass, Repeat as Again, Table2 } from 'lucide-react'
import { dateFormat, getLocale, intlLocale } from '@siso-blocks/bos/ui'
import { useBox, useHouse } from '../base/box.ts'
import { rowName } from '../base/links.ts'
import { Faces, Tag } from '../base/parts.tsx'
import { dayAfter } from '../base/clock.ts'
import { fold, words } from '../base/words.ts'
import { say, sayRepeat, upFirst } from '../calendar/say.ts'
import { dayAt, optionOf, sayAfter } from '../fields/api.ts'
import { type Mark, type Read } from './read.ts'
import { nowIn, tasksTable } from './work.ts'
import { useComes } from '../tables/comes.tsx'
import { AddedTasks, TaskMic } from './speak.tsx'
import { useJot, type JotProps } from './use-jot.ts'
import './jot.css'

export { useLiteralDates } from './use-jot.ts'

const useT = words(
  { line: 'Add a task', plain: 'Keep as text', put: 'Add', kept: 'Added', today: 'Today', tomorrow: 'Tomorrow', none: 'There is no table for tasks yet', nobody: 'Nobody here is called', nothing: 'Nothing here is called' },
  { line: 'Thêm việc', plain: 'Giữ nguyên văn bản', put: 'Thêm', kept: 'Đã thêm', today: 'Hôm nay', tomorrow: 'Ngày mai', none: 'Chưa có bảng nào cho công việc', nobody: 'Không ai ở đây tên là', nothing: 'Không có gì ở đây tên là' },
)
const hour = (minutes: number) => dateFormat(intlLocale(getLocale()), { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }).format(minutes * 60_000)
export function Jot(props: JotProps) {
  const { big, onDone, autoFocus, placeholder } = props
  const t = useT()
  const { line, setLine, under, input, literal, said, review, added, setAdded, put } = useJot(props, t.none)
  const bits: ReactNode[] = []; let last = 0
  for (const one of said?.marks ?? []) { bits.push(line.slice(last, one.from), <mark key={one.from} data-is={one.is} onPointerDown={one.is === 'day' ? event => event.preventDefault() : undefined} onClick={one.is === 'day' ? () => literal.plain(one) : undefined}>{line.slice(one.from, one.until)}</mark>); last = one.until }
  bits.push(line.slice(last))
  return (
    <form className="ws-jot" data-big={big || undefined} onSubmit={(event) => { event.preventDefault(); put() }}>
      <div className="ws-jot-line"><div ref={under} aria-hidden="true">{bits}</div><input ref={input} value={line} autoFocus={autoFocus} spellCheck={false} autoComplete="off" enterKeyHint="done" placeholder={placeholder ?? t.line} aria-label={placeholder ?? t.line} onChange={(event) => setLine(event.target.value.normalize('NFC'))} onScroll={(event) => { if (under.current) under.current.scrollLeft = event.currentTarget.scrollLeft }} />{big && !onDone ? <TaskMic ref={review} line={line} done={saved => { setLine(''); setAdded(saved) }} /> : null}<button type="submit" aria-label={t.put} disabled={!said?.title}><CornerDownLeft aria-hidden="true" /></button></div>
      {said && (said.marks.length || said.table || said.missed) ? <JotSays said={said} line={line} onPlain={literal.plain} /> : null}
      {added ? <AddedTasks key={added.rows[0]?.id} saved={added} dismiss={() => setAdded(undefined)} /> : null}
    </form>
  )
}
/** "Nobody here is called Zed": said while it is typed, and again when it was put down. */
export const useMissed = () => { const t = useT(); return (signs: string[] = []) => signs.map((one) => `${one[0] === '@' ? t.nobody : t.nothing} ${one.slice(1)}`).join('. ') }
function Missed({ signs }: { signs?: string[] }) { const say = useMissed(); return signs ? <span data-missed=""><CircleHelp aria-hidden="true" />{say(signs)}</span> : null }
/** What was understood, as it will be kept. */
export function JotSays({ said, line, onPlain }: { said: Read; line?: string; onPlain?: (mark: Mark) => void }) {
  const t = useT(), dates = said.marks.filter(mark => mark.is === 'day')
  const date = (start: boolean, content: ReactNode) => {
    const mark = dates.find(one => /^(not before|khong (lam )?truoc) /.test(fold(line?.slice(one.from, one.until) ?? '')) === start)
    if (!mark || !line || !onPlain) return <span>{content}</span>
    const keep = t.plain + ' · ' + line.slice(mark.from, mark.until)
    return <button type="button" title={keep} aria-label={keep} onPointerDown={event => event.preventDefault()} onClick={() => onPlain(mark)}>{content}<X aria-hidden="true" /></button>
  }
  const box = useBox(), { lang } = useHouse(), c = useComes(), now = nowIn(box).day, dayName = (day: string) => day === now ? t.today : day === dayAfter(now) ? t.tomorrow : say(dayAt(day), { weekday: 'long', day: 'numeric', month: 'short' }), table = box.one('table', said.table) ?? tasksTable(box.all('table'))
  return <p className="ws-jot-says" role="status">
    {said.day ? date(false, <><CalendarDays aria-hidden="true" />{upFirst(dayName(said.day))}</>) : null}
    {said.time !== undefined ? <span><Clock aria-hidden="true" />{hour(said.time)}{said.until !== undefined ? ` – ${hour(said.until)}` : ''}</span> : null}
    {said.notBefore ? date(true, <><Hourglass aria-hidden="true" />{`${c.notBefore} ${say(dayAt(said.notBefore), { weekday: 'long', day: 'numeric', month: 'short' })}`}</>) : null}
    {said.again && said.day ? <span><Again aria-hidden="true" />{upFirst(said.after ? sayAfter(said.again, lang ?? 'en') : sayRepeat(said.again, said.day, lang))}</span> : null}
    {said.who.length ? <Faces ids={said.who} size={22} names={said.who.length === 1} /> : null}
    {Object.entries(said.values).flatMap(([id, value]) => { const field = table?.fields.find((one) => one.id === id); return (Array.isArray(value) ? value : [value]).map((one) => (field?.type === 'link' ? <span key={one}>{rowName(box, one)}</span> : <Tag key={one} choice={optionOf(field, one)} />)) })}
    <Missed signs={said.missed} />
    {said.table ? <span><Table2 aria-hidden="true" />{table?.name}</span> : null}
  </p>
}
