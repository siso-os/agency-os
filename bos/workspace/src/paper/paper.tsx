// origin: siso build. The morning paper of the house: what the last working day came to, on one page. One thing leads, with something to see
// beside it; then the short stories in a row, the figures, today, and the one customer to ring first. It reads itself out, prints on one sheet,
// and turns back to older days.
import type { CSSProperties, ReactNode } from 'react'
import { ArrowRight, ArrowUpRight, ChevronLeft, Phone, Printer, Square, Volume2 } from 'lucide-react'
import { getLocale, intlLocale, TimeBox } from '@siso-blocks/bos/ui'
import { Emblem, LogoMark, isWord } from '@siso-blocks/bos'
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
import { called } from '../base/called.ts'

const useT = words(
  { paper: 'Morning paper', others: 'More', listen: 'Read it to me', stop: 'Stop reading', print: 'Print', before: 'The day before', now: 'Today’s paper', number: 'No.', for: 'For', money: 'Money', customers: 'Customers', work: 'Work', today: 'Today', in: 'came in', owed: 'open with customers', late: 'late', pay: 'to pay this week', wrote: 'wrote', answered: 'got an answer', waiting: 'still wait', min: 'min until the first answer', done: 'finished', past: 'past their day', best: 'Most of it', free: 'Nothing in the calendar.', away: 'Away', agents: 'done by agents', call: 'Ring first', all: 'All calls', by: 'from', weeks: 'What came in, week by week', more: 'more', every: 'Bring it to me every working day at', set: 'Set up the phone', allDay: 'all day', hours: 'h until the first answer', outside: 'Outside', open: 'Take a look', week: 'This week', savedTitle: 'What you saved yesterday', savedAll: 'Open Knowledge' },
  { paper: 'Báo sáng', others: 'Thêm', listen: 'Đọc cho tôi nghe', stop: 'Dừng đọc', print: 'In', before: 'Ngày trước', now: 'Báo hôm nay', number: 'Số', for: 'Gửi', money: 'Tiền', customers: 'Khách hàng', work: 'Công việc', today: 'Hôm nay', in: 'đã về', owed: 'khách chưa trả', late: 'quá hạn', pay: 'phải trả tuần này', wrote: 'đã nhắn', answered: 'được trả lời', waiting: 'còn chờ', min: 'phút đến câu trả lời đầu', done: 'đã xong', past: 'quá hạn', best: 'Nhiều nhất', free: 'Lịch hôm nay trống.', away: 'Vắng', agents: 'trợ lý đã làm', call: 'Gọi trước', all: 'Mọi cuộc gọi', by: 'từ', weeks: 'Tiền về theo tuần', more: 'nữa', every: 'Gửi cho tôi mỗi ngày làm việc lúc', set: 'Cài điện thoại', allDay: 'cả ngày', hours: 'giờ đến câu trả lời đầu', outside: 'Bên ngoài', open: 'Xem ngay', week: 'Tuần này', savedTitle: 'Bạn đã lưu gì hôm qua', savedAll: 'Mở Kiến thức' },
)

export default function Paper() {
  const t = useT(), has = useHas(), box = useBox(), house = useHouse(), me = useMe(), then = useThen(), now = then ? then.then.now() : today.now(), one = editionOf(box, now), lines = aloud(box, one).split('\n'), voice = useAloud(lines, house.lang)
  const date = new Intl.DateTimeFormat(intlLocale(getLocale()), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(one.until), blank = one.lead.id === 'quiet' && !one.more.length, shot = !!one.photo && one.more.length < 4 && seen(one) !== 'photo'
  return (
    <div className="ws-press">
      <Bar title={t.paper} say={t.others} act={voice.can ? { icon: voice.at === undefined ? <Volume2 aria-hidden="true" /> : <Square aria-hidden="true" />, label: voice.at === undefined ? t.listen : t.stop, run: voice.at === undefined ? voice.start : voice.stop } : undefined}
        more={[(canGoBack(box) || !!then) && { id: 'before', label: t.before, icon: <ChevronLeft aria-hidden="true" />, onSelect: () => { void goBack(box, daysOn(one.until, -1) + 9 * 3_600_000) } }, { id: 'print', label: t.print, icon: <Printer aria-hidden="true" />, onSelect: () => print() }]} />
      <article key={dayKey(one.until)}>
        <header>
          <p><time dateTime={dayKey(one.until)}>{date}</time><small>{t.number} {one.number}</small></p>
          <h1>{house.logo && isWord(house.logo) ? <LogoMark of={house.logo} name={house.name} size={40} /> : house.name}</h1>
          <p>{then ? <button type="button" onClick={comeBack}>{t.now}</button> : `${t.for} ${called(me, box.one('house', 'house')?.lang)}`}</p>
        </header>
        <Lead one={one} said={voice.at === 0} t={t} />
        {one.more.length ? <ul className="ws-press-more" data-many={one.more.length + (shot ? 1 : 0)}>{one.more.map((each, n) => <li key={each.id} data-said={voice.at === n + 1 || undefined} style={{ '--n': n } as CSSProperties}><Brief one={each} /></li>)}{shot ? <li style={{ '--n': one.more.length } as CSSProperties}><Shot one={one} by={t.by} /></li> : null}</ul> : null}
        {blank ? null : <Figures one={one} t={t} />}
        <Rest one={one} t={t} />
        {one.savedYesterday.length ? <SavedYesterday one={one} t={t} /> : null}
        {one.outside.length ? <section className="ws-press-outside"><h3>{has('briefingnews') ? <a href={to('briefingnews')}>{t.outside}</a> : t.outside}</h3><ul>{one.outside.map((each) => <Outside key={each.id} one={each} now={now} read={false} small />)}</ul></section> : null}
        {me.access === 'guest' || then ? null : <Bring t={t} />}
      </article>
    </div>
  )
}

/** What stands beside the lead: of the thing itself first, then the picture of the day, then the weeks. A headline alone leaves a hole. */
function seen({ lead, money, photo }: Edition): 'goal' | 'weeks' | 'face' | 'picture' | 'photo' | undefined {
  const weeks = !!money?.weeks.some((each) => each.sum)
  return lead.sort === 'goal' ? 'goal' : lead.sort === 'money' && weeks ? 'weeks' : lead.face ? 'face' : lead.picture ? 'picture' : photo ? 'photo' : weeks ? 'weeks' : undefined
}
function Lead({ one, said, t }: { one: Edition; said: boolean; t: T }) {
  const { lead, money } = one, photo = useKept(one.photo), what = seen(one), picture = what === 'picture' ? lead.picture : what === 'photo' ? photo : undefined, about = { money: t.money, customer: t.customers, work: t.work }[lead.sort as 'money']
  const shows = what === 'goal' ? <span><Emblem shape="star" tone="gold" tier={3} size={200} /></span> : what === 'weeks' && money ? <Weeks money={money} t={t} /> : what === 'face' ? <Portrait id={lead.face!} /> : picture ? <img src={picture} alt="" /> : null
  return (
    <section className="ws-press-lead" data-said={said || undefined} data-shown={shows ? what : undefined}>
      {shows}
      <div>
        {about ? <small>{about}</small> : null}
        <h2>{lead.href ? <a href={lead.href}>{lead.head}</a> : lead.head}</h2>
        {lead.body ? <p>{lead.body}</p> : null}
        {lead.who.length && !lead.face ? <Faces ids={lead.who} size={32} most={6} /> : null}
        {lead.href ? <a className="ws-press-go" href={lead.href}>{t.open}<ArrowRight aria-hidden="true" /></a> : null}
      </div>
    </section>
  )
}
/** A picture of the day, where the row has room for it. */
function Shot({ one, by }: { one: Edition; by: string }) {
  const { lang } = useHouse(), url = useKept(one.photo), who = usePeople().get(one.photo?.by ?? '')
  return url && one.photo ? <figure className="ws-press-shot"><img src={url} alt={one.photo.name} /><figcaption>{one.photo.name.replace(/\.\w+$/, '')}{who ? `, ${by} ${called(who, lang)}` : ''}</figcaption></figure> : null
}
function Portrait({ id }: { id: string }) { const person = usePeople().get(id); return person?.photo ? <img src={person.photo} alt={person.name} /> : <span><Who person={person} size={160} /></span> }
function Brief({ one }: { one: Story }) {
  const who = usePeople().get(one.face ?? ''), /** Not the same name twice. */ says = one.head.includes(one.body) ? '' : one.body, body = <><h3>{one.head}</h3>{says || who ? <p>{who ? <Who person={who} size={24} /> : null}<span>{says}</span></p> : null}</>
  return one.href ? <a href={one.href}>{body}</a> : <div>{body}</div>
}
/** Eight weeks as blocks. The week that is running stands in full colour, and its sum on top, where a long one has room. */
function Weeks({ money, t }: { money: NonNullable<Edition['money']>; t: T }) {
  const house = useHouse(), most = Math.max(1, ...money.weeks.map((one) => one.sum)), day = new Intl.DateTimeFormat(intlLocale(getLocale()), { day: 'numeric', month: 'short' }), best = money.weeks.findIndex((one) => one.sum === most), last = money.weeks.length - 1, cash = (sum: number) => minor(sum, house.currency, true).replace(/[.,]\d\d(?=\D*$)/, '')
  return <figure className="ws-press-weeks"><figcaption><span>{t.weeks}</span><span>{t.week} <b>{cash(money.weeks[last]?.sum ?? 0)}</b></span></figcaption><ol>{money.weeks.map((one, n) => <li key={one.from} data-now={n === last || undefined} style={{ '--part': one.sum / most, '--n': n } as CSSProperties}><b>{n === best && n !== last ? cash(one.sum) : ''}</b><i /><small>{day.format(one.from)}</small></li>)}</ol></figure>
}

type T = ReturnType<typeof useT>
interface Line { n: ReactNode; says: string; /** Nothing of it: it does not lead. */ none?: boolean; bad?: boolean }
/** One subject. Its first line that is not nought is the big one, and a day without any still says so. */
function Figure({ name, href, all }: { name: string; href?: string; all: (Line | false | undefined)[] }) {
  const lines = all.filter((one) => !!one), top = lines.find((one) => !one.none) ?? lines[0]!, rest = lines.filter((one) => one !== top)
  return <section><h3>{href ? <a href={href}>{name}</a> : name}</h3><strong data-bad={top.bad || undefined}>{top.n}<small>{top.says}</small></strong><dl>{rest.map((one) => <div key={one.says} data-bad={one.bad || undefined}><dd>{one.n}</dd><dt>{one.says}</dt></div>)}</dl></section>
}
function Figures({ one, t }: { one: Edition; t: T }) {
  const house = useHouse(), has = useHas(), people = usePeople(), cash = (sum: number) => minor(sum, house.currency, true).replace(/[.,]\d\d(?=\D*$)/, ''), { money, customers, work } = one, best = people.get(work.best?.who ?? ''), wait = customers?.wait
  return (
    <div className="ws-press-figures">
      {money ? <Figure name={t.money} href={has('money') ? to('money') : undefined} all={[{ n: cash(money.in), says: t.in, none: !money.in }, { n: cash(money.owed), says: t.owed, none: !money.owed }, !!money.late && { n: cash(money.late), says: t.late, bad: true }, !!money.toPay && { n: cash(money.toPay), says: t.pay }]} /> : null}
      {customers ? <Figure name={t.customers} href={has('inbox') ? to('inbox') : undefined} all={[{ n: customers.wrote, says: t.wrote, none: !customers.wrote }, { n: customers.answered, says: t.answered, none: !customers.answered }, !!customers.waiting && { n: customers.waiting, says: t.waiting, bad: true }, wait !== undefined && { n: wait < 90 ? wait : Math.round(wait / 60), says: wait < 90 ? t.min : t.hours }]} /> : null}
      <Figure name={t.work} href={has('tables') ? to('tables') : undefined} all={[{ n: work.done, says: t.done, none: !work.done }, !!work.late && { n: work.late, says: t.past, bad: true }, !!best && { n: called(best, house.lang), says: t.best, none: true }, !!one.agents.did && { n: one.agents.did, says: t.agents }]} />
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
        {one.away.length ? <p className="ws-press-who"><b>{t.away}</b>{one.away.map((each) => <span key={each.who}><Who person={people.get(each.who)} size={26} />{called(people.get(each.who), house.lang)} <small>{until(each.until)}</small></span>)}</p> : null}
      </section>
      {one.call && has('calls') ? <a className="ws-press-call" href={to('calls')}><span><Phone aria-hidden="true" />{t.call}</span><strong>{one.call.name}</strong><p>{weighed(reason(one.call, house.lang, today.now()))}</p><em>{one.calls > 1 ? `${one.calls - 1} ${t.more}` : t.all}<ArrowRight aria-hidden="true" /></em></a> : null}
    </div>
  )
}
function SavedYesterday({ one, t }: { one: Edition; t: T }) {
  return (
    <section className="ws-press-saved">
      <h3><a href={to('docs')}>{t.savedTitle}</a></h3>
      <ol>
        {one.savedYesterday.map((each) => (
          <li key={each.id}>
            <a href={each.href}>
              <time>{clock(each.at)}</time>
              <b>{each.title}</b>
            </a>
          </li>
        ))}
        {one.savedYesterdayTotal > one.savedYesterday.length ? (
          <li>
            <a href={to('docs')}>
              <time />
              <b>{one.savedYesterdayTotal - one.savedYesterday.length} {t.more} · {t.savedAll}</b>
            </a>
          </li>
        ) : null}
      </ol>
    </section>
  )
}
/** Asked for once, it comes by itself. */
function Bring({ t }: { t: T }) {
  const box = useBox(), me = useMe()
  return <footer><label><input type="checkbox" role="switch" checked={!!me.paper} onChange={(event) => box.patch('person', me.id, { paper: event.target.checked ? '07:30' : undefined })} /><i aria-hidden="true" /><span>{t.every}</span></label><TimeBox aria-label={t.every} value={me.paper ?? '07:30'} disabled={!me.paper} onChange={(event) => { if (event.target.value) box.patch('person', me.id, { paper: event.target.value }) }} />{me.paper ? <a href={to('settings', 'phone')}>{t.set}<ArrowUpRight aria-hidden="true" /></a> : null}</footer>
}
