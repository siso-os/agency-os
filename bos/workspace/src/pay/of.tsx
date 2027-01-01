// origin: siso build. On somebody's page, for whoever may see it: the week they are in, how they are paid, their team and their days off.
import { ChevronRight } from 'lucide-react'
import { useAll, useBox, useHouse, useOne } from '../base/box.ts'
import type { Person } from '../base/model.ts'
import { to, words } from '../base/words.ts'
import { useHas } from '../modules.tsx'
import { dayIn, zoneOf } from '../calendar/times.ts'
import { LeftOut } from '../logins/sure.tsx'
import { useSure } from '../logins/use-sure.ts'
import { works } from '../base/line.ts'
import { teamNamed } from '../base/teams.ts'
import { mondayOn } from '../rota/plan.ts'
import { standing as offOf } from '../time/allow.ts'
import { hm, running } from '../time/hours.ts'
import { standing, termsOn } from './run.ts'
import { daySays, exactly, fill, shareWhole, termsWhole, useMoney, useT } from './say.ts'
import { useMoves, usePays, useScopes } from './use.ts'
import { countWeek, hasShiftInWeek, idOfWeek, seesWorth } from './week.ts'
import { weekSpan } from './week-say.ts'
import './pay.css'

const useW = words(
  { title: 'At work', week: 'This week', lastWeek: 'Their last week', paid: 'Paid', wasPaid: 'Was paid', none: 'Nothing written down yet', left: 'How they are paid', team: 'Team', lead: 'leads it', off: 'Days off', offLeft: '{n} of {all} left this year', offNext: 'away {d}', sent: 'handed in', yes: 'agreed', back: 'sent back', open: 'not handed in yet', shift: 'the shift now is not in it' },
  { title: 'Công việc', week: 'Tuần này', lastWeek: 'Tuần làm cuối', paid: 'Lương', wasPaid: 'Lương trước đây', none: 'Chưa ghi', left: 'Cách trả lương', team: 'Nhóm', lead: 'trưởng nhóm', off: 'Ngày nghỉ', offLeft: 'còn {n} trên {all} ngày năm nay', offNext: 'nghỉ {d}', sent: 'đã nộp', yes: 'đã duyệt', back: 'bị trả lại', open: 'chưa nộp', shift: 'chưa tính ca đang làm' },
)
export default function AtWork({ person }: { person: Person }) { const box = useBox(); useAll('person'); useAll('role'); return seesWorth(box, box.one('person', box.me), person.id) ? <Of person={person} /> : null }
function Of({ person }: { person: Person }) {
  const box = useBox(), t = useT(), w = useW(), has = useHas(), money = useMoney(), { lang } = useHouse(), { held } = useSure(), { kind } = useScopes(), pays = usePays(), who = person.id; useMoves(); useAll('leave')
  const house = useOne('house', 'house')
  const zone = zoneOf(box), today = dayIn(Date.now(), zone), day = person.left && dayIn(person.left, zone) < today ? dayIn(person.left, zone) : today, monday = mondayOn(day), week = useOne('week', idOfWeek(who, monday)), stands = week && week.state !== 'back' ? week : undefined, now = countWeek(box, who, monday), pay = stands ? stands.pay : now.pay
  // A shift that still runs has no end, so its hours are in no sum yet.
  const allShifts = useAll('shift'), shift = running(allShifts, who), apart = !!shift && !stands && dayIn(shift.start, zone) >= monday
  const hasShift = hasShiftInWeek(allShifts, who, monday, zone)
  const terms = termsOn(box, who, day), shares = standing(box.all('share'), day).filter((one) => one.who === who || (!one.who && terms?.is === 'sales')), team = teamNamed(box, person.team), hasLeaveRule = house?.off !== undefined || person.daysOff !== undefined, off = works(person) && hasLeaveRule ? offOf(box, who, today) : undefined, next = hasLeaveRule ? box.all('leave').filter((one) => one.who === who && one.state === 'yes' && one.until >= today).sort((a, z) => (a.from < z.from ? -1 : 1))[0] : undefined
  const how = [...(terms ? termsWhole(money, terms, lang) : []), ...shares.map((one) => shareWhole(t, one, kind, lang, false))], payAt = has('pay') ? (pays ? to('pay', 'people', who) : who === box.me ? to('pay') : undefined) : undefined
  const hasWeek = !!(stands || week || now.minutes > 0 || apart || hasShift || (pay && !pay.wants && !held && pay.sum > 0))
  const rows: { id: string; name: string; says: string; end?: string; href?: string }[] = [
    ...(hasWeek ? [{ id: 'week', name: person.left ? w.lastWeek : w.week, says: `${weekSpan(monday)} · ${w[week?.state ?? 'open']}${apart ? ` · ${w.shift}` : ''}`, end: `${hm(stands ? stands.minutes : now.minutes)}${pay && !pay.wants && !held ? ` · ${money(pay.sum)}` : ''}`, ...(has('time') ? { href: to('time', 'week', who, monday) } : {}) }] : []),
    ...(!held && how.length ? [{ id: 'paid', name: person.left ? w.wasPaid : w.paid, says: how.join(' · '), ...(payAt ? { href: payAt } : {}) }] : []),
    ...(person.team ? [{ id: 'team', name: w.team, says: `${person.team}${team?.lead === who ? `, ${w.lead}` : ''}`, ...(has('people') ? { href: to('people', 'teams') } : {}) }] : []),
    ...(off ? [{ id: 'off', name: w.off, says: [fill(w.offLeft, { n: exactly(off.left), all: exactly(off.days) }), next ? fill(w.offNext, { d: next.from === next.until ? daySays(next.from) : `${daySays(next.from)} – ${daySays(next.until)}` }) : ''].filter(Boolean).join(' · '), ...(has('time') ? { href: to('time', 'off') } : {}) }] : []),
  ]
  return rows.length ? <section className="ws-block py-of"><h2>{w.title}</h2><LeftOut says={w.left} /><ul className="py-rows">{rows.map((one) => { const inside = <><span><b>{one.name}</b><small>{one.says}</small></span>{one.end ? <strong>{one.end}</strong> : null}</>; return <li key={one.id}>{one.href ? <a href={one.href}>{inside}<ChevronRight aria-hidden="true" /></a> : inside}</li> })}</ul></section> : null
}
