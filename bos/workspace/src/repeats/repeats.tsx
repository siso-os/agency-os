// origin: siso build. Repeating bills: what comes back every month by itself, how that moved, and every one of them. The address says where one is: repeats,
// repeats/ended, repeats/new, repeats/<id>.
import { useMemo, useState } from 'react'
import { Plus } from 'lucide-react'
import { SearchInput } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { billSum } from '../base/bill-sum.ts'
import { ContactFace } from '../base/bust.tsx'
import { Do } from '../base/do.tsx'
import { TONE } from '../base/glyph.tsx'
import { PageTabs, Top } from '../base/list.tsx'
import { Nothing } from '../base/nothing.tsx'
import { Opened } from '../base/opened.tsx'
import { Head } from '../base/parts.tsx'
import { fold, go, to } from '../base/words.ts'
import { fromWall, wallOf, zoneOf } from '../calendar/times.ts'
import { tillOf } from '../order-rules/pay.ts'
import { useClosed } from '../roles/sees.ts'
import { useSending } from '../send/use-sending.ts'
import { lateOf, todayIn } from './acts.ts'
import { Months } from './chart.tsx'
import type { Repeat } from './kinds.ts'
import { NewPlan } from './new.tsx'
import { Plan } from './plan.tsx'
import { daySays, put, rhythmSays, useT } from './say.ts'
import { useSum } from './sentence.tsx'
import { monthly, movement } from './terms.ts'
import './repeats.css'

/** The last twelve months of the house, the running one with them. */
function lastMonths(today: string, zone: string) {
  const year = Number(today.slice(0, 4)), month = Number(today.slice(5, 7)), key = (n: number) => { const all = year * 12 + month - 1 + n; return `${Math.floor(all / 12)}-${String((all % 12) + 1).padStart(2, '0')}` }, begins = (n: number) => fromWall(wallOf(`${key(n)}-01`), zone)
  return Array.from({ length: 12 }, (_, n) => ({ month: key(n - 11), from: begins(n - 11), until: begins(n - 10) }))
}
const RANK = { on: 0, rest: 1, end: 2 } as const
export default function Repeats({ path: [at] }: { path: string[] }) {
  const t = useT(), box = useBox(), closed = useClosed(['bill'], true), { currency } = useHouse(), sum = useSum(), all = useAll('repeat'), bills = useAll('bill'), payments = useAll('payment'), [find, setFind] = useState(''), today = todayIn(box), { now } = useSending(), mails = !!now?.ways.find((one) => one.id === 'email')?.joined && now.rules.on.email === true
  const here = at === 'ended' ? 'ended' : 'now', opens = at && at !== 'ended' ? at : undefined, [shown, setShown] = useState(opens), one = box.one('repeat', shown)
  if (opens && opens !== shown) setShown(opens)
  const own = all.filter((each) => each.currency === currency), going = all.filter((each) => each.state !== 'end').sort((a, z) => RANK[a.state] - RANK[z.state] || a.next.localeCompare(z.next) || a.who.localeCompare(z.who)), past = all.filter((each) => each.state === 'end').sort((a, z) => (z.steps.at(-1)?.at ?? 0) - (a.steps.at(-1)?.at ?? 0))
  const months = useMemo(() => movement(own, lastMonths(today, zoneOf(box))), [all, today, box]), worth = own.filter((each) => each.state === 'on').reduce((n, each) => n + monthly(each), 0), many = new Set(own.filter((each) => each.state === 'on').map((each) => each.row ?? each.who)).size
  const late = useMemo(() => { const till = tillOf(box); return new Map(going.map((each) => { const some = lateOf(box, each.id, today); return [each.id, { many: some.length, sum: some.reduce((n, bill) => n + till.bill(bill).owes, 0) }] as const })) }, [all, bills, payments, today, box])
  const lateSum = own.reduce((n, each) => n + (late.get(each.id)?.sum ?? 0), 0), drafts = bills.filter((bill) => bill.repeat && bill.state === 'draft'), some = (here === 'ended' ? past : going).filter((each) => !find.trim() || fold(`${each.who} ${each.lines.map((line) => line.words).join(' ')}`).includes(fold(find.trim())))
  return (
    <div className="ws-sheet ws-work ws-rep">
      <Head title={t.title}><Do icon={<Plus aria-hidden="true" />} label={t.add} onClick={() => go('repeats', 'new')} /></Head>
      {past.length ? <PageTabs label={t.title} at={here} all={[{ id: 'now', label: t.going, href: to('repeats') }, { id: 'ended', label: t.ended, href: to('repeats', 'ended') }]} /> : null}
      {!all.length ? <Nothing under scene="payday" title={t.empty} line={t.emptyLine} /> : <div className="ws-rep-page">
        {here === 'now' ? <Top figure={sum(worth)} says={`${t.comes}, ${put(t.from, { n: many })}`} line={closed ? undefined : lateSum ? <b className="ws-rep-late" style={TONE.crit}>{put(t.lateAll, { sum: sum(lateSum) })}</b> : drafts.length ? <a className="ws-rep-waiting" href={drafts.length === 1 && drafts[0] ? to('money', drafts[0].id) : to('money')}>{put(t.waiting, { n: drafts.length })}</a> : t.allPaid}><Months all={months} /></Top> : null}
        {(here === 'ended' ? past : going).length > 7 ? <SearchInput value={find} onValueChange={setFind} label={t.find} placeholder={t.find} /> : null}
        {some.length ? <ul className="ws-rep-list">{some.map((each) => <Row key={each.id} one={each} late={closed ? 0 : late.get(each.id)?.many ?? 0} today={today} />)}</ul> : <p className="ws-none">{find.trim() ? t.noneFound : t.noEnded}</p>}
      </div>}
      <Opened open={!!opens} onClose={() => (one?.state === 'end' ? go('repeats', 'ended') : go('repeats'))} title={shown === 'new' ? t.add : one?.who ?? t.title} wide>
        {!shown ? null : shown === 'new' ? <NewPlan today={today} mails={mails} onDone={(id) => go('repeats', id)} /> : one ? <Plan key={one.id} one={one} today={today} mails={mails} /> : <Nothing under scene="evening-close" title={t.gone} line={t.goneLine} />}
      </Opened>
    </div>
  )
}
function Row({ one, late, today }: { one: Repeat; late: number; today: string }) {
  const t = useT(), { lang } = useHouse(), sum = useSum(one.currency), last = one.steps.at(-1)
  return (
    <li><a href={to('repeats', one.id)} data-is={one.state}>
      <span className="ws-faced"><ContactFace name={one.who} size={40} /><span className="ws-duo"><span>{one.who}</span><span>{one.lines.map((line) => line.words).join(', ')}</span></span></span>
      <span className="ws-duo"><span>{one.state === 'on' ? put(t.next, { day: daySays(lang, one.next, today) }) : one.state === 'rest' ? t.rests : put(t.endedOn, { day: daySays(lang, new Date(last?.at ?? one.at).toISOString().slice(0, 10), today) })}</span>{late ? <span className="ws-rep-late" style={TONE.crit}>{put(t.late, { n: late })}</span> : <span>{one.state === 'rest' ? last?.why ?? rhythmSays(t, lang, one.every, one.from) : rhythmSays(t, lang, one.every, one.from)}</span>}</span>
      <span className="ws-rep-much"><b>{sum(billSum(one).net)}</b><small>{t[`each_${one.every}`]}</small></span>
    </a></li>
  )
}
