// origin: siso build. Everyone's week: who is at work this minute, seven bars each, what each week comes to, and the weeks that wait for a yes. A row opens the week.
import { useMemo, useState } from 'react'
import { Check, ChevronRight } from 'lucide-react'
import { Button, getLocale, intlLocale, dateFormat, formatNumber, useToast } from '@siso-blocks/bos/ui'
import { Face, useNow } from '@siso-blocks/bos'
import { useAll, useBox, useMe } from '../base/box.ts'
import { called } from '../base/called.ts'
import type { Week } from '../base/model.ts'
import { TONE } from '../base/glyph.tsx'
import { rowName } from '../base/links.ts'
import { clock, dayStart, to, words } from '../base/words.ts'
import { LeftOut } from '../logins/sure.tsx'
import { useSure } from '../logins/use-sure.ts'
import { Bar } from '../tables/fields.tsx'
import { dayAt, dayKey } from '../fields/values.ts'
import { awayOn, daysOn, hm, mondayOf, running, weekId, weekOf } from './hours.ts'
import { mayAnswerFor, works } from '../base/line.ts'
import { useMoney } from '../pay/say.ts'
import { useMoves } from '../pay/use.ts'
import { counter, movedIn, withoutWorth } from '../pay/week.ts'
import { countsAll, sayYes, sayYesToAll } from '../pay/week-acts.ts'
import { fill, useW, wrongSays } from '../pay/week-say.ts'
import { WeekStep } from './parts.tsx'

const useT = words(
  { here: 'at work now', since: 'since', off: 'Not on the clock', holiday: 'Holiday', sick: 'Sick', other: 'Away', yes: 'Agree', yessed: 'Agreed', sent: 'Handed in', backed: 'Sent back', of: 'of', open: 'Open the week of {who}' },
  { here: 'đang làm việc', since: 'từ', off: 'Chưa vào ca', holiday: 'Nghỉ phép', sick: 'Nghỉ ốm', other: 'Vắng', yes: 'Duyệt', yessed: 'Đã duyệt', sent: 'Đã nộp', backed: 'Bị trả lại', of: 'trên', open: 'Mở tuần của {who}' },
)
export function Crew() {
  const box = useBox(), t = useT(), w = useW(), money = useMoney(), { toast } = useToast(), { held } = useSure(), me = useMe(), now = useNow(30_000), this_ = mondayOf(now), people = useAll('person').filter(works), shifts = useAll('shift'), leaves = useAll('leave'), weeks = useAll('week'), moves = useMoves(), lang = intlLocale(getLocale()), today = dayKey(now)
  const can = (who: string) => who !== me.id && mayAnswerFor(box, me.id, who, 'week')
  // It opens at the week that has waited longest, for that is what somebody comes here for.
  const [monday, setMonday] = useState(() => { const first = weeks.filter((one) => one.state === 'sent' && can(one.who)).map((one) => one.monday).sort()[0]; return first ? mondayOf(dayAt(first)) : this_ })
  const changed = useMemo(() => { const count = counter(box), all = countsAll(box) && !held; return new Set(weeks.filter((one) => one.state !== 'back' && one.monday === dayKey(monday)).filter((one) => movedIn(all ? one : (withoutWorth(one) as Week), count(one.who, one.monday)).length).map((one) => one.id)) }, [box, monday, held, weeks, ...moves])
  const rows = people.map((person) => { const own = shifts.filter((one) => one.who === person.id), days = weekOf(own, monday, now); const week = weeks.find((one) => one.id === weekId(person.id, monday)); return { person, on: running(own, person.id), away: awayOn(leaves, person.id, today), days, total: week && week.state !== 'back' ? week.minutes : days.reduce((a, z) => a + z, 0), week } }).sort((a, z) => Number(z.week?.state === 'sent') - Number(a.week?.state === 'sent') || Number(!!z.on) - Number(!!a.on))
  const here = rows.filter((one) => one.on), waits = rows.filter((one) => one.week?.state === 'sent' && can(one.person.id)), ready = waits.filter((one) => !changed.has(one.week!.id)), top = Math.max(10 * 60, ...rows.flatMap((one) => one.days))
  const all = () => { const { done, left } = sayYesToAll(box, ready.map((one) => one.week!.id), w.noticeYes), stays = left.length + waits.length - ready.length; toast({ type: stays ? 'info' : 'success', title: fill(w.allDone, { n: done.length }), ...(stays ? { description: fill(w.allLeft, { n: stays }) } : {}) }) }
  return (
    <>
      <div className="ws-here-now"><strong>{here.length}</strong><span>{t.here}</span><ul>{here.map(({ person, on }) => <li key={person.id}><Face name={person.name} src={person.photo} size={54} /><b>{called(person)}</b><small>{t.since} {clock(on!.start)}</small></li>)}</ul></div>
      <section className="ws-block ws-crew">
        <header><WeekStep monday={monday} now={this_} onStep={setMonday} />{ready.length > 1 ? <Button size="sm" onClick={all}><Check aria-hidden="true" />{fill(w.all, { n: formatNumber(ready.length) })}</Button> : null}</header>
        <LeftOut says={w.left} />
        <ul>{rows.map(({ person, on, away, days, total, week }) => <li key={person.id}>
          <a className="ws-crew-open" href={to('time', 'week', person.id, dayKey(monday))} aria-label={fill(t.open, { who: person.name })} />
          <span className="ws-crew-who"><Face name={person.name} src={person.photo} size={40} /><span><b>{person.name}</b><small>{away ? t[away.kind] : on ? (on.on && rowName(box, on.on)) || `${t.since} ${clock(on.start)}` : t.off}</small></span></span>
          <ol aria-label={hm(total)}>{days.map((minutes, n) => { const day = daysOn(monday, n), off = awayOn(leaves, person.id, dayKey(day)); return <li key={n} title={`${dateFormat(lang, { weekday: 'long' }).format(day)} ${off ? t[off.kind] : hm(minutes)}`} data-off={!!off || undefined} data-none={!minutes || undefined} data-today={day === dayStart(now) || undefined}><i style={{ blockSize: `${minutes / top * 100}%` }} /><small>{dateFormat(lang, { weekday: 'narrow' }).format(day)}</small></li> })}</ol>
          <div className="ws-crew-sum"><b>{hm(total)}</b><small>{t.of} {person.hours ?? 40}</small><Bar value={total / ((person.hours ?? 40) * 60) * 100} /></div>
          <Answer week={week} changed={!!week && changed.has(week.id)} can={can(person.id)} worth={week?.pay && !week.pay.wants && week.state !== 'back' ? money(week.pay.sum) : undefined} label={`${t.yes}, ${person.name}`} onYes={() => { const wrong = sayYes(box, week!.id, w.noticeYes); if (wrong) toast({ type: 'warning', title: wrongSays(w, wrong) }) }} />
          <ChevronRight className="ws-crew-go" aria-hidden="true" />
        </li>)}</ul>
      </section>
    </>
  )
}
/** What the week comes to, and where it stands; one that nothing changed in can be agreed to from here. */
function Answer({ week, changed, can, worth, label, onYes }: { week?: Week; changed: boolean; can: boolean; worth?: string; label: string; onYes: () => void }) {
  const t = useT(), w = useW()
  if (!week) return <span className="ws-crew-do" />
  const [tone, says] = changed ? ['warn', w.tagMoved] as const : week.paid ? ['ok', w.tagPaid] as const : week.state === 'yes' ? ['ok', t.yessed] as const : week.state === 'back' ? ['crit', t.backed] as const : ['info', t.sent] as const
  return <span className="ws-crew-do">{worth ? <b>{worth}</b> : null}{week.state === 'sent' && can && !changed ? <button type="button" className="ws-quiet" aria-label={label} onClick={onYes}><Check aria-hidden="true" />{t.yes}</button> : <span className="ws-tag" data-dot="" title={week.why} style={TONE[tone]}>{says}</span>}</span>
}
