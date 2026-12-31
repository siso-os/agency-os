// origin: siso build. Who can be booked, and when: days the house is different, each person's own hours and own link, and one's own calendar elsewhere.
import { useState } from 'react'
import { CalendarCheck, CircleAlert, ChevronLeft, Plus, X } from 'lucide-react'
import { useAll, useBox, useHouse, useMe, usePeople } from '../base/box.ts'
import type { Person } from '../base/model.ts'
import { to, when, words } from '../base/words.ts'
import { Who } from '../agents/face.tsx'
import { hoursOf } from '../inbox/threads.ts'
import { isOwner } from '../base/line.ts'
import { addFrom, dropFrom, feedOf, isCalendar, openOurs } from '../booking/feeds.ts'
import { offered } from '../booking/free.ts'
import { siteOf } from '../doors/keys.ts'
import { addressFor, useCopied } from '../doors/use-window.ts'
import { useGCal } from './use-gcal.ts'
import { Line, OnOff, Ways } from './ways.tsx'
import { OtherDays, usual } from './wants.tsx'
import { TimeBox } from '@siso-blocks/bos/ui'

const useT = words(
  { back: 'Booking', title: 'Who and when', house: 'The house', days: 'Days that are different', who: 'Who can be booked', theirs: 'Own hours', as: 'While we are open', own: 'Own hours', at: 'At the same address', none: 'Nobody does anything that can be booked yet.', mine: 'Your calendar elsewhere', busy: 'When you are busy there, nobody books you here', paste: 'Paste its address', wrong: 'That is not the address of a calendar.', add: 'Read it', drop: 'Stop reading', looks: 'Looked at', soon: 'Read within a quarter of an hour', bad: 'Could not be read', alone: 'Only a server can read it. Here it waits.', ours: 'See ours in your phone’s calendar', copy: 'Copy the address', copied: 'Copied', secret: 'Whoever has this address reads your days. Turn it off and it finds nothing.', gcal: 'Google Calendar (two-way)', gcalOn: 'Connected', gcalOff: 'Connect Google Calendar', gcalSync: 'Sync now', gcalEnd: 'Disconnect', gcalCal: 'Writing our dates to' },
  { back: 'Đặt lịch', title: 'Ai và khi nào', house: 'Nhà mình', days: 'Ngày khác thường', who: 'Ai nhận khách', theirs: 'Giờ riêng', as: 'Theo giờ mở cửa', own: 'Giờ riêng', at: 'Cùng địa chỉ', none: 'Chưa có ai làm dịch vụ nào đặt được.', mine: 'Lịch của bạn ở nơi khác', busy: 'Khi bạn bận ở đó thì không ai đặt bạn ở đây', paste: 'Dán địa chỉ lịch', wrong: 'Đây không phải địa chỉ của một lịch.', add: 'Đọc lịch này', drop: 'Thôi đọc', looks: 'Đã xem', soon: 'Sẽ đọc trong vòng 15 phút', bad: 'Chưa đọc được', alone: 'Chỉ máy chủ mới đọc được. Ở đây thì lịch này chờ.', ours: 'Xem lịch ở đây trên điện thoại', copy: 'Chép địa chỉ', copied: 'Đã chép', secret: 'Ai có địa chỉ này đều đọc được lịch của bạn. Tắt đi là địa chỉ hết dùng được.', gcal: 'Lịch Google (hai chiều)', gcalOn: 'Đã kết nối', gcalOff: 'Kết nối Lịch Google', gcalSync: 'Đồng bộ ngay', gcalEnd: 'Ngắt kết nối', gcalCal: 'Đang ghi lịch ở đây vào' },
)
export function When() {
  const t = useT(), box = useBox(), house = useHouse(), me = useMe(), people = usePeople(), owner = isOwner(me); useAll('offer'); useAll('site')
  const site = siteOf(box, 'book'), staff = [...people.values()].filter((one) => !one.agent && !one.left && offered(box).some((offer) => offer.who.includes(one.id)))
  return (
    <div className="ws-sheet ws-out ws-out-when">
      <header className="ws-out-name"><a data-up="" className="ws-quiet" href={to('outside', 'book')} aria-label={t.back}><ChevronLeft aria-hidden="true" /></a><h1>{t.title}</h1></header>
      <section><h2>{t.days}</h2><fieldset disabled={!owner}><OtherDays value={house.hours?.other} or={usual(house)} onKeep={(other) => { const { other: _was, ...hours } = { ...hoursOf(house), ...house.hours }; box.patch('house', 'house', { hours: { ...hours, ...(other ? { other } : {}) } }) }} /></fieldset></section>
      <section><h2>{t.who}</h2>{staff.length ? <ul className="ws-out-staff">{staff.map((one) => <li key={one.id}><Who person={one} size={52} /><b>{one.name}</b><Hours one={one} may={owner || one.id === me.id} />{site?.on ? <Ways to={`${site.key}?who=${one.id}`} name={one.name} say={one.name} /> : null}</li>)}</ul> : <p className="ws-out-hush">{t.none}</p>}</section>
      <Elsewhere />
    </div>
  )
}
function Hours({ one, may }: { one: Person; may: boolean }) {
  const t = useT(), box = useBox(), house = useHouse(), work = one.work, set = (next: Person['work']) => box.patch('person', one.id, { work: next })
  return <fieldset disabled={!may} className="ws-out-work"><div className="ws-out-chips" data-small=""><button type="button" aria-pressed={!work} onClick={() => set(undefined)}>{t.as}</button><button type="button" aria-pressed={!!work} onClick={() => { const { days, from, until } = hoursOf(house); set(work ?? { days, from, until }) }}>{t.own}</button></div>
    {work ? <div className="ws-out-hours"><div className="ws-out-chips" data-small="">{[1, 2, 3, 4, 5, 6, 7].map((day) => <button key={day} type="button" aria-pressed={work.days.includes(day)} onClick={() => set({ ...work, days: work.days.includes(day) ? work.days.filter((each) => each !== day) : [...work.days, day].sort() })}>{new Intl.DateTimeFormat(house.lang === 'vi' ? 'vi-VN' : 'en-GB', { weekday: 'short', timeZone: 'UTC' }).format(Date.UTC(2024, 0, day))}</button>)}</div>{(['from', 'until'] as const).map((end) => <TimeBox key={end} className="ws-out-typed" value={work[end]} aria-label={`${one.name}: ${t.theirs}`} onChange={(event) => { if (event.target.value) set({ ...work, [end]: event.target.value }) }} />)}</div> : null}</fieldset>
}
function Elsewhere() {
  const t = useT(), box = useBox(), house = useHouse(), me = useMe(); useAll('feed')
  const feed = feedOf(box, me.id), [said, setSaid] = useState(''), [wrong, setWrong] = useState(false), at = feed.key ? addressFor(box, feed.key) : '', [did, copy] = useCopied(at), gcal = useGCal(box)
  const add = () => { if (!said.trim()) return; if (!isCalendar(said)) return setWrong(true); addFrom(box, me.id, said); setSaid(''); setWrong(false) }
  return (
    <section><h2>{t.mine}</h2>
      <p className="ws-out-hush">{t.busy}</p>
      {gcal.info?.available ? (
        <Line label={t.gcal}>
          {gcal.info.connected ? (
            <>
              <button type="button" className="ws-out-way" disabled={gcal.busy} onClick={() => void gcal.syncNow()}>{t.gcalSync}</button>
              <button type="button" className="ws-quiet" disabled={gcal.busy} onClick={() => void gcal.end()}>{t.gcalEnd}</button>
            </>
          ) : (
            <button type="button" className="ws-out-way" disabled={gcal.busy} onClick={() => void gcal.begin()}>{t.gcalOff}</button>
          )}
        </Line>
      ) : null}
      {gcal.info?.connected && gcal.info.calendar ? <p className="ws-out-hush">{t.gcalCal}: {gcal.info.calendar}{gcal.info.lastSyncAt ? ` · ${t.looks} ${when(gcal.info.lastSyncAt)}` : ''}</p> : null}
      {gcal.info?.error ? <p className="ws-out-hush" role="alert">{gcal.info.error[house.lang === 'vi' ? 1 : 0]}</p> : null}
      <ul className="ws-out-feeds">{feed.from.map((one) => { const went = feed.went?.[one.id], host = URL.canParse(one.url) ? new URL(one.url).host : one.url; return <li key={one.id} data-new={!went || undefined} data-bad={!!went?.wrong || undefined}>{went?.wrong ? <CircleAlert aria-hidden="true" /> : <CalendarCheck aria-hidden="true" />}<b>{one.name || host}</b><small>{went ? (went.wrong ? t.bad : `${t.looks} ${when(went.at)}`) : box.source.rules ? t.soon : t.alone}</small><button type="button" className="ws-out-x" aria-label={`${t.drop}: ${host}`} title={t.drop} onClick={() => dropFrom(box, me.id, one.id)}><X aria-hidden="true" /></button></li> })}</ul>
      {feed.from.length < 5 ? <form className="ws-out-paste" onSubmit={(event) => { event.preventDefault(); add() }}><input type="url" inputMode="url" autoComplete="off" value={said} placeholder={t.paste} aria-label={t.paste} aria-invalid={wrong || undefined} onChange={(event) => { setSaid(event.target.value); setWrong(false) }} /><button type="submit" className="ws-quiet"><Plus aria-hidden="true" />{t.add}</button>{wrong ? <p role="alert">{t.wrong}</p> : null}</form> : null}
      <Line label={t.ours}><OnOff name={t.ours} on={!!feed.key} onChange={(on) => openOurs(box, me.id, on)} />{feed.key ? <button type="button" className="ws-out-way" data-did={did || undefined} onClick={copy}>{did ? t.copied : t.copy}</button> : null}</Line>
      {feed.key ? <p className="ws-out-hush">{t.secret}</p> : null}
    </section>
  )
}
