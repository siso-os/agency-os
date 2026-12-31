// origin: siso build. The morning paper of the house: what the last working day came to, on one page. The biggest thing is the biggest;
// then the figures, today, and the one customer to ring first. It reads itself out, prints on one sheet, and turns back to older days.
import type { CSSProperties } from 'react'
import { ArrowRight, ArrowUpRight, ChevronLeft, Phone, Printer, Square, Volume2 } from 'lucide-react'
import { getLocale, intlLocale, TimeBox } from '@siso-blocks/bos/ui'
import { Emblem } from '@siso-blocks/bos'
import { Who } from '../agents/face.tsx'
import { useBox, useHouse, useMe, usePeople } from '../base/box.ts'
import { Faces } from '../base/parts.tsx'
import { useKept } from '../files/use-kept.ts'
import { Bar } from '../base/page-bar.tsx'
import { clock, to, today, words } from '../base/words.ts'
import { weighed } from '../calls/weighed.tsx'
import { reason } from '../calls/say.ts'
import { minor } from '../money/sums.ts'
import { dayKey } from '../fields/values.ts'
import { daysOn } from '../time/hours.ts'
import { canGoBack, comeBack, goBack, useThen } from '../then/now.ts'
import { useHas } from '../modules.tsx'
import { aloud, editionOf, type Edition, type Story } from './edition.ts'
import { useAloud } from './aloud.ts'
import { Story as Outside } from '../briefingnews/story.tsx'
import './paper.css'

const useT = words(
  { paper: 'Morning paper', others: 'More', listen: 'Read it to me', stop: 'Stop reading', print: 'Print', before: 'The day before', now: 'Today’s paper', number: 'No.', for: 'For', money: 'Money', customers: 'Customers', work: 'Work', today: 'Today', in: 'came in', owed: 'open with customers', late: 'late', pay: 'to pay this week', wrote: 'wrote', answered: 'got an answer', waiting: 'still wait', min: 'min until the first answer', done: 'finished', past: 'past their day', best: 'Most of it', free: 'Nothing in the calendar.', away: 'Away', agents: 'done by agents', call: 'Ring first', all: 'All calls', by: 'from', weeks: 'What came in, week by week', more: 'more', every: 'Bring it to me every working day at', set: 'Set up the phone', allDay: 'all day', hours: 'h until the first answer', outside: 'Outside' },
  { paper: 'Báo sáng', others: 'Thêm', listen: 'Đọc cho tôi nghe', stop: 'Dừng đọc', print: 'In', before: 'Ngày trước', now: 'Báo hôm nay', number: 'Số', for: 'Gửi', money: 'Tiền', customers: 'Khách hàng', work: 'Công việc', today: 'Hôm nay', in: 'đã về', owed: 'khách chưa trả', late: 'quá hạn', pay: 'phải trả tuần này', wrote: 'đã nhắn', answered: 'được trả lời', waiting: 'còn chờ', min: 'phút đến câu trả lời đầu', done: 'đã xong', past: 'quá hạn', best: 'Nhiều nhất', free: 'Lịch hôm nay trống.', away: 'Vắng', agents: 'trợ lý đã làm', call: 'Gọi trước', all: 'Mọi cuộc gọi', by: 'từ', weeks: 'Tiền về theo tuần', more: 'nữa', every: 'Gửi cho tôi mỗi ngày làm việc lúc', set: 'Cài điện thoại', allDay: 'cả ngày', hours: 'giờ đến câu trả lời đầu', outside: 'Bên ngoài' },
)

export default function Paper() {
  const t = useT(), has = useHas(), box = useBox(), house = useHouse(), me = useMe(), then = useThen(), now = then ? then.then.now() : today.now(), one = editionOf(box, now), lines = aloud(box, one).split('\n'), voice = useAloud(lines, house.lang)
  const date = new Intl.DateTimeFormat(intlLocale(getLocale()), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(one.until), blank = one.lead.id === 'quiet' && !one.more.length
  return (
    <div className="ws-press">
      <Bar title={t.paper} say={t.others} act={voice.can ? { icon: voice.at === undefined ? <Volume2 aria-hidden="true" /> : <Square aria-hidden="true" />, label: voice.at === undefined ? t.listen : t.stop, run: voice.at === undefined ? voice.start : voice.stop } : undefined}
        more={[(canGoBack(box) || !!then) && { id: 'before', label: t.before, icon: <ChevronLeft aria-hidden="true" />, onSelect: () => { void goBack(box, daysOn(one.until, -1) + 9 * 3_600_000) } }, { id: 'print', label: t.print, icon: <Printer aria-hidden="true" />, onSelect: () => print() }]} />
      <article key={dayKey(one.until)}>
        <header style={{ '--long': Math.max(8, house.name.length) } as CSSProperties}><h1>{house.name}</h1><p><span>{t.number} {one.number}</span><time dateTime={dayKey(one.until)}>{date}</time><span>{then ? <button type="button" onClick={comeBack}>{t.now}</button> : `${t.for} ${me.name.split(' ')[0]}`}</span></p></header>
        <div className="ws-press-news" data-alone={!one.more.length || undefined}>
          <Lead one={one} said={voice.at === 0} weeks={t.weeks} />
          {one.more.length ? <div className="ws-press-side"><ul>{one.more.map((each, n) => <li key={each.id} data-said={voice.at === n + 1 || undefined} style={{ '--n': n } as CSSProperties}><Brief one={each} /></li>)}</ul>{one.more.length < 5 && (one.lead.picture || one.lead.face || one.lead.sort === 'money' || one.lead.sort === 'goal') ? <Shot one={one} by={t.by} /> : null}</div> : null}
        </div>
        {blank ? null : <Figures one={one} t={t} />}
        <Rest one={one} t={t} />
        {one.outside.length ? <section className="ws-press-outside"><h3>{has('briefingnews') ? <a href={to('briefingnews')}>{t.outside}</a> : t.outside}</h3><ul>{one.outside.map((each) => <Outside key={each.id} one={each} now={now} read={false} small />)}</ul></section> : null}
        {me.access === 'guest' || then ? null : <Bring t={t} />}
      </article>
    </div>
  )
}

function Lead({ one, said, weeks }: { one: Edition; said: boolean; weeks: string }) {
  const { lead, money } = one, photo = useKept(one.photo), picture = lead.picture ?? photo ?? undefined, chart = lead.sort === 'money' && money && money.weeks.some((each) => each.sum) ? money : undefined
  return (
    <section className="ws-press-lead" data-said={said || undefined} data-shown={lead.face ? 'face' : chart || picture || lead.sort === 'goal' ? 'wide' : undefined}>
      <h2>{lead.href ? <a href={lead.href}>{lead.head}</a> : lead.head}</h2>
      <div><p>{lead.body}</p>{lead.who.length && !lead.face ? <Faces ids={lead.who} size={36} most={6} /> : null}</div>
      {lead.sort === 'goal' ? <span className="ws-press-won"><Emblem shape="star" tone="gold" tier={3} size={220} /></span> : chart ? <Weeks money={chart} label={weeks} /> : lead.face ? <Portrait id={lead.face} /> : picture ? <img src={picture} alt="" /> : null}
    </section>
  )
}
/** A picture of the day, where the column has room for it. */
function Shot({ one, by }: { one: Edition; by: string }) {
  const url = useKept(one.photo), who = usePeople().get(one.photo?.by ?? '')
  return url && one.photo ? <figure className="ws-press-shot"><img src={url} alt={one.photo.name} /><figcaption>{one.photo.name.replace(/\.\w+$/, '')}{who ? `, ${by} ${who.name.split(' ')[0]}` : ''}</figcaption></figure> : null
}
function Portrait({ id }: { id: string }) { const person = usePeople().get(id); return person?.photo ? <img data-face="" src={person.photo} alt={person.name} /> : <Who person={person} size={160} /> }
function Brief({ one }: { one: Story }) {
  const who = usePeople().get(one.face ?? ''), body = <>{who ? <Who person={who} size={56} /> : null}<h3>{one.head}</h3>{one.body ? <p>{one.body}</p> : null}</>
  return one.href ? <a href={one.href} data-face={who ? '' : undefined}>{body}</a> : <div data-face={who ? '' : undefined}>{body}</div>
}
/** Eight weeks as blocks. The week that is running stands in full colour. */
function Weeks({ money, label }: { money: NonNullable<Edition['money']>; label: string }) {
  const house = useHouse(), most = Math.max(1, ...money.weeks.map((one) => one.sum)), day = new Intl.DateTimeFormat(intlLocale(getLocale()), { day: 'numeric', month: 'short' }), best = money.weeks.findIndex((one) => one.sum === most), last = money.weeks.length - 1
  return <figure className="ws-press-weeks"><figcaption>{label}</figcaption><ol>{money.weeks.map((one, n) => <li key={one.from} data-now={n === last || undefined} style={{ '--part': one.sum / most, '--n': n } as CSSProperties}><b>{n === last || n === best ? minor(one.sum, house.currency, true).replace(/[.,]\d\d(?=\D*$)/, '') : ''}</b><i /><small>{day.format(one.from)}</small></li>)}</ol></figure>
}

type T = ReturnType<typeof useT>
function Figures({ one, t }: { one: Edition; t: T }) {
  const house = useHouse(), has = useHas(), people = usePeople(), cash = (sum: number) => minor(sum, house.currency, true).replace(/[.,]\d\d(?=\D*$)/, ''), { money, customers, work } = one, best = people.get(work.best?.who ?? ''), wait = customers?.wait
  return (
    <div className="ws-press-figures">
      {money ? <section><h3>{has('money') ? <a href={to('money')}>{t.money}</a> : t.money}</h3><strong>{cash(money.in)}<small>{t.in}</small></strong><dl><div><dd>{cash(money.owed)}</dd><dt>{t.owed}</dt></div>{money.late ? <div data-bad=""><dd>{cash(money.late)}</dd><dt>{t.late}</dt></div> : null}{money.toPay ? <div><dd>{cash(money.toPay)}</dd><dt>{t.pay}</dt></div> : null}</dl></section> : null}
      {customers ? <section><h3>{has('inbox') ? <a href={to('inbox')}>{t.customers}</a> : t.customers}</h3><strong>{customers.wrote}<small>{t.wrote}</small></strong><dl><div><dd>{customers.answered}</dd><dt>{t.answered}</dt></div>{customers.waiting ? <div data-bad=""><dd>{customers.waiting}</dd><dt>{t.waiting}</dt></div> : null}{wait !== undefined ? <div><dd>{wait < 90 ? wait : Math.round(wait / 60)}</dd><dt>{wait < 90 ? t.min : t.hours}</dt></div> : null}</dl></section> : null}
      <section><h3>{has('tables') ? <a href={to('tables')}>{t.work}</a> : t.work}</h3><strong>{work.done}<small>{t.done}</small></strong><dl>{work.late ? <div data-bad=""><dd>{work.late}</dd><dt>{t.past}</dt></div> : null}{best ? <div><dd>{best.name.split(' ')[0]}</dd><dt>{t.best}</dt></div> : null}{one.agents.did ? <div><dd>{one.agents.did}</dd><dt>{t.agents}</dt></div> : null}</dl></section>
    </div>
  )
}
function Rest({ one, t }: { one: Edition; t: T }) {
  const house = useHouse(), has = useHas(), people = usePeople(), until = (day: string) => new Intl.DateTimeFormat(intlLocale(getLocale()), { weekday: 'short', day: 'numeric' }).format(new Date(`${day}T12:00`))
  const cal = has('calendar')
  return (
    <div className="ws-press-rest">
      <section><h3>{cal ? <a href={to('calendar')}>{t.today}</a> : t.today}</h3>
        {one.today.length ? <ol>{one.today.slice(0, 5).map((each) => { const body = <><time>{each.all ? t.allDay : clock(each.at)}</time><b>{each.title}</b></>; return <li key={each.id}>{each.href && cal ? <a href={each.href}>{body}</a> : <div>{body}</div>}<Faces ids={each.who} size={26} most={4} /></li> })}{one.today.length > 5 ? <li>{cal ? <a href={to('calendar')}><time /><b>{one.today.length - 5} {t.more}</b></a> : <div><time /><b>{one.today.length - 5} {t.more}</b></div>}</li> : null}</ol> : <p>{t.free}</p>}
        {one.away.length ? <p className="ws-press-who"><b>{t.away}</b>{one.away.map((each) => <span key={each.who}><Who person={people.get(each.who)} size={26} />{people.get(each.who)?.name.split(' ')[0]} <small>{until(each.until)}</small></span>)}</p> : null}
      </section>
      {one.call && has('calls') ? <a className="ws-press-call" href={to('calls')}><span><Phone aria-hidden="true" />{t.call}</span><strong>{one.call.name}</strong><p>{weighed(reason(one.call, house.lang, today.now()))}</p><em>{one.calls > 1 ? `${one.calls - 1} ${t.more}` : t.all}<ArrowRight aria-hidden="true" /></em></a> : null}
    </div>
  )
}
/** Asked for once, it comes by itself. */
function Bring({ t }: { t: T }) {
  const box = useBox(), me = useMe()
  return <footer><label><input type="checkbox" role="switch" checked={!!me.paper} onChange={(event) => box.patch('person', me.id, { paper: event.target.checked ? '07:30' : undefined })} /><i aria-hidden="true" /><span>{t.every}</span></label><TimeBox aria-label={t.every} value={me.paper ?? '07:30'} disabled={!me.paper} onChange={(event) => { if (event.target.value) box.patch('person', me.id, { paper: event.target.value }) }} />{me.paper ? <a href={to('settings', 'phone')}>{t.set}<ArrowUpRight aria-hidden="true" /></a> : null}</footer>
}
