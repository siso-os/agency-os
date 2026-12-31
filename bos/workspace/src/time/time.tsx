// origin: siso build. Your clock and week share a card. Beside it are everyone’s week and days off.
import { Suspense, useState } from 'react'
import { ArrowRight, Check, ChevronDown, Lock, Trash2 } from 'lucide-react'
import { Button, getLocale, intlLocale, TimeBox, useToast } from '@siso-blocks/bos/ui'
import { useNow } from '@siso-blocks/bos'
import { Imprint } from '../punch/imprint.tsx'
import { useAll, useBox, useMe, useOne, usePeople } from '../base/box.ts'
import { newId, type Shift } from '../base/model.ts'
import { TONES, TONE } from '../base/glyph.tsx'
import { rowName } from '../base/links.ts'
import { late } from '../base/late.ts'
import { Head } from '../base/parts.tsx'
import { Pop } from '../base/pop.tsx'
import { clock, dayStart, gather, to, when, words } from '../base/words.ts'
import { Bar } from '../tables/fields.tsx'
import { dayKey } from '../fields/values.ts'
import { useSure } from '../logins/use-sure.ts'
import { fill, useW, wrongSays } from '../pay/week-say.ts'
import { handIn } from '../pay/week-acts.ts'
import { Crew } from './crew.tsx'
import { AskOff, DaysOff } from './off.tsx'
import { nobody } from './right.ts'
import { useRight } from './right-say.ts'
import { FORGOTTEN, HOUR, MINUTE, awayOn, daysOn, hm, inTheWay, minutesIn, minutesOf, mondayOf, running, shut, weekId, weekOf } from './hours.ts'
import { PickWork, WeekStep } from './parts.tsx'
import './time.css'

const useT = words(
  { time: 'Time', yours: 'Yours', crew: 'Everyone', off: 'Days off', start: 'Start the clock', stop: 'Stop', on: 'Pick work', since: 'since', today: 'today', forgot: 'The clock is still running. When did you stop?', keep: 'Save', still: 'Still working', week: 'Your week', of: 'of', send: 'Hand in the week', sent: 'Handed in', yes: 'Agreed', back: 'Sent back', reopen: 'Take it back', from: 'From', until: 'Until', rest: 'Rest, minutes', note: 'Note', bin: 'Take it out', clash: 'You already have hours there:', order: 'It ends before it begins.', holiday: 'Holiday', sick: 'Sick', other: 'Away', went: 'Where it went', nothing: 'Nothing chosen', add: 'Add hours', worth: 'Day by day, and what it comes to', free: 'Tap a day to add your hours.' },
  { time: 'Giờ làm', yours: 'Của bạn', crew: 'Mọi người', off: 'Ngày nghỉ', start: 'Bắt đầu tính giờ', stop: 'Dừng', on: 'Chọn việc', since: 'từ', today: 'hôm nay', forgot: 'Đồng hồ vẫn đang chạy. Bạn đã dừng lúc nào?', keep: 'Lưu', still: 'Vẫn đang làm', week: 'Tuần của bạn', of: 'trên', send: 'Nộp tuần này', sent: 'Đã nộp', yes: 'Đã duyệt', back: 'Bị trả lại', reopen: 'Lấy lại', from: 'Từ', until: 'Đến', rest: 'Nghỉ, phút', note: 'Ghi chú', bin: 'Bỏ đi', clash: 'Bạn đã có giờ ở đó:', order: 'Giờ kết thúc trước giờ bắt đầu.', holiday: 'Nghỉ phép', sick: 'Nghỉ ốm', other: 'Vắng', went: 'Thời gian đi đâu', nothing: 'Chưa chọn', add: 'Thêm giờ', worth: 'Từng ngày và số tiền', free: 'Chọn ngày để thêm giờ làm.' },
)
const HomeTime = late(() => import('../boats/home-time.tsx'), 'large')
const Machine = late(() => import('../punch/machine.tsx'), 'large')
const WeekPage = late(() => import('../pay/week.tsx'))
export default function Time({ path: [tab, who, monday] }: { path: string[] }) {
  const t = useT(), me = useMe(), here = tab === 'everyone' || tab === 'off' ? tab : tab === 'week' && who !== me.id ? 'everyone' : 'yours'
  return (
    <div className="ws-sheet ws-time">
      <Head title={t.time} act={here === 'off' ? <AskOff /> : null}><nav className="ws-two" aria-label={t.time}>{(['yours', 'everyone', 'off'] as const).map((one) => <a key={one} href={to('time', one === 'yours' ? undefined : one)} aria-current={here === one ? 'page' : undefined}>{one === 'everyone' ? t.crew : t[one]}</a>)}</nav></Head>
      {here === 'everyone' ? <Crew /> : here === 'off' ? <DaysOff /> : <Clock key={tab === 'task' ? who : undefined} task={tab === 'task' ? who : undefined} />}
      {tab === 'week' && who && monday ? <WeekPage who={who} monday={monday} /> : null}
    </div>
  )
}

export function Clock({ task, quick, done: afterPunch }: { task?: string; quick?: { id?: string }; done?: (immediate?: boolean) => void }) {
  const box = useBox(), t = useT(), me = useMe(), shifts = useAll('shift').filter((one) => one.who === me.id), on = running(shifts, me.id), now = useNow(on ? 1000 : 30_000)
  useAll('row')
  const [last, setLast] = useState<string | undefined>(task && box.one('row', task) ? task : undefined), [later, setLater] = useState(false), work = on ? on.on : last, today = dayStart(now), done = shifts.filter((one) => (one.end ?? now) > today && one.start < daysOn(today, 1))
  const minutes = minutesOf(done, today, daysOn(today, 1), now), length = on ? Math.max(0, now - on.start) : 0, asks = !!on && length > FORGOTTEN && !later
  const start = () => { const id = newId(); box.put('shift', { id, who: me.id, start: Date.now(), on: last }) }, stop = (end = Date.now()) => { if (on) { setLast(task && box.one('row', task) ? task : on.on); setLater(false); box.patch('shift', on.id, { end: Math.max(end, on.start + MINUTE) }) } }
  const w = useW(), { toast } = useToast(), { held } = useSure(), this_ = mondayOf(now), [selected, setMonday] = useState<number>(), monday = selected ?? this_, [open, setOpen] = useState<string | null>(null), leaves = useAll('leave'), week = useOne('week', weekId(me.id, monday)), people = usePeople()
  const [leaving, setLeaving] = useState<{ id: string; start: number; at: number }>()
  const finish = () => { setLeaving(undefined); afterPunch?.(true) }
  const punch = () => {
    if ((quick && quick.id !== on?.id) || box.me !== me.id || running(box.all('shift'), me.id)?.id !== on?.id) return
    setMonday(undefined)
    if (on) {
      stop()
      if (box.one('shift', on.id)?.end) setLeaving({ id: on.id, start: on.start, at: Date.now() })
    } else {
      setLeaving(undefined)
      start()
      afterPunch?.()
    }
  }
  const mine = shifts.filter((one) => (one.end ?? now) > monday && one.start < daysOn(monday, 7)), days = weekOf(mine, monday, now), total = days.reduce((a, z) => a + z, 0), agreed = (me.hours ?? 40) * 60, locked = shut(week), lang = intlLocale(getLocale())
  const went = [...gather(mine, (one) => one.on ?? '')].map(([id, list]) => ({ id, name: (id && rowName(box, id)) || t.nothing, minutes: list.reduce((n, one) => n + minutesIn(one, monday, daysOn(monday, 7), now), 0) })).filter((one) => one.minutes).sort((a, z) => z.minutes - a.minutes), tone = (id: string) => (id ? TONES[1 + (went.filter((one) => one.id).findIndex((one) => one.id === id) % 5)]! : 'neutral')
  const add = (day: number) => {
    let start = day + 9 * HOUR
    for (const other of [...shifts].sort((a, b) => a.start - b.start)) {
      if (other.start <= start && other.end && other.end > start) start = other.end
    }
    const one: Shift = { id: newId(), who: me.id, start, end: start + HOUR }
    const after = Math.min(...shifts.filter((other) => other.start > start).map((other) => other.start), daysOn(day, 1))
    if (after - start >= 15 * MINUTE && !inTheWay(shifts, { ...one, end: start + MINUTE }, now)) { box.put('shift', { ...one, end: Math.min(one.end!, after) }); setOpen(one.id) }
  }
  return (
    <section className="ws-week-own pc-time">
      <div className="pc-top">
        <WeekStep monday={monday} now={this_} onStep={(day) => setMonday(day === this_ ? undefined : day)} />
          <PickWork value={work} onPick={(id) => (on ? box.patch('shift', on.id, { on: id }) : setLast(id))} trigger={<button type="button" className="ws-clock-on"><span>{(work && rowName(box, work)) || t.on}</span><ChevronDown aria-hidden="true" /></button>} />
      </div>
      {asks ? <form className="ws-clock-ask" onSubmit={(event) => { event.preventDefault(); const [h = 0, m = 0] = String(new FormData(event.currentTarget).get('end')).split(':').map(Number), at = dayStart(on.start) + (h * 60 + m) * MINUTE; stop(at <= on.start ? at + 24 * HOUR : at) }}><b>{t.forgot}</b><TimeBox name="end" required defaultValue="17:30" className="ws-box" aria-label={t.forgot} /><Button size="sm" type="submit">{t.keep}</Button><button type="button" className="ws-quiet" onClick={() => setLater(true)}>{t.still}</button></form> : null}
      <Suspense fallback={null}><Machine auto={!!quick} running={!!on} punch={punch} timer={hm(on ? length / MINUTE : minutes)} seconds={on ? String(Math.floor(length / 1000) % 60).padStart(2, '0') : undefined} week={[monday, daysOn(monday, 6)].map(day => new Intl.DateTimeFormat(lang, {month:'short', day:'numeric'}).format(day)).join(' – ')} seal={week && t[week.state]}>
        <ol className="ws-week-days pc-days">
          {days.map((minutes, n) => {
            const day = daysOn(monday, n), key = dayKey(day), away = awayOn(leaves, me.id, key), soon = day > now, today = day === dayStart(now)
            const stamps = mine.filter((one) => ((one.end ?? now) > day || (one.fixes && nobody(one) && one.start >= day)) && one.start < daysOn(day, 1)).sort((a, b) => a.start - b.start)
            const date = <><b>{new Intl.DateTimeFormat(lang, { weekday: 'short' }).format(day)}</b> {new Date(day).getDate()}</>
            return <li key={key} data-today={today || undefined} data-soon={soon || undefined}>
              {locked || soon || away ? <span>{date}</span> : <button className="ws-track-add" type="button" aria-label={t.add + ', ' + new Intl.DateTimeFormat(lang, {weekday:'long'}).format(day)} onClick={() => add(day)}>{date}</button>}
              <div>{away && <em>{t[away.kind]}</em>}
              {stamps.map(one => <Block key={one.id} shift={one} day={day} locked={locked || !!one.fixes?.length} open={open === one.id} onOpen={(next) => setOpen(next ? one.id : null)} />)}</div>
              <strong>{minutes ? hm(minutes) : ''}</strong>
            </li>
          })}
        </ol>
      {leaving && !on && shifts.some(s => s.id === leaving.id && s.end) ? <Suspense fallback={null}><HomeTime start={leaving.start} at={leaving.at} done={finish} /></Suspense> : null}
      </Machine></Suspense>
      <div className="pc-summary">
      <header><h2>{t.week}</h2>
          <span>{on ? `${t.since} ${dayStart(on.start) === today ? clock(on.start) : `${when(on.start)} ${clock(on.start)}`}${done.length > 1 ? ` · ${hm(minutes)} ${t.today}` : ''}` : t.today}</span>
        {week ? <span className="ws-tag" data-dot="" style={TONE[week.state === 'yes' ? 'ok' : week.state === 'back' ? 'crit' : 'info']}>{t[week.state]}{week.by && week.state !== 'sent' ? ` · ${people.get(week.by)?.name}` : ''}</span> : null}
        {week?.state === 'sent' && week.bps === undefined && !week.once ? <button type="button" className="ws-quiet" onClick={() => box.drop('week', week.id)}>{t.reopen}</button> : null}
        {!locked && total ? <Button size="sm" variant={monday === this_ ? 'outline' : 'default'} disabled={mine.some((one) => one.end === undefined)} onClick={() => { const wrong = handIn(box, dayKey(monday), { held }); toast(wrong ? { type: 'warning', title: wrongSays(w, wrong) } : { type: 'success', title: w.handed }) }}>{t.send}<ArrowRight aria-hidden="true" /></Button> : null}</header>
      {week?.state === 'back' && week.why ? <p className="ws-back">{week.why}</p> : null}
      <div className="ws-week-foot">
        <div><strong>{hm(total)}</strong><span>{t.of} {hm(agreed)}</span><Bar value={agreed ? total / agreed * 100 : 0} />{locked ? <Lock aria-hidden="true" /> : null}</div>{total ? <a className="ws-quiet ws-week-worth" href={to('time', 'week', me.id, dayKey(monday))}>{t.worth}<ArrowRight aria-hidden="true" /></a> : null}
        {went.length ? <div className="ws-went"><div className="ws-split" aria-hidden="true">{went.map((one) => <i key={one.id} style={{ flexGrow: one.minutes, ...TONE[tone(one.id)] }} />)}</div><ul aria-label={t.went}>{went.map((one) => <li key={one.id} style={TONE[tone(one.id)]}><span>{one.name}</span><b>{hm(one.minutes)}</b></li>)}</ul></div> : <p className="ws-faint">{t.free}</p>}
      </div>
      </div>
    </section>
  )
}

const hhmm = (at: number) => `${String(new Date(at).getHours()).padStart(2, '0')}:${String(new Date(at).getMinutes()).padStart(2, '0')}`
function Block({ shift, day, locked, open, onOpen }: { shift: Shift; day: number; locked: boolean; open: boolean; onOpen: (open: boolean) => void }) {
  const box = useBox(), t = useT(), name = shift.on ? rowName(box, shift.on) : '', said = `${clock(shift.start)} – ${shift.end ? clock(shift.end) : ''}${name ? `, ${name}` : ''}`
  const by = usePeople().get(shift.fixes?.at(-1)?.by ?? '')?.name, r = useRight()
  const ink = <Imprint shift={shift} day={day} until={daysOn(day, 1)} by={by} />
  if (locked) return <span className="pc-line" title={by ? `${said}. ${fill(r.stands, { who: by })}` : said}>{ink}</span>
  return <Pop label={said} open={open} onOpen={onOpen} trigger={<button type="button" className="pc-line" title={said} aria-label={said}>{ink}</button>}>{(close) => <ShiftForm shift={shift} onDone={close} labels={t} />}</Pop>
}
function ShiftForm({ shift, onDone, labels: t }: { shift: Shift; onDone: () => void; labels: ReturnType<typeof useT> }) {
  const box = useBox(), [on, setOn] = useState(shift.on), [wrong, setWrong] = useState('')
  const save = (form: FormData) => {
    const time = (name: string) => { const [h = 0, m = 0] = String(form.get(name) ?? '').split(':').map(Number); return dayStart(shift.start) + (h * 60 + m) * MINUTE }, start = time('from')
    let end = form.get('until') ? time('until') : undefined
    // "22:00 to 06:00" is a night shift; "09:00 to 08:45" is a slip.
    if (end !== undefined && end <= start) { if (start - end < 4 * HOUR) return setWrong(t.order); end = daysOn(end, 1) }
    const next: Shift = { ...shift, start, end, on, rest: String(form.get('rest') ?? '').trim() ? Math.max(0, Number(form.get('rest')) || 0) : undefined, note: String(form.get('note') ?? '').trim() || undefined }, other = inTheWay(box.all('shift'), next, Date.now())
    if (other) return setWrong(`${t.clash} ${clock(other.start)} – ${other.end ? clock(other.end) : ''}`)
    box.put('shift', next); onDone()
  }
  return (
    <form className="ws-field-form ws-shift-form" onSubmit={(event) => { event.preventDefault(); save(new FormData(event.currentTarget)) }}>
      <PickWork value={on} onPick={setOn} trigger={<button type="button" className="ws-field">{(on && rowName(box, on)) || t.on}<ChevronDown aria-hidden="true" /></button>} />
      <div><label>{t.from}<TimeBox name="from" required className="ws-box" defaultValue={hhmm(shift.start)} /></label>{shift.end === undefined ? null : <label>{t.until}<TimeBox name="until" required className="ws-box" defaultValue={hhmm(shift.end)} /></label>}<label>{t.rest}<input name="rest" type="number" min={0} max={600} step={5} inputMode="numeric" className="ws-box" defaultValue={shift.rest ?? ''} placeholder="0" /></label></div>
      <input name="note" className="ws-box" defaultValue={shift.note ?? ''} placeholder={t.note} aria-label={t.note} />
      {wrong ? <p role="alert">{wrong}</p> : null}
      <footer><button type="button" className="ws-quiet" data-danger="" onClick={() => { box.drop('shift', shift.id); onDone() }}><Trash2 aria-hidden="true" />{t.bin}</button><Button size="sm" type="submit"><Check aria-hidden="true" />{t.keep}</Button></footer>
    </form>
  )
}
