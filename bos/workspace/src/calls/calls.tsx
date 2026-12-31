// origin: siso build. Call today: one customer at a time, why they are rung, what was said last, words to begin with, and what came of it. Nothing on
// the page is loud but the number to ring; the list beside it ends, and says so.
import { ListEnd } from '../base/work-ends.tsx'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, Check, Clock, Inbox, Mail, Phone, PhoneMissed, PhoneOff, SkipForward } from 'lucide-react'
import { Button, DateBox, Input, Textarea, useToast } from '@siso-blocks/bos/ui'
import { useNow } from '@siso-blocks/bos'
import { usePhone } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse, useMe, usePeople } from '../base/box.ts'
import { ContactFace } from '../base/bust.tsx'
import { hrefOf } from '../base/links.ts'
import { Two } from '../base/list.tsx'
import type { Call, Lang } from '../base/model.ts'
import { Nothing } from '../base/nothing.tsx'
import { Head } from '../base/parts.tsx'
import { Pop } from '../base/pop.tsx'
import { clock, count, go, to, when, words } from '../base/words.ts'
import { useHas } from '../modules.tsx'
import { dialOf, numberOf, shown } from '../base/phones.ts'
import { clockSays, useThere } from '../inbox/there-says.ts'
import { thereOf } from '../inbox/there.ts'
import { MoneyBox, typedOf } from '../base/money-box.tsx'
import { typedCents } from '../debts/say.ts'
import { owingOf, sumsBy } from '../order-rules/index.ts'
import { code, codePath } from '../doors/qr.ts'
import { manages } from '../base/line.ts'
import { dayAt, dayWords } from '../fields/values.ts'
import { exact } from '../till/said.ts'
import { opener, reason, reasonName, short } from './say.ts'
import { weighed } from './weighed.tsx'
import { DOSE, everyDue, forMe, inSome, lastWords, rang, SOON, todayFor, type Due, type Why } from './who.ts'
import './calls.css'

const useT = words(
  { title: 'Call today', mine: 'Mine', all: 'Everybody’s', of: 'of', ask: 'Ask for', say: 'You could say', ring: 'Ring', scan: 'Ring from your phone', write: 'Write to them', mail: 'Send an email', none: 'No number yet', add: 'Add one', later: 'Later', skip: 'Not needed', how: 'How did it go?', spoke: 'We spoke', missed: 'No answer', not: 'I did not ring', customers: 'Customers', needLine: 'Write one line on what was said, or pick a day.', came: 'What came of it?', cameHint: 'They pay on Friday. The oven was the problem.', keep: 'Keep', much: 'How much', back: 'Back', paid: 'They pay by', again: 'Ring again', tomorrow: 'Tomorrow', days3: 'In three days', week: 'In a week', month: 'In a month', pick: 'Another day', nothing: 'Nothing more', next: 'Next', done: 'Done today', trying: 'Try once more', owes: 'Owes', wrote: 'Last said', phone: 'Last on the phone', also: 'And also', tries: 'No answer before', over: 'Everybody is rung.', overLine: 'person|people', reached: 'spoken to', promised: 'promised', more: 'more could be rung', ringMore: 'Ring more', quiet: 'Nobody to ring.', quietLine: 'Whoever waits, owes or has gone quiet comes up here by themselves.', s_spoke: 'Spoke', s_missed: 'No answer', s_later: 'Later', s_skip: 'Not needed', undone: 'Kept as if nobody rang.', undo: 'Undo', open: 'Open' },
  { title: 'Gọi hôm nay', mine: 'Của tôi', all: 'Của mọi người', of: 'trên', ask: 'Gặp', say: 'Có thể nói', ring: 'Gọi', scan: 'Quét để gọi bằng điện thoại', write: 'Nhắn cho họ', mail: 'Gửi email', none: 'Chưa có số', add: 'Thêm số', later: 'Để sau', skip: 'Không cần', how: 'Cuộc gọi thế nào?', spoke: 'Đã nói chuyện', missed: 'Không nghe máy', not: 'Mình chưa gọi', customers: 'Khách hàng', needLine: 'Ghi một dòng về cuộc gọi, hoặc chọn một ngày.', came: 'Kết quả thế nào?', cameHint: 'Thứ sáu họ trả. Lỗi là do cái lò.', keep: 'Lưu', much: 'Bao nhiêu', back: 'Quay lại', paid: 'Hẹn trả trước', again: 'Gọi lại', tomorrow: 'Ngày mai', days3: 'Ba ngày nữa', week: 'Một tuần nữa', month: 'Một tháng nữa', pick: 'Ngày khác', nothing: 'Không cần nữa', next: 'Tiếp theo', done: 'Đã gọi hôm nay', trying: 'Gọi lại lần nữa', owes: 'Còn nợ', wrote: 'Lời gần nhất', phone: 'Lần gọi trước', also: 'Ngoài ra', tries: 'Lần chưa nghe máy', over: 'Đã gọi hết.', overLine: 'người', reached: 'đã nói chuyện', promised: 'hẹn trả', more: 'người nữa có thể gọi', ringMore: 'Gọi thêm', quiet: 'Không cần gọi ai.', quietLine: 'Ai đang chờ, còn nợ hoặc lâu không mua sẽ tự hiện ở đây.', s_spoke: 'Đã nói', s_missed: 'Không nghe', s_later: 'Để sau', s_skip: 'Không cần', undone: 'Coi như chưa gọi.', undo: 'Hoàn tác', open: 'Mở' },
)
type T = ReturnType<typeof useT>
const HOW = { spoke: Check, missed: PhoneMissed, later: Clock, skip: SkipForward } as const

export default function Calls({ path: [asked] }: { path: string[] }) {
  const box = useBox(), t = useT(), has = useHas(), house = useHouse(), me = useMe(), people = usePeople(), phone = usePhone(), { toast } = useToast(), now = useNow(60_000), lang = house.lang, leads = manages(box, me.id) || me.access === 'owner'
  const page = useRef<HTMLDivElement>(null), [all, setAll] = useState(false), [extra, setExtra] = useState(0)
  const calls = useAll('call'), orders = useAll('order'), keys = useAll('contactKey'), threads = useAll('thread'), rows = useAll('row'), bills = useAll('bill'), visits = useAll('visit'), turns = useAll('turn'), payments = useAll('payment'), olds = useAll('openingDebt')
  const { next, done, tries, more } = useMemo(() => todayFor(box, me.id, all, now, DOSE + extra), [box, me.id, all, now, extra, calls, threads, rows, bills, visits, turns, orders, keys, payments, olds])
  const one = next.find((each) => each.id === asked) ?? (asked ? everyDue(box, now).find((each) => each.id === asked && (leads || forMe(each, me.id))) : undefined) ?? next[0], rest = next.filter((each) => each !== one), whole = done.length + next.length, sum = done.filter((each) => each.word).reduce((n, each) => n + (each.owed?.promised === undefined ? sumsBy(owingOf(box, each.to)).get(house.currency) ?? 0 : each.owed.currency === house.currency ? each.owed.promised : 0), 0)
  const went = (due: Due, how: Call['how'], part?: Parameters<typeof rang>[3]) => {
    const kept = rang(box, due, how, part); if (asked) go('calls'); page.current?.scrollTo({ top: 0 })
    toast({ type: 'success', title: `${due.name}: ${t[`s_${how}`]}`, action: { label: t.undo, onClick: () => { box.drop('call', kept.id) } } })
  }
  return (
    <div className="ws-sheet ws-dials" ref={page}>
      {phone || !has('customers') ? null : <a href={to('customers')} className="ws-dials-back"><ArrowLeft aria-hidden="true" />{t.customers}</a>}
      <Head title={t.title}>{one && whole > 1 ? <span className="ws-dials-at">{Math.min(done.length + 1, whole)} {t.of} {whole}</span> : null}
        {leads ? <div className="ws-two" role="group"><button type="button" aria-pressed={!all} onClick={() => setAll(false)}>{t.mine}</button><button type="button" aria-pressed={all} onClick={() => setAll(true)}>{t.all}</button></div> : null}
      </Head>
      <div className="ws-dials-in" data-alone={!rest.length && !done.length && !tries.length || undefined}>
        {one ? <Card key={`${one.id} ${one.why} ${one.missed}`} one={one} now={now} onWent={went} whose={all && one.whose && one.whose !== me.id ? people.get(one.whose)?.name : undefined} />
          : !more && (done.length || tries.length) && has('customers')
            ? <ListEnd place="calls" state="done" line={t.over} action={<a href={to('customers')}>{t.customers}</a>} />
          : <Nothing under scene="road-map" title={done.length || tries.length ? t.over : t.quiet} line={done.length ? [count(done.length, t.overLine), `${done.filter((each) => each.how === 'spoke').length} ${t.reached}`, sum ? `${exact(sum, house.currency)} ${t.promised}` : ''].filter(Boolean).join(', ') : t.quietLine}>{more ? <Button variant="outline" onClick={() => setExtra(extra + DOSE)}>{t.ringMore} ({more})</Button> : null}</Nothing>}
        {rest.length || done.length || tries.length ? <aside>
          {rest.length ? <section><h2>{t.next}</h2><ul>{rest.map((each) => <li key={each.id}><a href={to('calls', each.id)}><Two who={each.name} top={each.name} under={short(each, lang, now)} /></a></li>)}</ul></section> : null}
          {tries.length ? <section><h2>{t.trying}</h2><ul>{tries.map((each) => <li key={each.id}><Two top={each.name} under={t.missed} mark={<PhoneMissed />} /><time>{clock(each.at + SOON)}</time></li>)}</ul></section> : null}
          {done.length ? <section><h2>{t.done}</h2><ul>{[...done].reverse().map((each) => { const Icon = HOW[each.how]; return <li key={each.id}><Two top={each.name} under={each.words || (each.again ? `${each.word ? t.paid : t.again} ${dayWords(each.again)}` : t[`s_${each.how}`])} mark={<Icon />} /><time>{clock(each.at)}</time></li> })}</ul></section> : null}
        </aside> : null}
      </div>
    </div>
  )
}

function Card({ one, now, whose, onWent }: { one: Due; now: number; whose?: string; onWent: (one: Due, how: Call['how'], part?: Said) => void }) {
  const box = useBox(), t = useT(), has = useHas(), house = useHouse(), me = useMe(), phone = usePhone(), lang = house.lang, [at, setAt] = useState<'ready' | 'rung' | 'spoke'>('ready')
  const owes = one.why === 'late' || one.why === 'word' ? '' : [...sumsBy(owingOf(box, one.row?.id))].map(([currency, n]) => exact(n, currency)).join(' + '), said = lastWords(box, one.thread), number = one.phone && (shown(numberOf(box, one.phone)) || one.phone), door = one.row && has('tables') ? hrefOf(box, { of: 'row', id: one.row.id }) : one.thread && has('inbox') ? to('inbox', one.thread.id) : undefined
  const quote = one.why === 'unhappy' ? one.words : one.why === 'waits' || one.why === 'again' ? one.thing : undefined, says = useThere(), there = thereOf(box, { phone: one.phone, zone: one.thread?.who.zone }, now), under = [one.ask && one.ask !== one.name ? `${t.ask} ${one.ask}` : '', there ? `${clockSays(there)} ${says.there}` : '', whose].filter(Boolean).join(' · ')
  const facts: [string, string, number?][] = [
    ...(said && one.why !== 'waits' ? [[t.wrote, said.words, said.at] as [string, string, number]] : []), ...(one.last && one.why !== 'again' ? [[t.phone, one.last.words || dayWords(one.last.again), one.last.at] as [string, string, number]] : []),
    ...(owes ? [[t.owes, owes] as [string, string]] : []), ...(one.also.length ? [[t.also, one.also.map((why) => reasonName(why, lang)).join(', ')] as [string, string]] : []), ...(one.missed ? [[t.tries, `${one.missed}×`] as [string, string]] : []),
  ]
  const link = (href: string, icon: ReactNode, label: ReactNode, rung = false) => <Button size="lg" className="ws-dial-ring" render={<a href={href} />} nativeButton={false} {...(rung ? { onClick: () => setAt('rung') } : {})}>{icon}{label}</Button>
  return (
    <article className="ws-dial" data-why={one.why} data-at={at}>
      <header><ContactFace name={one.name} size={phone ? 56 : 72} src={one.thread?.who.photo} /><div><h2>{door ? <a href={door}>{one.name}</a> : one.name}</h2>{under ? <p>{under}</p> : null}</div></header>
      <p className="ws-dial-says">{weighed(reason(one, lang, now))}</p>
      {quote ? <blockquote>{quote}</blockquote> : null}
      {facts.length ? <dl>{facts.map(([name, line, day]) => <div key={name}><dt>{name}</dt><dd>{line}{day ? <small>{when(day)}</small> : null}</dd></div>)}</dl> : null}
      {at === 'ready' ? <>
        <div className="ws-dial-open"><div><h3>{t.say}</h3><p>{opener(one, me, house, now)}</p></div>{one.phone ? <Scan number={one.phone} says={t.scan} /> : null}</div>
        <footer>
          {one.phone ? link(`tel:${dialOf(one.phone)}`, <Phone aria-hidden="true" />, number, true) : one.thread && has('inbox') ? link(to('inbox', one.thread.id), <Inbox aria-hidden="true" />, t.write) : one.email ? link(`mailto:${encodeURIComponent(one.email)}`, <Mail aria-hidden="true" />, t.mail, true) : door ? link(door, <PhoneOff aria-hidden="true" />, `${t.none} ${t.add}`) : null}
          <Pop label={t.later} align="start" side="top" className="ws-dial-days" trigger={<Button size="lg" variant="outline">{t.later}</Button>}>{(close) => <Days t={t} lang={lang} onPick={(again) => { close(); onWent(one, 'later', { again }) }} />}</Pop>
          {one.why === 'unhappy' ? null : <Button size="lg" variant="ghost" onClick={() => onWent(one, 'skip')}>{t.skip}</Button>}
        </footer>
      </> : at === 'rung' ? <div className="ws-dial-how"><h3>{t.how}</h3><footer><Button size="lg" autoFocus onClick={() => setAt('spoke')}>{t.spoke}</Button><Button size="lg" variant="outline" onClick={() => onWent(one, 'missed')}>{t.missed}</Button><Button size="lg" variant="ghost" onClick={() => setAt('ready')}>{t.not}</Button></footer></div>
        : <Came one={one} t={t} onBack={() => setAt('rung')} onKeep={(part) => onWent(one, 'spoke', part)} />}
    </article>
  )
}
/** Pointed at with a phone, the phone rings them. A desk has no line of its own. */
function Scan({ number, says }: { number: string; says: string }) {
  const grid = useMemo(() => code(`tel:${dialOf(number)}`), [number]), size = grid.length + 4
  return <figure className="ws-dial-scan" aria-hidden="true"><svg viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges"><path d={codePath(grid, 2)} /></svg><figcaption>{says}</figcaption></figure>
}
function Days({ t, lang, onPick }: { t: T; lang: Lang; onPick: (day: string) => void }) {
  const names = new Intl.DateTimeFormat(lang === 'vi' ? 'vi-VN' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
  return <ul className="ws-dial-list">{([[1, t.tomorrow], [3, t.days3], [7, t.week], [30, t.month]] as const).map(([n, label]) => { const day = inSome(n); return <li key={n}><button type="button" onClick={() => onPick(day)}>{label}<small>{names.format(dayAt(day))}</small></button></li> })}<li><label>{t.pick}<DateBox min={inSome(1)} onChange={(event) => { if (event.target.value.length === 10 && event.target.value >= inSome(1)) onPick(event.target.value) }} /></label></li></ul>
}
const OWES = new Set<Why>(['late', 'word'])
type Said = Pick<Call, 'words' | 'again' | 'word' | 'owed'>
function Came({ one, t, onKeep, onBack }: { one: Due; t: T; onKeep: (part: Said) => void; onBack: () => void }) {
  const [line, setLine] = useState(''), [again, setAgain] = useState<string>(), word = OWES.has(one.why), [empty, setEmpty] = useState(false), currency = one.currency ?? '', all = typedOf(one.amount, currency), [typed, setTyped] = useState(all), cents = typedCents(typed, currency) ?? 0
  const keep = () => (!line.trim() && !again ? setEmpty(true) : onKeep({ words: line.trim() || undefined, ...(again ? { again, ...(word ? { word, owed: { went: 'promised' as const, currency, ...(cents ? { promised: Math.min(cents, one.amount ?? cents) } : {}) } } : {}) } : {}) }))
  return (
    <form className="ws-dial-came" onSubmit={(event) => { event.preventDefault(); keep() }}>
      <h3>{t.came}</h3>
      <Textarea autoFocus rows={3} value={line} aria-label={t.came} placeholder={t.cameHint} onChange={(event) => { setLine(event.target.value); setEmpty(false) }} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); keep() } }} />
      {empty ? <p role="status" className="ws-dial-empty">{t.needLine}</p> : null}
      <fieldset><legend>{word ? t.paid : t.again}</legend>{([[1, t.tomorrow], [3, t.days3], [7, t.week], [30, t.month]] as const).map(([n, label]) => <button key={n} type="button" aria-pressed={again === inSome(n)} onClick={() => setAgain(again === inSome(n) ? undefined : inSome(n))}>{label}</button>)}<DateBox className="ws-box" aria-label={t.pick} min={inSome(1)} value={again ?? ''} onChange={(event) => setAgain(event.target.value || undefined)} /></fieldset>
      {word && again && currency ? <div className="ws-dial-sum"><MoneyBox label={t.much} value={typed} onValueChange={setTyped} currency={currency} /></div> : null}
      <footer><Button size="lg" type="submit">{t.keep}</Button><Button size="lg" variant="ghost" onClick={onBack}>{t.back}</Button></footer>
    </form>
  )
}
