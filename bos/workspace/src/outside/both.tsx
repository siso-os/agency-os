// origin: siso build. Both sides: a customer's phone on the left, to press on; our days on the right, where it arrives.
import { useMemo, useState } from 'react'
import { ChevronLeft, Inbox, RefreshCw } from 'lucide-react'
import { useMedia } from '@siso-blocks/bos'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { dayStart, to, words } from '../base/words.ts'
import { useHas } from '../modules.tsx'
import { itemOf, useBusy } from '../calendar/parts.tsx'
import { Hours, type Column } from '../calendar/hours.tsx'
import { say } from '../calendar/say.ts'
import { HOUR, timesOf, zoneOf } from '../calendar/times.ts'
import { isOff } from '../booking/offdays.ts'
import { turnsOf } from '../inbox/threads.ts'
import { workOf } from '../calendar/free.ts'
import { daysOn } from '../time/hours.ts'
import { siteOf } from '../doors/keys.ts'
import { Window } from './window.tsx'
import '../calendar/calendar.css'

const useT = words({ back: 'Outside', again: 'Start again', inbox: 'Inbox', phone: 'A customer', shut: 'Open the front page or the booking page first.', open: 'Go there' }, { back: 'Trang khách', again: 'Bắt đầu lại', inbox: 'Hộp thư', phone: 'Khách hàng', shut: 'Hãy mở trang chính hoặc trang đặt lịch trước.', open: 'Đến đó' })
export function Both() {
  const t = useT(), has = useHas(), box = useBox(), house = useHouse(), busy = useBusy(), days = useAll('day'), visits = useAll('visit'), threads = useAll('thread'), turns = useAll('turn'), [round, setRound] = useState(0), [begun] = useState(() => Date.now()), many = useMedia('(min-width: 1100px)') ? 3 : 2
  const front = siteOf(box, 'front'), book = siteOf(box, 'book'), at = front?.on ? front.key : book?.on ? book.key : undefined
  const last = visits.filter((one) => one.at >= begun).sort((a, z) => z.at - a.at)[0], from = dayStart(last ? last.start : Date.now() + 7 * HOUR), fresh = useMemo(() => new Set(visits.filter((one) => one.at >= begun).map((one) => one.day)), [visits, begun])
  const columns = useMemo((): Column[] => { const zone = zoneOf(box), all = timesOf(days, from, daysOn(from, many), zone).map((one) => ({ ...itemOf(box, one, busy, true), fixed: true, ...(fresh.has(one.root) ? { tone: 'ok' as const } : {}) })); return Array.from({ length: many }, (_, n) => { const day = daysOn(from, n); return { key: String(day), day, head: <><b>{say(day, { weekday: 'long' })}</b> {say(day, { day: 'numeric', month: 'short' })}</>, items: all, rest: isOff(house, day) } }) }, [box, busy, days, from, fresh, house, many])
  const words_ = threads.filter((one) => (one.knock ?? one.heard ?? 0) >= begun).sort((a, z) => z.at - a.at)[0], line = words_ && turnsOf(turns, words_.id).findLast((one) => one.way === 'in')
  return (
    <div className="ws-out-both">
      <section><header><a data-up="" className="ws-quiet" href={to('outside')} aria-label={t.back}><ChevronLeft aria-hidden="true" /></a><b>{t.phone}</b><button type="button" className="ws-quiet" aria-label={t.again} title={t.again} onClick={() => setRound(round + 1)}><RefreshCw aria-hidden="true" /></button></header><div className="ws-out-device">{at ? <Window key={`${at} ${round}`} to={at} /> : <p>{t.shut} <a href={to('outside')}>{t.open}</a></p>}</div></section>
      <section className="ws-out-ours" data-fresh={last?.id} key={last ? last.day : 'none'}>
        <header><b>{house.name}</b>{has('inbox') ? <a className="ws-quiet" href={to('inbox')}><Inbox aria-hidden="true" />{t.inbox}</a> : null}</header>
        {words_ && line ? (has('inbox') ? <a className="ws-out-just" href={to('inbox', words_.id)}><i aria-hidden="true">{[...words_.who.name][0]}</i><span><b>{words_.who.name}</b><small>{line.words}</small></span></a> : <div className="ws-out-just"><i aria-hidden="true">{[...words_.who.name][0]}</i><span><b>{words_.who.name}</b><small>{line.words}</small></span></div>) : null}
        <div className="ws-calendar-hours"><Hours columns={columns} work={workOf(house)} days /></div>
      </section>
    </div>
  )
}
