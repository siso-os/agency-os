// origin: a partner's screen, taken over as code and set on the box. How customers liked what they bought: the share who did, whom to ring because they did
// not, whom to ask now, and what was said. The setting and an answer somebody heard open beside it.
import { useMemo, useState, type FormEvent } from 'react'
import { useNow } from '@siso-blocks/bos'
import { ActionFoot, Drawer, MoreMenu, PickOne } from '@siso-blocks/bos/desk'
import { Button, Field, Input, Switch, Textarea, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, useMe, useOne, usePeople } from '../base/box.ts'
import { Top, Two } from '../base/list.tsx'
import { newId, type Order } from '../base/model.ts'
import { Moment } from '../base/art.tsx'
import { Nothing } from '../base/nothing.tsx'
import { go, words } from '../base/words.ts'
import { Opened } from '../base/opened.tsx'
import { since } from '../calls/say.ts'
import { digits, numberOf } from '../base/phones.ts'
import { howWords } from '../outside/how.ts'
import { newKey } from '../doors/keys.ts'
import { addressFor } from '../doors/use-window.ts'
import { isOwner } from '../base/line.ts'
import { afterwards } from '../remind/hands.ts'
import { fill, numbered } from '../till/said.ts'
import { answered, askCaseWords, askDue, askField, askState, askWords, askedItems, surveyOf, isOwn, mainOf, scoreByPerson, scoreByWeek, scoreOf, toAsk, toAskCases, unheardAll, wasAsked, wasAskedCase, type AskedItem, type ToAsk, type ToAskCase } from './how.ts'
import { peopleTables } from './who.ts'
import { ToRead, Review, Standing } from './review.tsx'
import { offered } from '../found/heard.ts'

const useT = words(
  { happy: 'of those who answered were happy', soFar: 'answers so far', enough: 'The share who were happy stands here from {n} answers.', of: '{n} of {all} who were asked have answered', off: 'Nobody is asked', none: 'Nobody has been asked yet', noneWhy: 'After a sale or a closed case, whoever agreed gets one question.', turnOn: 'Ask customers', call: 'Not happy, follow up today', came: 'What came of it', openCase: 'Open case', ask: 'Ask them now', wait: 'No answer yet', write: 'Write it down', said: 'What they said', nothing: 'Everybody who agreed has been asked.', ago: '{n} ago', askedAgo: 'asked {n} ago', send: 'Send', sms: 'Text message', mail: 'Email', copied: 'The words are copied. Paste them there.', other: 'Another way',
    byWeek: 'By week', byPerson: 'By person', weekOf: 'Week of {d}', happyRate: '{p}% happy', answers: '{h}/{n} happy', badCount: '{n} unhappy', closedCase: 'Closed case',
    on: 'Ask customers how it was', days: 'Days after the sale', daysWhy: 'Once after an order or closed case, and never twice in thirty days.', agree: 'Only whoever agreed is asked. It stands on their page, and the till can write it down after a sale.', field: 'May be asked how it was', save: 'Save changes', saved: 'Saved.', need: 'Write a number of days, 1 to 60.', what: 'What did they say?', words: 'In their words', keep: 'Keep', kept: 'Kept.', pick: 'Pick one', shut: 'It can no longer be answered.', own: 'This was your sale, so somebody else writes down how it was.', close: 'Close', all: 'See all {n}', fewer: 'See fewer' },
  { happy: 'khách trả lời là hài lòng', soFar: 'câu trả lời', enough: 'Đủ {n} câu trả lời thì tỉ lệ hài lòng hiện ở đây.', of: '{n} trên {all} khách được hỏi đã trả lời', off: 'Chưa hỏi khách nào', none: 'Chưa hỏi khách nào', noneWhy: 'Sau khi mua hàng hoặc đóng hội thoại, khách sẽ nhận một câu hỏi.', turnOn: 'Hỏi thăm khách', call: 'Chưa hài lòng, xử lý hôm nay', came: 'Kết quả', openCase: 'Mở hội thoại', ask: 'Hỏi ngay', wait: 'Chưa trả lời', write: 'Ghi lại', said: 'Khách nói gì', nothing: 'Khách nào đồng ý đều đã được hỏi.', ago: '{n} trước', askedAgo: 'hỏi {n} trước', send: 'Gửi', sms: 'Tin nhắn', mail: 'Email', copied: 'Đã chép lời nhắn. Dán vào đó nhé.', other: 'Cách khác',
    byWeek: 'Theo tuần', byPerson: 'Theo nhân viên', weekOf: 'Tuần {d}', happyRate: '{p}% hài lòng', answers: '{h}/{n} hài lòng', badCount: '{n} chưa hài lòng', closedCase: 'Hội thoại đã đóng',
    on: 'Hỏi khách thấy thế nào', days: 'Số ngày sau khi mua', daysWhy: 'Một câu hỏi sau mỗi đơn hoặc hội thoại đóng, không hỏi lại trong 30 ngày.', agree: 'Chỉ hỏi khách đã đồng ý. Việc này ghi ở trang của khách, quầy cũng ghi được sau khi bán.', field: 'Đồng ý được hỏi thăm', save: 'Lưu thay đổi', saved: 'Đã lưu.', need: 'Ghi số ngày, từ 1 đến 60.', what: 'Khách nói thế nào?', words: 'Lời của khách', keep: 'Lưu', kept: 'Đã lưu.', pick: 'Chọn một mục', shut: 'Câu hỏi này đã đóng.', own: 'Đây là đơn bạn bán, nên người khác ghi giúp khách thấy thế nào.', close: 'Đóng', all: 'Xem cả {n}', fewer: 'Thu gọn' },
)
const FEW = 5, back = () => go('customers', 'how')
export const useUnheard = () => { const box = useBox(), orders = useAll('order'), threads = useAll('thread'), calls = useAll('call'), turns = useAll('turn'); return useMemo(() => unheardAll(box), [box, orders, threads, calls, turns]) }
/** What stands under a name: how good it was, and in their words. */
export const howSaid = (one: Pick<Order, 'asked'> | AskedItem, vi: boolean) => [howWords(vi)[(one.asked?.score ?? 0) - 1], one.asked?.words].filter(Boolean).join(' · ')
export function How({ at, sell }: { at?: string; sell: boolean }) {
  const box = useBox(), t = useT(), { lang, asks } = useHouse(), vi = lang === 'vi', me = useMe(), owner = isOwner(me), now = useNow(60_000), people = usePeople(), orders = useAll('order'), rows = useAll('row'), threads = useAll('thread'), bad = useUnheard(), [whole, setWhole] = useState(false), [every, setEvery] = useState(false), one = useOne('order', at && at !== 'set' ? at : undefined)
  const { responseDays, minimum, gapDays } = surveyOf(box)
  const dueOrders = useMemo(() => toAsk(box, now), [box, orders, rows, threads, asks, now, gapDays, responseDays])
  const dueCases = useMemo(() => toAskCases(box, now), [box, orders, rows, threads, asks, now, gapDays, responseDays])
  const asked = useMemo(() => askedItems(box), [box, orders, threads, rows])
  const score = scoreOf(asked, minimum), weeks = useMemo(() => scoreByWeek(asked, 8, minimum), [asked, minimum]), byWho = useMemo(() => scoreByPerson(asked, minimum), [asked, minimum])
  const waits = asked.filter((each) => askState(each.asked, now, responseDays) === 'open'), said = asked.filter((each) => each.asked.got), long = (day: number) => since(day, now, lang), [starKey, setStarKey] = useState(0)
  const dueCount = dueOrders.length + dueCases.length
  const labelOf = (each: AskedItem) => (each.kind === 'case' ? t.closedCase : each.what)
  return (
    <div className="ws-cust-part">
      {starKey ? <div className="ws-cust-moment" aria-hidden="true"><Moment name="five-stars" size={96} playKey={starKey} onRest={() => setStarKey(0)} /></div> : null}
      {asked.length || dueCount ? <>
        {score.said ? <Top figure={score.share === undefined ? numbered(score.said) : `${score.share}%`} says={score.share === undefined ? t.soFar : t.happy} line={score.share === undefined ? fill(t.enough, { n: numbered(minimum) }) : fill(t.of, { n: numbered(score.said), all: numbered(score.asked) })} /> : null}
        {weeks.length || byWho.length ? (
          <div className="ws-cust-split">
            {weeks.length ? <section><h2>{t.byWeek}</h2><ul className="ws-cust-rows ws-cust-pays">{weeks.map((each) => <li key={each.week}><span className="ws-cust-what"><b>{fill(t.weekOf, { d: each.week })}</b><small>{fill(t.answers, { h: numbered(each.score.happy), n: numbered(each.score.said) })}{each.score.unhappy ? ` · ${fill(t.badCount, { n: numbered(each.score.unhappy) })}` : ''}</small></span><span className="ws-cust-gets"><strong>{each.rate === undefined ? '—' : `${each.rate}%`}</strong></span></li>)}</ul></section> : null}
            {byWho.length ? <section><h2>{t.byPerson}</h2><ul className="ws-cust-rows ws-cust-pays">{byWho.map((each) => <li key={each.person}><span className="ws-cust-what"><b>{people.get(each.person)?.name ?? each.person}</b><small>{fill(t.answers, { h: numbered(each.score.happy), n: numbered(each.score.said) })}{each.score.unhappy ? ` · ${fill(t.badCount, { n: numbered(each.score.unhappy) })}` : ''}</small></span><span className="ws-cust-gets"><strong>{each.rate === undefined ? '—' : `${each.rate}%`}</strong></span></li>)}</ul></section> : null}
          </div>
        ) : null}
        {bad.length ? <section><h2>{t.call}<small>{numbered(bad.length)}</small></h2><ul className="ws-cust-rows">{bad.map((each) => <li key={`${each.kind}-${each.id}`}><button type="button" onClick={() => (each.row ? go('customers', each.row) : go('inbox', each.id))}><Two who={each.who} top={each.who} under={`${labelOf(each)} · ${howSaid(each, vi)}`} /></button><span className="ws-cust-soft ws-cust-wide-only">{fill(t.ago, { n: long(each.asked.got!) })}</span>{sell ? <Button variant="outline" size="sm" onClick={() => (each.row ? go('customers', each.row, 'came') : go('inbox', each.id))}>{each.row ? t.came : t.openCase}</Button> : null}</li>)}</ul></section> : null}
        <ToRead sell={sell} />
        {asks ? <section><h2>{t.ask}{dueCount ? <small>{numbered(dueCount)}</small> : null}</h2>{dueCount ? <ul className="ws-cust-rows">{(every ? dueOrders : dueOrders.slice(0, FEW)).map((each) => <Ask key={`o-${each.order.id}`} one={each} ago={fill(t.ago, { n: long(each.at) })} />)}{(every ? dueCases : dueCases.slice(0, Math.max(0, FEW - dueOrders.length))).map((each) => <AskCase key={`c-${each.thread.id}`} one={each} ago={fill(t.ago, { n: long(each.at) })} />)}</ul> : <p className="ws-cust-soft">{t.nothing}</p>}{dueCount > FEW ? <button type="button" className="ws-cust-all" onClick={() => setEvery(!every)}>{every ? t.fewer : fill(t.all, { n: numbered(dueCount) })}</button> : null}</section> : null}
        {waits.length ? <section><h2>{t.wait}<small>{numbered(waits.length)}</small></h2><ul className="ws-cust-rows">{waits.map((each) => { const ord = each.kind === 'order' ? box.one('order', each.id) : undefined; return <li key={`${each.kind}-${each.id}`}><Two who={each.who} top={each.who} under={`${labelOf(each)} · ${fill(t.askedAgo, { n: long(each.asked.at) })}`} />{!ord || isOwn(ord, me.id) || !sell ? null : <Button variant="outline" size="sm" onClick={() => go('customers', 'how', each.id)}>{t.write}</Button>}</li> })}</ul></section> : null}
        {said.length ? <section><h2>{t.said}</h2><ul className="ws-cust-rows ws-cust-talk">{(whole ? said : said.slice(0, FEW)).map((each) => { const ord = each.kind === 'order' ? box.one('order', each.id) : undefined; return <li key={`${each.kind}-${each.id}`}><p><b>{howWords(vi)[each.asked.score! - 1]}</b><time>{[each.who, fill(t.ago, { n: long(each.asked.got!) })].join(' · ')}</time></p><p className="ws-cust-said">{each.asked.words ?? <span className="ws-cust-soft">{labelOf(each)}</span>}</p>{ord && offered(each.asked) ? <Standing one={ord} /> : null}</li> })}</ul>{said.length > FEW ? <button type="button" className="ws-cust-all" onClick={() => setWhole(!whole)}>{whole ? t.fewer : fill(t.all, { n: numbered(said.length) })}</button> : null}</section> : null}
      </> : <Nothing under scene="team-table" title={asks ? t.none : t.off} line={t.noneWhy}>{owner && !asks ? <Button onClick={() => go('customers', 'how', 'set')}>{t.turnOn}</Button> : null}</Nothing>}
      <Drawer open={at === 'set' && owner} onClose={back} title={t.on} closeLabel={t.close}>{at === 'set' ? <Setting /> : null}</Drawer>
      <Opened open={!!one?.asked} onClose={back} title={one?.who ?? ''}>{one?.asked ? offered(one.asked) ? <Review key={one.id} one={one} sell={sell} /> : <Heard key={one.id} one={one} onFiveStar={() => setStarKey((k) => k + 1)} /> : null}</Opened>
    </div>
  )
}
function AskCase({ one, ago }: { one: ToAskCase; ago: string }) {
  const box = useBox(), t = useT(), { lang, name } = useHouse(), [key] = useState(newKey), link = addressFor(box, key), says = askCaseWords(box, one, link), body = encodeURIComponent(says), vi = lang === 'vi', phone = one.phone ? digits(numberOf(box, one.phone)) : ''
  const done = () => afterwards(() => { wasAskedCase(box, one.thread, key) }), mail = one.email ? `mailto:${one.email}?subject=${encodeURIComponent(name)}&body=${body}` : ''
  return (
    <li><button type="button" onClick={() => (one.row ? go('customers', one.row.id) : go('inbox', one.thread.id))}><Two who={one.name} top={one.name} under={`${t.closedCase} · ${ago}`} /></button>
      {one.way === 'talk' ? <Button variant="outline" size="sm" onClick={() => askDue(box, Date.now(), (each) => addressFor(box, each), one.thread.id)}>{t.send}</Button>
        : <Button variant="outline" size="sm" nativeButton={false} render={<a href={one.way === 'email' && mail ? mail : phone ? (vi ? `https://zalo.me/${phone}` : `https://wa.me/${phone}?text=${body}`) : mail} target="_blank" rel="noreferrer" />} onClick={done}>{one.way === 'email' && mail ? t.mail : phone ? (vi ? 'Zalo' : 'WhatsApp') : t.mail}</Button>}
    </li>
  )
}
/** Asked by one press: in the talk where they are writing with us, else from the phone of whoever stands here, with the words already in it. */
function Ask({ one, ago }: { one: ToAsk; ago: string }) {
  const box = useBox(), t = useT(), { lang, name } = useHouse(), { toast } = useToast(), [key] = useState(newKey), link = addressFor(box, key), says = askWords(box, one, link), body = encodeURIComponent(says), vi = lang === 'vi', phone = one.phone ? digits(numberOf(box, one.phone)) : ''
  const done = () => afterwards(() => { wasAsked(box, one.order, key) }), open = (to: string) => { window.open(to, '_blank', 'noreferrer'); done() }, mail = one.email ? `mailto:${one.email}?subject=${encodeURIComponent(name)}&body=${body}` : ''
  // Their app takes no words along, so they are copied first.
  const zalo = () => { void navigator.clipboard?.writeText(says).then(() => toast({ type: 'success', title: t.copied }), () => {}) }
  const more = [!!phone && { id: 'sms', label: t.sms, onSelect: () => open(`sms:+${phone}?&body=${body}`) }, !!phone && !!mail && { id: 'mail', label: t.mail, onSelect: () => open(mail) }].filter((each) => !!each)
  return (
    <li><button type="button" onClick={() => go('customers', one.row.id)}><Two who={one.name} top={one.name} under={`${mainOf(one.order)} · ${ago}`} /></button>
      {one.way === 'talk' ? <Button variant="outline" size="sm" onClick={() => askDue(box, Date.now(), (each) => addressFor(box, each), one.order.id)}>{t.send}</Button>
        : <><Button variant="outline" size="sm" nativeButton={false} render={<a href={phone ? (vi ? `https://zalo.me/${phone}` : `https://wa.me/${phone}?text=${body}`) : mail} target="_blank" rel="noreferrer" />} onClick={() => { if (phone && vi) zalo(); done() }}>{phone ? (vi ? 'Zalo' : 'WhatsApp') : t.mail}</Button>{more.length ? <MoreMenu label={`${t.other}: ${one.name}`} items={more} /> : null}</>}
    </li>
  )
}
function Heard({ one, onFiveStar }: { one: Order; onFiveStar: () => void }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), { toast } = useToast(), [score, setScore] = useState(''), [line, setLine] = useState(''), [empty, setEmpty] = useState(false), state = askState(one.asked!, Date.now(), surveyOf(box).responseDays), own = isOwn(one, box.me)
  if (state !== 'open' || own) return <div className="ws-cust-form"><p className="ws-cust-line">{state === 'said' ? howSaid(one, lang === 'vi') : own ? t.own : t.shut}</p></div>
  const keep = (event: FormEvent) => { event.preventDefault(); if (!score) return setEmpty(true); const n = Number(score); if (!answered(box, one.id, { score: n, words: line }, box.me)) { toast({ type: 'success', title: t.kept }); if (n === 5) onFiveStar() } back() }
  return (
    <form className="ws-cust-form" onSubmit={keep}>
      <p className="ws-cust-line ws-cust-soft">{mainOf(one)}</p>
      <Field label={t.what} {...(empty ? { error: t.pick } : {})}>{(part) => <PickOne id={part.id} label={t.what} value={score} onChange={(to) => { setScore(to); setEmpty(false) }} empty={t.pick} options={howWords(lang === 'vi').map((label, n) => ({ value: String(n + 1), label })).reverse()} />}</Field>
      <Field label={t.words}>{(part) => <Textarea {...part} rows={3} value={line} onChange={(event) => setLine(event.target.value)} />}</Field>
      <ActionFoot stick><Button type="submit">{t.keep}</Button></ActionFoot>
    </form>
  )
}
function Setting() {
  const box = useBox(), t = useT(), { asks } = useHouse(), { toast } = useToast(), [on, setOn] = useState(true), [days, setDays] = useState(String(asks?.days ?? 2)), [wrong, setWrong] = useState(false)
  const save = (event: FormEvent) => {
    event.preventDefault(); const n = Number(days.trim())
    if (on && (!Number.isInteger(n) || n < 1 || n > 60)) return setWrong(true)
    box.together(() => {
      box.patch('house', 'house', { asks: on ? { days: n } : undefined })
      // Where it is written down that they agreed. A table that has the field keeps its own.
      if (on) for (const table of peopleTables(box)) if (!askField(table)) box.patch('table', table.id, { fields: [...table.fields, { id: newId(), name: t.field, type: 'check' }] })
    })
    toast({ type: 'success', title: t.saved }); back()
  }
  return (
    <form className="ws-cust-form" onSubmit={save} aria-label={t.on}>
      <Switch label={t.on} checked={on} onCheckedChange={setOn} />
      {on ? <><Field label={t.days} help={t.daysWhy} {...(wrong ? { error: t.need } : {})}>{(part) => <Input {...part} inputMode="numeric" autoComplete="off" value={days} onChange={(event) => { setDays(event.target.value); setWrong(false) }} />}</Field><p className="ws-cust-soft">{t.agree}</p></> : null}
      <ActionFoot stick><Button type="submit">{t.save}</Button></ActionFoot>
    </form>
  )
}
