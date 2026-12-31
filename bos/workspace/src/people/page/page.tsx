// origin: siso build. One person's page, for everybody who works here: their place at their hour, what they are on now, how to reach them,
// what they are good at, their week, what they won and who they work with. Your own page is the same one with more on it.
import { Suspense, useState, type ReactNode } from 'react'
import { CalendarClock, Camera, ChevronDown, Eye, Heart, Image, KeyRound, ListChecks, LogOut, Mail, MessageCircle, MessagesSquare, Phone, Undo2 } from 'lucide-react'
import { Button, DateBox, SkeletonText, dateFormat, formatNumber, getLocale, intlLocale } from '@siso-blocks/bos/ui'
import { Face, PersonPart, PersonShell, type PersonFact } from '@siso-blocks/bos'
import { AgentFace, Who } from '../../agents/face.tsx'
import { useBox, useHouse, usePeople } from '../../base/box.ts'
import { called } from '../../base/called.ts'
import type { Department, Person } from '../../base/model.ts'
import { Level, Moment } from '../../base/art.tsx'
import { Glyph } from '../../base/glyph.tsx'
import { hrefOf, rowName } from '../../base/links.ts'
import { awayNow, isOwner, may } from '../../base/line.ts'
import { EditName, PickGround, readPicture } from '../../base/parts.tsx'
import { fill } from '../../base/money-say.ts'
import { Pop } from '../../base/pop.tsx'
import { count, go, to, words } from '../../base/words.ts'
import { late } from '../../base/late.ts'
import { usePhone } from '../../base/turn.ts'
import { placeOfZone } from '../../calendar/clocks.ts'
import { TheirClock } from '../../calendar/clocks.tsx'
import { DocCard } from '../../docs/card.tsx'
import { dayAt, dayKey, dayWords, empty } from '../../fields/values.ts'
import { NowAt } from '../../live/here.tsx'
import { useSeeAs } from '../../roles/use-as.ts'
import { Value } from '../../tables/fields.tsx'
import { directRoom } from '../../talk/api.ts'
import { hm } from '../../time/hours.ts'
import { InviteLink } from '../invite.tsx'
import { Back } from '../invites.tsx'
import { callOff } from '../leaving.ts'
import { HowIsIt, YourPeople } from '../mine.tsx'
import { doneIn } from '../stay.ts'
import { openTalk } from '../talks.ts'
import { BossFace, CoverPick } from '../who.tsx'
import { Desk } from '../../desk/index.tsx'
import { PlaceOf } from './place.tsx'
import { useThisPerson } from './use-person.ts'
import { usualOf } from './week.ts'
import './page.css'

const SalesWay = late(() => import('../../profit/sellers.tsx').then((all) => ({ default: all.SellerWay })))
const AtWork = late(() => import('../../pay/of.tsx'))
const Shelf = late(() => import('../../wins/cabinet.tsx'))
const Days = late(() => import('../../days/yours.tsx'))
const Thanked = late(() => import('../../wins/of.tsx'))

const useT = words(
  { name: 'Name', role: 'What they do', about: 'A line about them', aboutMe: 'Write a line about yourself', photo: 'Change the photo', cover: 'Change the place', write: 'Write', call: 'Call', mail: 'Email', now: 'Right now', here: 'Here', busy: 'Busy', off: 'Done for today', away: 'Not here', until: 'Away until', covers: 'covers', to: 'Answers to', since: 'Here since', planned: '{h} planned', week: 'The week', weekMine: 'Your week', usual: 'The usual hours', agreed: 'as told to everybody', good: 'Good at', goodMine: 'What you are good at', with: 'Works with', withMine: 'You work with', said: 'said it', times: '{n} times', holds: 'Looking after', holdsMine: 'You look after', none: 'Nothing with their name on it.', wrote: 'Wrote', ahead: '{n} h ahead', behind: '{n} h behind', night: 'night there', left: 'Left', last: 'Last day away', save: 'Save', again: 'They are back', last2: 'Last day', off2: 'Stay after all', firsts: 'First days', mayDo: 'What they may do', mayMine: 'What you may do', talk: 'Talk with', leaves: 'is leaving', asThem: 'See it as', level: 'Level {n}', holiday: 'Holiday', sick: 'Sick', other: 'Off', gone: 'Away', more: 'More', people: 'person|people', all: 'All of them', all15: 'All {n}', thank: 'Say thanks', offices: 'About', answer: 'customer answered|customers answered', finish: 'task finished|tasks finished', list: 'checklist finished|checklists finished', cover2: 'shift taken over|shifts taken over', dept: 'Department' },
  { name: 'Tên', role: 'Công việc', about: 'Giới thiệu', aboutMe: 'Viết một dòng về bạn', photo: 'Đổi ảnh', cover: 'Đổi cảnh', write: 'Nhắn tin', call: 'Gọi', mail: 'Email', now: 'Lúc này', here: 'Đang ở đây', busy: 'Đang bận', off: 'Đã xong hôm nay', away: 'Không có mặt', until: 'Vắng đến', covers: 'thay', to: 'Cấp trên', since: 'Làm ở đây từ', planned: 'đã xếp {h}', week: 'Tuần này', weekMine: 'Tuần của bạn', usual: 'Giờ làm thường lệ', agreed: 'theo lịch đã báo', good: 'Giỏi về', goodMine: 'Bạn giỏi về', with: 'Làm việc cùng', withMine: 'Bạn làm việc cùng', said: 'đã nói', times: '{n} lần', holds: 'Đang lo', holdsMine: 'Bạn đang lo', none: 'Chưa có gì mang tên họ.', wrote: 'Đã viết', ahead: 'sớm hơn {n} giờ', behind: 'muộn hơn {n} giờ', night: 'bên đó đang đêm', left: 'Đã nghỉ việc', last: 'Ngày vắng cuối cùng', save: 'Lưu', again: 'Đã trở lại', last2: 'Ngày làm cuối', off2: 'Ở lại', firsts: 'Những ngày đầu', mayDo: 'Được làm gì', mayMine: 'Bạn được làm gì', talk: 'Nói chuyện với', leaves: 'nghỉ việc', asThem: 'Xem như', level: 'Cấp {n}', holiday: 'Nghỉ phép', sick: 'Nghỉ ốm', other: 'Nghỉ', gone: 'Vắng', more: 'Thêm', people: 'người', all: 'Tất cả', all15: 'Tất cả {n}', thank: 'Nói cảm ơn', offices: 'Thông tin', answer: 'khách đã trả lời', finish: 'việc đã xong', list: 'danh sách đã xong', cover2: 'ca làm thay', dept: 'Phòng ban' },
)
const HOUR = { hour: '2-digit', minute: '2-digit' } as const
const clockOf = (at: number, zone: string) => dateFormat(intlLocale(getLocale()), { ...HOUR, timeZone: zone }).format(at)
/** "9:00", "17:30", as the house writes the hour, out of 9 and 17.5. */
const hourOf = (hour: number) => dateFormat(intlLocale(getLocale()), { hour: 'numeric', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' }).format(Math.round(hour * 60) * 60_000)
const dayOf = (day: string, how: Intl.DateTimeFormatOptions) => dateFormat(intlLocale(getLocale()), { ...how, timeZone: 'UTC' }).format(Date.parse(`${day}T00:00:00Z`))

/** @param dept The department they belong to, found by whoever opens the page. */
export function PersonOf({ person, dept }: { person: Person; dept?: Department }) {
  const box = useBox(), t = useT(), phone = usePhone(), look = useSeeAs(), { lang } = useHouse(), [checkedIn, setCheckedIn] = useState(0)
  const { now, mine, boss, here, away, over, theirs, zone, ahead, night, stay, docs, holds, staff, above, beside, near, standing, week } = useThisPerson(person), say = called(person)
  const set = (part: Partial<Person>) => box.patch('person', person.id, part)
  const usual = week?.from === 'usual' ? usualOf(week).map((one) => `${one.from === one.until ? dayOf(one.from, { weekday: 'short' }) : `${dayOf(one.from, { weekday: 'short' })} – ${dayOf(one.until, { weekday: 'short' })}`}, ${hourOf(one.start)} – ${hourOf(one.end)}`) : []

  const facts: PersonFact[] = person.left ? [{ id: 'left', label: t.left, value: <>{dayWords(dayKey(person.left), true)}{boss ? <Back person={person} /> : null}</> }] : [
    { id: 'now', label: t.now, value: <RightNow person={person} away={away} checkedIn={checkedIn} onBack={() => setCheckedIn((n) => n + 1)} onRest={() => setCheckedIn(0)} /> },
    ...(stay?.leaves ? [{ id: 'last', label: t.last2, value: <>{dayWords(stay.leaves.on, true)}{over ? <button type="button" className="ws-quiet" onClick={() => callOff(box, person.id)}><Undo2 aria-hidden="true" />{t.off2}</button> : null}</> }] : []),
    ...(dept ? [{ id: 'dept', label: t.dept, value: <a href={to('dept', dept.id)}>{dept.name}</a> }] : person.team ? [{ id: 'dept', label: t.dept, value: <span>{person.team}</span> }] : []),
    ...(person.agent || (!above && isOwner(person)) ? [] : [{ id: 'boss', label: t.to, value: <BossFace person={person} /> }]),
    ...(person.since ? [{ id: 'since', label: t.since, value: <span>{dateFormat(intlLocale(getLocale()), { month: 'long', year: 'numeric' }).format(dayAt(person.since))}</span> }] : []),
  ]
  const ways = mine || person.left ? null : <>
    <Button onClick={() => go('talk', directRoom(box, person.id).id)}><MessageCircle aria-hidden="true" />{t.write}</Button>
    {person.phone ? <Button variant="outline" nativeButton={false} render={<a href={`tel:${person.phone}`} title={person.phone} />}><Phone aria-hidden="true" />{t.call}</Button> : null}
    {person.email ? <Button variant="outline" nativeButton={false} render={<a href={`mailto:${person.email}`} title={person.email} />}><Mail aria-hidden="true" />{t.mail}</Button> : null}
  </>
  const more: ReactNode[] = [
    here && !mine ? <button key="talk" type="button" className="ws-quiet" onClick={() => go('docs', openTalk(box, person.id, lang === 'vi' ? 'vi' : 'en').id)}><MessagesSquare aria-hidden="true" />{t.talk} {say}</button> : null,
    here && (stay?.steps.length || (over && person.since && dayKey(now - 45 * 86_400_000) < person.since)) ? <a key="firsts" className="ws-quiet" href={to('people', person.id, 'start')}><ListChecks aria-hidden="true" />{t.firsts}{stay?.steps.length ? ` ${doneIn(stay)}/${stay.steps.length}` : ''}</a> : null,
    here && (mine || boss) ? <a key="may" className="ws-quiet" href={to('people', person.id, 'may')}><KeyRound aria-hidden="true" />{mine ? t.mayMine : t.mayDo}</a> : null,
    here ? <Suspense key="sales" fallback={null}><SalesWay person={person} /></Suspense> : null,
    here && !mine && boss ? <button key="as" type="button" className="ws-quiet" onClick={() => look({ person: person.id })}><Eye aria-hidden="true" />{t.asThem} {say}</button> : null,
    here && may(box, box.me, 'leave', person.id) ? <a key="leaves" className="ws-quiet" href={to('people', person.id, 'leaving')}><LogOut aria-hidden="true" />{say} {t.leaves}</a> : null,
  ].filter(Boolean)
  const side = <>
    {mine && here ? <Suspense fallback={null}><Thanked person={person} /></Suspense> : null}
    {near.length ? <PersonPart title={mine ? t.withMine : t.with} id="with" end={staff.length + beside.length > 9 ? <a href={to('people', 'chart', person.id)}>{t.all}</a> : null}>
      <Few many={near.length} first={phone ? 3 : 9} all={t.all15}>{(all) => <ul className="ws-with-list">{near.slice(0, all ? undefined : phone ? 3 : 9).map((one) => <li key={one.id}><a href={to(one.agent ? 'agents' : 'people', one.id)}><span>{one.agent ? <AgentFace person={one} size={42} /> : <Face name={one.name} src={one.photo} size={42} />}{one.agent ? null : <i className="ws-now" data-now={awayNow(box, one) ? 'away' : one.presence} />}</span><span><b>{one.name}</b><small>{one.role}</small></span></a></li>)}</ul>}</Few>
    </PersonPart> : null}
    <PersonPart title={t.offices} id="about">
      <div className="ws-about-list">{mine ? <TheirClock person={person} mine now={now} /> : null}{usual.length ? <span className="ws-about-line" title={t.usual}><CalendarClock aria-hidden="true" /><span className="sr-only">{t.usual}: </span>{usual.join('; ')}</span> : null}{person.email ? <a className="ws-quiet" href={`mailto:${person.email}`}><Mail aria-hidden="true" />{person.email}</a> : null}{person.phone ? <a className="ws-quiet" href={`tel:${person.phone}`}><Phone aria-hidden="true" />{person.phone}</a> : null}{more}</div>
      {week?.from === 'plan' ? <><h3 className="ws-week-head">{mine ? t.weekMine : t.week}<small>{fill(t.planned, { h: hm(week.minutes) })}</small></h3><ul className="ws-week-lines">{week.days.map((one) => <li key={one.day} data-today={one.today || undefined}><b>{dayOf(one.day, { weekday: 'short', day: 'numeric' })}</b><span>{one.off ? t[one.off === 'away' ? 'gone' : one.off] : one.stretches.map((it) => `${hourOf(it.from)} – ${hourOf(it.until)}`).join(', ') || '–'}</span></li>)}</ul></> : null}
      {!mine && here && box.source.invite && boss ? <InviteLink key={person.id} person={person} /> : null}
    </PersonPart>
  </>

  return (
    <div className="ws-rise ws-doc-scroll ws-person">
      <PersonShell label={person.name} left={!!person.left}
        place={<PlaceOf cover={person.cover} who={person.id} zone={theirs} now={now} />}
        clock={person.agent || person.left || !ahead ? undefined : { time: clockOf(now, theirs), line: [placeOfZone(theirs), ahead ? fill(ahead > 0 ? t.ahead : t.behind, { n: formatNumber(Math.abs(ahead)) }) : '', ahead && night ? t.night : ''].filter(Boolean).join(', ') }}
        tools={mine ? <Pop label={t.cover} align="end" className="ws-pop-grounds" trigger={<button type="button" className="ws-place-do" aria-label={t.cover} title={t.cover}><Image aria-hidden="true" /></button>}><PickGround business value={person.cover} onPick={(cover) => set({ cover })} /></Pop> : null}
        face={<><Face name={person.name} src={person.photo} size={152} />{person.agent || person.left ? null : <i className="ws-face-now" data-now={away ? 'away' : person.presence} />}{mine ? <label className="ws-face-do" title={t.photo}><Camera aria-hidden="true" /><span className="sr-only">{t.photo}</span><input type="file" accept="image/*" className="sr-only" onChange={(event) => { const file = event.target.files?.[0]; if (file) void readPicture(file, 480).then((photo) => set({ photo })) }} /></label> : null}</>}
        name={mine ? <EditName value={person.name} label={t.name} placeholder={t.name} onChange={(name) => set({ name })} /> : person.name}
        mark={standing ? <a className="ws-person-lvl" href={to('wins')} aria-label={fill(t.level, { n: String(standing.level.level) })} title={fill(t.level, { n: String(standing.level.level) })}><Level n={standing.level.level} size={34} /></a> : null}
        role={mine ? <EditName value={person.role} label={t.role} placeholder={t.role} onChange={(role) => set({ role })} /> : person.role}
        about={mine ? <EditName value={person.about ?? ''} label={t.aboutMe} placeholder={t.aboutMe} onChange={(about) => set({ about })} /> : person.about}
        ways={here && person.access !== 'guest' ? <>{ways}<Desk person={person} /></> : ways} facts={facts} side={person.left ? undefined : side} below={<Suspense fallback={null}>
          {mine && !holds.length ? null : <PersonPart id="holds" title={mine ? t.holdsMine : t.holds}>{holds.length ? <div className="ws-holds">{holds.map(({ table, rows: some }) => <Few key={table.id} many={some.length} all={t.all15}>{(all) => <><h3><Glyph icon={table.icon} size={16} />{table.name}<small>{some.length}</small></h3><ul>{some.slice(0, all ? undefined : 3).map((row) => { const state = table.fields.find((one) => one.type === 'choice'); return <li key={row.id}><a href={hrefOf(box, { of: 'row', id: row.id })}>{rowName(box, row.id)}{state && !empty(row.values[state.id]) ? <Value table={table} row={row} field={state} plain /> : null}</a></li> })}</ul></>}</Few>)}</div> : <p className="ws-none">{t.none}</p>}</PersonPart>}
          {docs.length ? <PersonPart id="wrote" title={t.wrote}><Few many={docs.length} first={phone ? 2 : 3} all={t.all15}>{(all) => <div className="ws-cards">{docs.slice(0, all ? undefined : phone ? 2 : 3).map((one) => <DocCard key={one.id} doc={one} />)}</div>}</Few></PersonPart> : null}
          {person.agent ? null : <AtWork person={person} />}
          {over && staff.some((one) => !one.agent) ? <div className="ws-block ws-mine-in"><YourPeople of={person} /></div> : null}
        </Suspense>}>
        {over ? <HowIsIt person={person} /> : null}
        <Suspense fallback={<div className="ws-block"><SkeletonText lines={5} /></div>}>
          {standing ? <Shelf person={person} /> : null}
          {here && !person.agent && person.access !== 'guest' ? <Days person={person} /> : null}
          {here && !mine ? <Thanked person={person} /> : null}
        </Suspense>
      </PersonShell>
    </div>
  )
}
/** The first few of many, and one press for the rest. */
function Few({ many, first = 3, all, children }: { many: number; first?: number; all: string; children: (all: boolean) => ReactNode }) {
  const [open, setOpen] = useState(false)
  return <div>{children(open)}{!open && many > first ? <button type="button" className="ws-quiet ws-few" onClick={() => setOpen(true)}>{fill(all, { n: formatNumber(many) })}</button> : null}</div>
}
/** Where they are in here this minute and the way along with them, else here, busy, or away until a day with somebody who covers. */
function RightNow({ person, away, checkedIn, onBack, onRest }: { person: Person; away?: { until: string; cover?: string }; checkedIn: number; onBack: () => void; onRest: () => void }) {
  const box = useBox(), t = useT(), cover = usePeople().get(away?.cover ?? ''), can = !person.agent && may(box, box.me, 'away', person.id), inside = away ? <span>{t.until} {dayWords(away.until)}{cover ? <><Face name={cover.name} src={cover.photo} size={22} />{called(cover)} {t.covers}</> : null}</span> : <span>{checkedIn ? <Moment name="checked-in" size={28} playKey={checkedIn} onRest={onRest} /> : null}{t[person.presence ?? 'away']}</span>
  return <span className="ws-right-now">{away ? null : <NowAt who={person.id} go />}{can ? <Pop label={t.until} trigger={<button type="button" className="ws-boss-line">{inside}<ChevronDown aria-hidden="true" /></button>}>{(close) => <AwayForm person={person} away={away} onBack={onBack} onDone={close} />}</Pop> : inside}</span>
}
function AwayForm({ person, away, onBack, onDone }: { person: Person; away?: { until: string; cover?: string }; onBack: () => void; onDone: () => void }) {
  const box = useBox(), t = useT(), today = dayKey(Date.now()), [until, setUntil] = useState(away?.until ?? today), [cover, setCover] = useState(away?.cover), set = (part: Partial<Person>) => { box.patch('person', person.id, part); if (!part.away) onBack(); onDone() }
  return <form className="ws-field-form ws-away-form" onSubmit={(event) => { event.preventDefault(); if (until >= today) set({ away: { until, cover } }) }}><label>{t.last}<DateBox required clear={false} className="ws-box" min={today} value={until} onChange={(event) => setUntil(event.target.value)} /></label><CoverPick who={person.id} value={cover} onPick={setCover} /><footer>{person.away ? <button type="button" className="ws-quiet" onClick={() => set({ away: undefined })}>{t.again}</button> : null}<Button size="sm" type="submit">{t.save}</Button></footer></form>
}
