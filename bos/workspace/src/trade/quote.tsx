// origin: a partner's screen, taken over as code and set on our own orders. What went out on a quote, each with its prices and what the next one changed, who said
// yes to which, and how it is paid: so much before we begin, or in parts.
import { useState } from 'react'
import { Fold, SearchSelect } from '@siso-blocks/bos/desk'
import { Button, Field, Input } from '@siso-blocks/bos/ui'
import { useBox, useHouse, usePeople } from '../base/box.ts'
import type { Order } from '../base/model.ts'
import { shortDay } from '../debts/say.ts'
import { sumOf } from '../order-rules/order.ts'
import { dayKey } from '../fields/values.ts'
import { exact, numbered } from '../till/said.ts'
import { spreadOf } from './parts.ts'
import { fill, useT } from './say.ts'
import { planned } from './set.ts'
import { differs, FEE, isAhead, newest, type Differs } from './versions.ts'
import './trade.css'

const PERCENT = /^\d{1,2}([.,]\d{1,2})?$|^100$/
export function QuotePay({ one }: { one: Order }) {
  const box = useBox(), t = useT(), { plans = [] } = useHouse(), quote = one.quote!, [deposit, setDeposit] = useState(quote.deposit ?? ''), said = deposit.trim(), wrong = !!said && !PERCENT.test(said), v = (n: number) => exact(n, one.currency)
  const bare = sumOf({ ...one, lines: one.lines.filter((each) => each.id !== FEE) }).all, fit = plans.flatMap((plan) => { const sum = spreadOf(bare, plan, one.currency); return sum ? [{ plan, sum }] : [] }), now = fit.find((each) => each.plan.id === quote.plan)
  const keep = () => { if (!wrong && said !== (quote.deposit ?? '')) { const { deposit: _, ...rest } = quote; box.patch('order', one.id, { quote: { ...rest, ...(Number(said.replace(',', '.')) > 0 ? { deposit: said.replace(',', '.') } : {}) } }) } }
  return (
    <div className="ws-trade-pay">
      {fit.length ? <SearchSelect label={t.plan} value={now?.plan.id ?? 'none'} onValueChange={(id) => { const plan = fit.find((each) => each.plan.id === id)?.plan; if (plan) setDeposit(''); box.patch('order', one.id, planned(one, plan, t.feeLine)) }} options={[{ value: 'none', label: t.planNone }, ...fit.map(({ plan, sum }) => ({ value: plan.id, label: Number(plan.first) ? fill(t.planMonths, { n: numbered(plan.months), first: plan.first }) : fill(t.planEven, { n: numbered(plan.months) }), hint: Number(plan.fee) ? fill(t.planFee, { n: plan.fee }) : v(sum.each) }))]} /> : null}
      {now ? <p className="ws-trade-soft">{fill(now.sum.first ? t.planSums : t.planSumsEven, { first: v(now.sum.first), n: numbered(now.plan.months), each: v(now.sum.each) })}{now.sum.fee ? ` ${fill(t.planTotal, { sum: v(now.sum.all) })}` : ''}</p>
        : <Field label={t.depositPer} {...(wrong ? { error: t.needRight } : {})}>{(part) => <Input {...part} inputMode="decimal" autoComplete="off" placeholder={t.depositHint} value={deposit} onChange={(event) => setDeposit(event.target.value)} onBlur={keep} />}</Field>}
    </div>
  )
}

export function QuoteVersions({ one, open, onSend }: { one: Order; open: boolean; onSend: () => void }) {
  const t = useT(), { plans } = useHouse(), people = usePeople(), all = one.quote?.versions ?? [], last = newest(one), took = one.quote?.took, v = (n: number) => exact(n, one.currency)
  if (!last) return null
  const ahead = open && !took && isAhead(one, plans)
  return (
    <div className="ws-trade-versions">
      {took ? <p className="ws-trade-note" role="status">{fill(t.took, { name: took.name, n: numbered(took.n), day: shortDay(dayKey(took.at)) })}{open ? ` ${t.tookOver}` : ''}</p> : ahead ? <p className="ws-trade-note" role="status"><span>{fill(t.ahead, { n: numbered(last.n) })}</span><Button size="sm" variant="outline" onClick={onSend}>{fill(t.sendNext, { n: numbered(last.n + 1) })}</Button></p> : null}
      <Fold title={`${t.versions} (${numbered(all.length)})`} open={all.length > 1}><ol className="ws-trade-rows">{[...all].reverse().map((each) => { const was = all.find((had) => had.n === each.n - 1), said = was && differs(was, each); return <li key={each.n}><span><b>{fill(t.version, { n: numbered(each.n) })}</b><small>{shortDay(dayKey(each.at))}{people.get(each.by) ? ` · ${people.get(each.by)!.name}` : ''}</small></span><span data-end=""><b>{v(each.all)}</b>{said?.all ? <small>{v(said.all.was)} →</small> : null}</span>
        {said?.lines.length ? <ul>{said.lines.map((line, at) => <li key={at}>{t[`d_${line.is}`]}: {line.words}<small>{sayLine(line, v)}</small></li>)}</ul> : null}</li> })}</ol></Fold>
    </div>
  )
}
const times = (one: Differs['was'], v: (n: number) => string) => (one ? `${numbered(one.count)} × ${v(one.price)}` : '')
const sayLine = ({ was, now }: Differs, v: (n: number) => string) => (was && now ? `${times(was, v)} → ${times(now, v)}` : times(now ?? was, v))
