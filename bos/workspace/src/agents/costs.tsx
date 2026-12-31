// origin: siso build. A month of AI: what it cost, by whom; what it did and the hours that would have been; the money it found. Every figure
// opens what it counts, and what nobody told us stands there as not known. Only an owner has this page.
import { useState, type FormEvent, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Plus, Sparkles } from 'lucide-react'
import { Button, dateFormat, numberFormat, Select, Switch } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { hrefOf } from '../base/links.ts'
import { Top } from '../base/list.tsx'
import { newId } from '../base/model.ts'
import { Nothing } from '../base/nothing.tsx'
import { to, when, words } from '../base/words.ts'
import { Bar } from '../base/page-bar.tsx'
import { billSum, cents, major, minor } from '../money/sums.ts'
import { Deeds } from './deed.tsx'
import { AgentFace } from './face.tsx'
import { WARN } from './purse.ts'
import { Money } from './purse.tsx'
import { monthIn, monthOf, sayFound, setPlan, step, type Did, type FoundKind, type FoundLine, type Missing, type Month, type Source } from './worth.ts'
import './costs.css'

const useT = words(
  { limit: 'What their jobs may cost', limitLine: 'A job puts aside what it may need before it starts. One that would go over waits for your yes.', holds: 'Hold each agent to its own month', holdsLine: 'Off, the limit on its page is only shown.', warn: 'Tell me when so much of it is gone', back: 'All agents', title: 'What AI costs and brings', in: 'for AI in {month}', known: 'known of so far', before: 'The month before', after: 'The month after', times: 'It brought {n} times that: {hours} of work, worth {worth}, and {money} found.', brought: 'Not enough is known to say what it brought against that.', missing: 'Not known yet:', costOf: 'what {name} costs a month', rateOf: 'what an hour here costs', minutesOf: 'how long this takes by hand: {kind}',
    cost: 'What it cost', did: 'What it did', found: 'Money it found', things: '{n} things done', jobsMany: '{n} jobs', jobsOne: '1 job', answersMany: '{n} answers', answersOne: '1 answer', thingsOne: '1 thing done', plan: '{sum} a month', took: '{sum} for its jobs', unknown: 'not known', nothing: 'Nothing was done or paid for in this month.', nothingLine: 'Give an agent some work, or say what one costs a month.',
    jobs: 'Questions answered', lines: 'Lines in lists', pages: 'Pages', words: 'Messages and texts', days: 'Days and visits', papers: 'Orders and papers', other: 'Everything else', each: 'minutes each, by hand', hours: '{n} hours', rate: 'What an hour of such work costs you', all: 'Together',
    twice: 'Paid twice', setoff: 'Set off', bill: 'A wrong bill', counts: 'Counted', open: 'Is this money it found?', waits: 'Waits for somebody’s yes', yes: 'Yes, count it', no: 'No', none: 'None in this month. A set-off counts by itself once somebody said yes to it. Of a bill you say it.', add: 'Add one', which: 'Which bill', what: 'What it was', who: 'Who found it', sum: 'How much', keep: 'Count it', cancel: 'Cancel', monthly: '{name}, a month', plans: 'What each costs you', plansLine: 'A price for the month, beside what its jobs took. From {month} on.' },
  { limit: 'Mức chi cho việc của trợ lý', limitLine: 'Mỗi việc giữ trước số tiền có thể cần rồi mới bắt đầu. Việc nào vượt mức sẽ chờ bạn đồng ý.', holds: 'Áp dụng cả mức tháng của từng trợ lý', holdsLine: 'Khi tắt, mức trên trang của trợ lý chỉ để xem.', warn: 'Báo cho tôi khi đã dùng đến', back: 'Tất cả trợ lý', title: 'AI tốn gì, mang lại gì', in: 'cho AI trong {month}', known: 'theo những gì đã biết', before: 'Tháng trước', after: 'Tháng sau', times: 'AI mang lại gấp {n} lần: {hours} công, trị giá {worth}, và tìm ra {money}.', brought: 'Chưa đủ dữ liệu để so với những gì AI mang lại.', missing: 'Chưa biết:', costOf: '{name} tốn bao nhiêu mỗi tháng', rateOf: 'một giờ công ở đây giá bao nhiêu', minutesOf: 'làm tay mất bao lâu: {kind}',
    cost: 'Đã tốn', did: 'Đã làm', found: 'Tiền tìm ra', things: 'làm {n} việc', jobsMany: '{n} việc được giao', jobsOne: '1 việc được giao', answersMany: '{n} câu trả lời', answersOne: '1 câu trả lời', thingsOne: 'làm 1 việc', plan: '{sum} mỗi tháng', took: '{sum} cho việc được giao', unknown: 'chưa biết', nothing: 'Tháng này chưa làm gì và chưa tốn gì.', nothingLine: 'Hãy giao việc cho trợ lý, hoặc ghi mỗi tháng tốn bao nhiêu.',
    jobs: 'Câu hỏi đã trả lời', lines: 'Dòng trong danh sách', pages: 'Trang', words: 'Tin nhắn và bài viết', days: 'Lịch và cuộc hẹn', papers: 'Đơn hàng và giấy tờ', other: 'Việc khác', each: 'phút mỗi việc, nếu làm tay', hours: '{n} giờ', rate: 'Một giờ công như vậy tốn của bạn', all: 'Tổng cộng',
    twice: 'Trả hai lần', setoff: 'Cấn trừ', bill: 'Hoá đơn sai', counts: 'Đã tính', open: 'Đây có phải tiền AI tìm ra?', waits: 'Đang chờ người đồng ý', yes: 'Đúng, tính vào', no: 'Không', none: 'Tháng này chưa có. Khoản cấn trừ tự được tính khi có người đồng ý. Với hoá đơn thì do bạn xác nhận.', add: 'Thêm', which: 'Hoá đơn nào', what: 'Là gì', who: 'Ai tìm ra', sum: 'Bao nhiêu', keep: 'Tính vào', cancel: 'Thôi', monthly: '{name}, mỗi tháng', plans: 'Mỗi trợ lý tốn của bạn', plansLine: 'Giá trọn tháng, ngoài phần cho việc được giao. Áp dụng từ {month}.' },
)
type T = ReturnType<typeof useT>
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/, put = (text: string, all: Record<string, string>) => text.replace(/\{(\w+)\}/g, (_, key: string) => all[key] ?? '')
const href = (month: string, ...more: string[]) => to('agents', 'costs', month, ...more)

export function Costs({ path: [said, key] }: { path: string[] }) {
  const box = useBox(), house = useHouse(), t = useT(); useAll('deed'); useAll('job'); useAll('bill'); useAll('offset')
  const today = monthIn(box, Date.now()), month = said && MONTH.test(said) && said <= today ? said : today, is = monthOf(box, month), name = dateFormat(house.lang, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`)), sum = (n: number) => minor(n, house.currency), number = (n: number, digits = 0) => numberFormat(house.lang, { maximumFractionDigits: digits }).format(n), hours = (n: number) => put(t.hours, { n: number(n, 1) })
  if (key) return <One is={is} of={decodeURIComponent(key)} name={name} t={t} sum={sum} hours={hours} />
  const empty = !is.sources.length && !is.found.length
  return <div className="ws-sheet ws-costs">
    <Bar title={t.title} say={t.title} back={{ at: ['agents'], label: t.back }}><nav className="ws-costs-of" aria-label={name}><a className="ws-tool" href={href(step(month, -1))} aria-label={t.before}><ChevronLeft aria-hidden="true" /></a><b>{name}</b>{month < today ? <a className="ws-tool" href={href(step(month, 1))} aria-label={t.after}><ChevronRight aria-hidden="true" /></a> : <span aria-hidden="true" />}</nav></Bar>
    <Top figure={(is.sources.some((one) => one.cost !== undefined) && !(is.cost === 0 && is.sources.some((one) => one.costUnknown))) || empty ? (is.cost > 0 && is.sources.some((one) => one.costUnknown) ? `${sum(is.cost)} + ${t.unknown}` : sum(is.cost)) : t.unknown} says={<>{put(t.in, { month: name })}{is.missing.some((one) => one.what === 'cost') && is.cost ? `, ${t.known}` : ''}</>} line={is.times !== undefined ? put(t.times, { n: number(is.times, 1), hours: hours(is.hours ?? 0), worth: sum(is.worth ?? 0), money: sum(is.money) }) : empty ? undefined : <>{t.brought} <Lacks all={is.missing} t={t} /></>} />
    {empty ? <Nothing scene="night-desk" title={t.nothing} line={t.nothingLine} /> : null}
    {is.sources.length ? <section><h2>{t.cost}</h2><ul>{is.sources.map((one) => <li key={one.id}><a href={href(month, one.id)}><Who one={one} /><span><b>{one.name}</b><small>{[one.many ? put(one.many === 1 ? t.thingsOne : t.things, { n: number(one.many) }) : '', one.jobs.length ? put(one.jobs.length === 1 ? t.jobsOne : t.jobsMany, { n: number(one.jobs.length) }) : '', one.answers ? put(one.answers === 1 ? t.answersOne : t.answersMany, { n: number(one.answers) }) : '', one.plan === undefined ? '' : put(t.plan, { sum: sum(one.plan) }), one.plan !== undefined && one.spent ? put(t.took, { sum: sum(one.spent) }) : ''].filter(Boolean).join(' · ')}</small></span><em data-not={one.cost === undefined || one.costUnknown || undefined}>{one.cost === undefined ? t.unknown : one.costUnknown ? `${sum(one.cost)} + ${t.unknown}` : sum(one.cost)}</em></a></li>)}</ul></section> : null}
    {is.did.length ? <section><h2>{t.did}</h2><ul>{is.did.map((one) => <DidRow key={one.kind} one={one} month={month} t={t} number={number} hours={hours} />)}
      <li className="ws-costs-set"><label><span><b>{t.rate}</b></span><Sum name={t.rate} value={house.ai?.rate} currency={house.currency} set={(rate) => box.patch('house', 'house', { ai: { ...house.ai, rate } })} /></label></li>
      <li className="ws-costs-all"><span><b>{t.all}</b></span><em data-not={is.worth === undefined || undefined}>{is.hours === undefined ? t.unknown : hours(is.hours)}{is.worth === undefined ? '' : ` · ${sum(is.worth)}`}</em></li></ul></section> : null}
    {empty ? null : <FoundPart is={is} t={t} sum={sum} />}
    {month === today ? <section><h2>{t.limit}</h2><p>{t.limitLine}</p><Money agent={null} now={Date.now()} onSet={(most) => box.patch('house', 'house', { ai: { ...house.ai, most } })} /><ul><li className="ws-costs-set"><div><span><b>{t.holds}</b><small>{t.holdsLine}</small></span><Switch checked={!!house.ai?.holds} hideLabel label={t.holds} onCheckedChange={(on: boolean) => box.patch('house', 'house', { ai: { ...house.ai, holds: on || undefined } })} /></div></li><li className="ws-costs-set"><label><span><b>{t.warn}</b></span><span className="ws-costs-sum"><input key={house.ai?.warn} className="ws-box" type="number" inputMode="numeric" min={10} max={100} defaultValue={house.ai?.warn ?? WARN} aria-label={t.warn} onBlur={(event) => { const n = Math.round(Number(event.target.value)); if (n >= 10 && n <= 100) { if (n !== (house.ai?.warn ?? WARN)) box.patch('house', 'house', { ai: { ...house.ai, warn: n === WARN ? undefined : n } }) } else event.target.value = String(house.ai?.warn ?? WARN) }} /><b>%</b></span></label></li></ul></section> : null}
    <section><h2>{t.plans}</h2><p>{put(t.plansLine, { month: name })}</p><ul>{plansFor(is, box).map((one) => <li key={one.id} className="ws-costs-set"><label><Who one={one} /><span><b>{one.name}</b></span><Sum name={put(t.monthly, { name: one.name })} value={one.plan} currency={house.currency} set={(cents) => setPlan(box, one.id, month, cents)} /></label></li>)}</ul></section>
  </div>
}
const plansFor = (is: Month, box: ReturnType<typeof useBox>): Pick<Source, 'id' | 'name' | 'agent' | 'plan'>[] => [...is.sources.filter((one) => !one.use), ...box.all('person').filter((one) => one.agent && !one.left && !is.sources.some((each) => each.id === one.id)).map((agent) => ({ id: agent.id, name: agent.name, agent }))]
const Who = ({ one }: { one: Pick<Source, 'agent'> }) => (one.agent ? <AgentFace person={one.agent} size={36} /> : <i className="ws-costs-app"><Sparkles aria-hidden="true" /></i>)
function Lacks({ all, t }: { all: Missing[]; t: T }) {
  return <>{t.missing} {all.map((one, n) => <span key={n}>{n ? '; ' : ''}{one.what === 'cost' ? put(t.costOf, { name: one.name }) : one.what === 'rate' ? t.rateOf : put(t.minutesOf, { kind: t[one.kind].toLowerCase() })}</span>)}.</>
}
/** A sum an owner types; empty is not known, and nought is nought. */
function Sum({ name, value, currency, set }: { name: string; value?: number; currency: string; set: (cents: number | undefined) => void }) {
  return <span className="ws-costs-sum"><input key={`${value}`} className="ws-box" inputMode="decimal" defaultValue={value === undefined ? '' : major(value, currency)} placeholder="–" aria-label={`${name}, ${currency}`} onBlur={(event) => { const typed = event.target.value.trim(), next = typed ? cents(typed, currency) : undefined; if (next !== value) set(next) }} /><b>{currency}</b></span>
}
function DidRow({ one, month, t, number, hours }: { one: Did; month: string; t: T; number: (n: number) => string; hours: (n: number) => string }) {
  const box = useBox(), { ai } = useHouse(), name = t[one.kind], set = (typed: string) => { const minutes = typed.trim() ? Math.min(600, Math.max(0, Number(typed.replace(',', '.')) || 0)) : undefined; if (minutes !== one.minutes) box.patch('house', 'house', { ai: { ...ai, minutes: { ...ai?.minutes, [one.kind]: minutes } } }) }
  return <li className="ws-costs-did"><a href={href(month, one.kind)}><b>{name}</b><small>{put(t.things, { n: number(one.many) })}</small></a><label><input key={`${one.minutes}`} className="ws-box" inputMode="decimal" defaultValue={one.minutes ?? ''} placeholder="–" aria-label={`${name}: ${t.each}`} onBlur={(event) => set(event.target.value)} /><small>{t.each}</small></label><em data-not={one.hours === undefined || undefined}>{one.hours === undefined ? t.unknown : hours(one.hours)}</em></li>
}
function FoundPart({ is, t, sum }: { is: Month; t: T; sum: (n: number) => string }) {
  const box = useBox(), [adds, setAdds] = useState(false), names = new Map(is.sources.map((one) => [one.id, one.name]))
  const called = (one: FoundLine) => (one.on.of === 'bill' ? [box.one('bill', one.on.id)?.who, box.one('bill', one.on.id)?.number] : [box.one('offset', one.on.id)?.who, box.one('offset', one.on.id)?.number]).filter(Boolean).join(', ')
  const at = (one: FoundLine) => { const offset = one.on.of === 'offset' ? box.one('offset', one.on.id) : undefined; return offset ? to('customers', offset.row, 'setoff') : hrefOf(box, { of: 'bill', id: one.on.id }) }
  return <section><h2>{t.found}{adds ? null : <button type="button" className="ws-quiet" onClick={() => setAdds(true)}><Plus aria-hidden="true" />{t.add}</button>}</h2>
    {adds ? <Add is={is} t={t} done={() => setAdds(false)} /> : null}
    {is.found.length ? <ul>{is.found.map((one) => <li key={one.id} className="ws-costs-found" data-state={one.state}><a href={at(one)}><b>{t[one.what]}</b><small>{[called(one), names.get(one.of) ?? box.one('person', one.of)?.name ?? one.of.replace(/^app:/, ''), when(one.at)].filter(Boolean).join(' · ')}</small></a>
      {one.state === 'open' ? <span role="group" aria-label={t.open}><small>{t.open}</small><Button size="sm" variant="outline" onClick={() => sayFound(box, one, true)}>{t.yes}</Button><button type="button" className="ws-quiet" onClick={() => sayFound(box, one, false)}>{t.no}</button></span> : <small>{t[one.state]}</small>}<em data-not={one.state !== 'counts' || undefined}>{sum(one.cents)}</em></li>)}
      {is.found.length > 1 ? <li className="ws-costs-all"><span><b>{t.all}</b></span><em>{sum(is.money)}</em></li> : null}</ul> : <p>{t.none}</p>}
  </section>
}
/** Something it told us in a talk: there is a bill to it, or it is not written down here. */
function Add({ is, t, done }: { is: Month; t: T; done: () => void }) {
  const box = useBox(), { currency } = useHouse(), bills = useAll('bill').filter((one) => one.way === 'out' && one.currency === currency && one.state !== 'draft' && !!one.who.trim()).sort((a, z) => (a.sent < z.sent ? 1 : -1)).slice(0, 200), [wrong, setWrong] = useState(false)
  const save = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const said = new FormData(event.currentTarget), get = (name: string) => String(said.get(name) ?? ''), n = cents(get('sum'), currency), bill = box.one('bill', get('bill')); setWrong(!n || !bill); if (!n || !bill) return; const now = Date.now(); sayFound(box, { id: `said.${newId()}`, what: get('what') as FoundKind, on: { of: 'bill', id: bill.id }, cents: n, of: get('of'), at: monthIn(box, now) === is.month ? now : Date.parse(`${is.month}-15T12:00:00Z`) }, true); done() }
  const field = (label: string, one: ReactNode) => <label><span>{label}</span>{one}</label>
  return <form onSubmit={save} noValidate>
    {field(t.which, <Select name="bill" className="ws-box" autoFocus>{bills.map((one) => <option key={one.id} value={one.id}>{[one.who, one.number, minor(billSum(one).all, one.currency)].filter(Boolean).join(', ')}</option>)}</Select>)}
    {field(t.what, <Select name="what" className="ws-box"><option value="twice">{t.twice}</option><option value="bill">{t.bill}</option><option value="setoff">{t.setoff}</option></Select>)}
    {field(t.who, <Select name="of" className="ws-box">{is.sources.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</Select>)}
    {field(t.sum, <span className="ws-costs-sum"><input name="sum" className="ws-box" inputMode="decimal" aria-label={t.sum} aria-invalid={wrong || undefined} onInput={() => setWrong(false)} /><b>{currency}</b></span>)}
    <footer><Button type="submit" size="sm">{t.keep}</Button><button type="button" className="ws-quiet" onClick={done}>{t.cancel}</button></footer>
  </form>
}
/** What one figure counts: everything one of them did in the month, or everything of one kind. */
function One({ is, of, name, t, sum, hours }: { is: Month; of: string; name: string; t: T; sum: (n: number) => string; hours: (n: number) => string }) {
  const source = is.sources.find((one) => one.id === of), did = is.did.find((one) => one.kind === of), deeds = [...(source?.deeds ?? did?.deeds ?? [])].sort((a, z) => z.at - a.at), many = source?.many ?? did?.many ?? 0, jobs = source?.jobs ?? did?.jobs ?? []
  return <div className="ws-sheet ws-costs"><Bar title={source?.name ?? (did ? t[did.kind] : t.nothing)} say={t.title} back={{ at: ['agents', 'costs', is.month], label: t.title }} />
    {source || did ? <Top figure={source ? (source.cost === undefined ? t.unknown : source.costUnknown ? `${sum(source.cost)} + ${t.unknown}` : sum(source.cost)) : did!.hours === undefined ? t.unknown : hours(did!.hours)} says={name} line={[many ? put(t.things, { n: String(many) }) : '', source?.plan === undefined ? '' : put(t.plan, { sum: sum(source.plan) }), source?.spent ? put(t.took, { sum: sum(source.spent) }) : ''].filter(Boolean).join(' · ')} /> : null}
    {jobs.length ? <section><h2>{put(t.jobsMany, { n: String(jobs.length) })}</h2><ul>{[...jobs].sort((a, z) => z.at - a.at).map((one) => <li key={one.id}><a href={to('agents', one.id)}><span><b>{one.title}</b><small>{when(one.at)}</small></span><em data-not={one.costUnknown || undefined}>{one.costUnknown ? (one.cost ? `${sum(one.cost)} + ${t.unknown}` : t.unknown) : sum(one.cost)}</em></a></li>)}</ul></section> : null}
    {deeds.length ? <section><h2>{put(t.things, { n: String(many) })}</h2><Deeds deeds={deeds} face={!source} most={200} /></section> : null}
  </div>
}
