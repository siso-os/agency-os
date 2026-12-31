import { cameSays } from '../buying/api.ts'
import { BillWarning } from '../buying/bank-card.tsx'
import { useState } from 'react'
import { Button, Field, Input, buttonVariants, useToast } from '@siso-blocks/bos/ui'
import { Line, Lines, Paper, PaperHead } from '@siso-blocks/bos/desk'
import { ThingFoot } from '../base/thing-foot.tsx'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import { Two } from '../base/list.tsx'
import type { Bill, Buy } from '../base/model.ts'
import { to } from '../base/words.ts'
import { billSum, daysLate, inDays, lineSum, minor } from '../money/sums.ts'
import { answers, payOf } from '../base/line.ts'
import { dayKey } from '../fields/values.ts'
import { usePay, type P } from './pay-say.ts'
import { maySay, sayNo, sayPaid, sayYes, staleOf, type Run as Of } from './runs.ts'
import { day, fill } from './say.ts'

export const countSays = (t: P, bills: Bill[]) => { const n = bills.reduce((sum, one) => sum + one.lines.filter((line) => line.buy).length, 0); return !n ? t.bill : n === 1 ? t.paper1 : fill(t.papers, { n }) }
export const whoSays = (t: P, bills: Bill[]) => (bills.length > 1 ? fill(t.more, { who: bills[0]!.who, n: bills.length - 1 }) : bills[0]!.who)
/** So many days late, in words and in red; nothing for what is in time, was paid or is not asked for any more. */
function Late({ bill }: { bill: Bill }) { const t = usePay(), n = daysLate(bill, inDays(0)); return bill.state === 'sent' && n > 0 ? <span className="text-crit">{n === 1 ? t.late1 : fill(t.late, { n })}</span> : null }
const isLate = (bill: Bill) => bill.state === 'sent' && bill.due < inDays(0)
/** What waits asks for somebody; what is over with is said quietly. */
export function StateOf({ run: { state, bill } }: { run: Of }) { const t = usePay(); return <span className={state === 'waits' ? 'text-warn' : 'text-muted-foreground'}>{state === 'paid' ? fill(t.paid, { d: day(bill.paid ?? bill.due) }) : t[state]}</span> }

export function Run({ run, onClose }: { run: Of; onClose: () => void }) {
  const box = useBox(), t = usePay(), people = usePeople(), { toast } = useToast(), [no, setNo] = useState(false), [why, setWhy] = useState(''), { bill, bills, asks, state, sum } = run, many = bills.length > 1, came = useCame(), who1 = whoSays(t, bills), stale = state === 'waits' ? staleOf(box, run) : undefined, name = (id: string | undefined) => people.get(id ?? '')?.name ?? '', mine = maySay(box, box.me, run), who = state === 'waits' && !mine ? answers(box, bill.by, payOf(bill, box)).map(name).filter(Boolean).join(', ') : ''
  const done = (went: boolean, says: string) => { if (went) toast({ type: 'success', title: says }); onClose() }
  const amount = minor(sum, bill.currency, undefined, true)
  const facts = [many ? fill(t.suppliers, { n: asks.length || bills.length }) : bill.who]
  const due = isLate(bill) ? (many ? null : <Late key="late" bill={bill} />) : [t.due, day(bill.due)].join(' ')
  const requester = name(bill.by)
  const history = [requester && fill(t.asked, { who: requester }), bill.yes && fill(t.yesBy, { who: name(bill.yes.by), d: day(dayKey(bill.yes.at)) })]
  const warning = stale && <span role="alert" className="text-crit">{fill(t.stale, { n: box.one('buy', stale)?.number ?? '' })}</span>
  const deny = () => done(sayNo(box, run.id, why, fill(t.saidNo, { who: who1, why: why.trim() })), t.didRefuse)
  const approve = () => done(sayYes(box, run.id, fill(t.saidYes, { who: who1 })), t.didAgree)
  function actions() {
    if (no) return <>
      <Button onClick={() => setNo(false)} variant="ghost">{t.keep}</Button>
      <Button onClick={deny} variant="destructive" disabled={!why.trim()}>{t.refuse}</Button>
    </>
    if (mine) return <>
      <Button onClick={() => setNo(true)} variant="outline">{t.refuse}</Button>
      <Button onClick={approve} disabled={!!stale}>{fill(t.agree, { sum: amount })}</Button>
    </>
    return <>
      {!many && <a href={to('money', bill.id)} className={buttonVariants({ variant: 'outline' })}>{t.paper}</a>}
      {state === 'agreed' && <Button onClick={() => done(sayPaid(box, run.id), t.isPaid)}>{many ? t.allPaid : t.markPaid}</Button>}
    </>
  }
  const guidance = state === 'agreed' ? t.byBank : !mine && state === 'waits' ? (who ? fill(t.toWho, { who }) : t.toOwner) : ''
  return (
    <Paper>
      <PaperHead facts={[...facts, due, ...history].filter(Boolean)} name={amount} note={state === 'refused' ? bill.no?.why : warning} state={<small><StateOf run={run} /></small>} />
      {bills.map(one => <BillWarning key={one.id} bill={one} />)}
      {many ? <ul className="ws-buy-items" aria-label={t.pays}>{bills.map((one) => <Each key={one.id} bill={one} onPaid={state === 'agreed' && one.state === 'sent' ? () => sayPaid(box, run.id, one.id) : undefined} />)}</ul>
        : <Lines label={t.pays}>{bill.lines.map((one) => { const buy = box.one('buy', one.buy); return <Line key={one.id} name={buy ? <a className="ws-cash-link" href={to('buying', buy.id)}>{buy.number}</a> : one.words} hint={buy ? [buy.bill, day(buy.day), came(bill, [buy])].filter(Boolean).join(' · ') : undefined} value={<b className="ws-cash-sum">{minor(lineSum(one), bill.currency, undefined, true)}</b>} /> })}</Lines>}
      {no && <Field label={t.why}>{props => <Input {...props} autoFocus maxLength={500} onChange={e => setWhy(e.target.value)} value={why} />}</Field>}
      {guidance && <p className="ws-cash-note">{guidance}</p>}
      <ThingFoot asks={no}>{actions()}</ThingFoot>
    </Paper>
  )
}
/** Before the money leaves: whether what it pays for is here. */
function useCame() { const all = useAll('buy'), { lang } = useHouse(); return (bill: Bill, buys: Buy[]) => (bill.state === 'sent' ? cameSays(all, buys, lang ?? 'en') : '') }
/** One supplier of a run: what it pays, and once it was agreed on, whether that money has left. */
function Each({ bill, onPaid }: { bill: Bill; onPaid?: (() => void) | undefined }) {
  const box = useBox(), t = usePay(), buys = bill.lines.flatMap((one) => box.one('buy', one.buy) ?? []), says = useCame()(bill, buys)
  return (
    <li><div>
      <Two who={bill.who} top={bill.who} under={<>{buys.map((one, n) => <span key={one.id}>{n ? ', ' : ''}<a className="ws-cash-link" href={to('buying', one.id)}>{one.number}</a></span>)} · {isLate(bill) ? <Late bill={bill} /> : day(bill.due)}</>} />
      <span className="ws-cash-each"><b className="ws-cash-sum">{minor(billSum(bill).all, bill.currency, undefined, true)}</b>{onPaid ? <Button size="sm" variant="ghost" onClick={onPaid}>{t.markPaid}</Button> : bill.state === 'paid' ? <small>{fill(t.paid, { d: day(bill.paid ?? bill.due) })}</small> : bill.state === 'void' ? <small>{t.refused}</small> : null}</span>
    </div>{says ? <p className="ws-cash-came">{says}</p> : null}</li>
  )
}
