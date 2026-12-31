// origin: siso build. Taking money from somebody who owes: how much, how, and which orders and bills it pays, before anything is written. Then what is
// left, and a receipt for each.
import { useState, type FormEvent } from 'react'
import { ActionFoot, NextStep } from '@siso-blocks/bos/desk'
import { Button, SegmentedControl } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Two } from '../base/list.tsx'
import { MoneyBox } from '../base/money-box.tsx'
import type { PayWay } from '../base/model.ts'
import { to } from '../base/words.ts'
import { cents } from '../money/sums.ts'
import { stopSays } from '../order-rules/say.ts'
import { wayWords } from '../order-rules/words.ts'
import { NOTHING, oldWords, owesLine } from '../order-rules/index.ts'
import { exact, fill, typedSum } from '../till/said.ts'
import { collect, isDue, knownOf, settles, type Settles } from './book.ts'
import { dayOn } from './parts.tsx'
import { useT } from './said.ts'

const WAYS: PayWay[] = ['cash', 'transfer', 'card'], SOME = 5
/** Line by line where the money goes. What it does not reach stands there too, quietly. */
function Pays({ all, sum, done }: { all: Settles[]; sum: (n: number) => string; /** It is written: a receipt for each. */ done?: boolean }) {
  const t = useT(), shown = all.slice(0, Math.max(SOME, all.filter((one) => one.amount).length)), more = all.slice(shown.length)
  return (
    <ul className="ws-cust-rows ws-cust-pays" aria-label={t.paysWhat}>
      {shown.map(({ on, amount, left }) => (
        <li key={`${on.of}:${on.id}`} data-off={!amount || undefined}>
          <span className="ws-cust-what"><b>{on.number}</b><small>{dayOn(on.at)}{done ? <> · <a href={to('print', on.of, on.id, 'receipt')} aria-label={fill(t.receiptOf, { number: on.number })}>{t.receipt}</a></> : null}</small></span>
          <span className="ws-cust-gets">{amount ? <strong>{sum(amount)}</strong> : null}<small>{left ? fill(t.leftOpen, { sum: sum(left) }) : t.paidWhole}</small></span>
        </li>
      ))}
      {more.length ? <li data-off="true"><small className="ws-cust-soft">{fill(t.moreOpen, { n: String(more.length), sum: sum(more.reduce((n, one) => n + one.left, 0)) })}</small></li> : null}
    </ul>
  )
}

export function Collect({ row, name, onClose }: { row: string; name: string; /** Left out: it stands on the page, not beside it. */ onClose?: () => void }) {
  const box = useBox(), t = useT(), house = useHouse(), drawers = useAll('drawer'); useAll('payment')
  const known = knownOf(box).get(row), owes = known?.owes, [currency, all] = [...(owes ?? [])][0] ?? [house.currency, 0], names = wayWords(house.lang), [typed, setTyped] = useState(''), [way, setWay] = useState<PayWay>('cash'), [wrong, setWrong] = useState(''), [took, setTook] = useState<{ sum: number; paid: Settles[]; in: string }>(), sum = (n: number, of = currency) => exact(n, of)
  const amount = typed.trim() ? cents(typed, currency) : 0, parts = settles(box, row, amount, currency), over = amount > all, mine = way === 'cash' ? drawers.find((one) => one.by === box.me && !one.closed && one.currency === currency) : undefined
  // The sum above in its parts, so that it can be read. An old debt has its own payments and is taken where it stands.
  const now = (known?.deals ?? []).reduce((n, one) => (one.pot.currency === currency && isDue(one) ? n + one.pot.owes : n), 0), old = known?.stands.get(currency)?.old ?? 0
  const record = (event: FormEvent) => {
    event.preventDefault()
    if (amount <= 0) return setWrong(t.need)
    if (over) return
    const said = collect(box, row, { amount, way, currency, ...(mine ? { drawer: mine.id } : {}) }); if (typeof said === 'string') setWrong(stopSays(said, house.lang)); else setTook({ sum: amount, paid: parts.filter((one) => one.amount), in: currency })
  }
  if (took) {
    const leftNow = owes?.get(took.in) ?? 0
    return (
      <div className="ws-cust-form">
        <NextStep title={t.record} value={sum(took.sum, took.in)} note={fill(t.took, { sum: sum(took.sum, took.in), name, left: sum(leftNow, took.in) })}>
          <Button type="button" onClick={() => { if (onClose) onClose(); else { setTook(undefined); setTyped('') } }}>{onClose ? t.close : t.again}</Button>
          {onClose && leftNow > 0 ? <Button type="button" variant="outline" onClick={() => { setTook(undefined); setTyped('') }}>{t.again}</Button> : null}
        </NextStep>
        <Pays all={took.paid} sum={(n) => sum(n, took.in)} done />
      </div>
    )
  }
  const enter = (amount: string) => { setWrong(''); setTyped(amount) }
  const methods = WAYS.map(value => ({ label: names[value], value }))
  const problem = over ? fill(t.over, { sum: sum(all) }) : wrong || undefined
  if (!all) return <p className="ws-cust-soft">{t.nothingOwed}</p>
  return (
    <form className="ws-cust-form" onSubmit={record} aria-label={fill(t.collectFrom, { name })}>
      <Two who={name} top={sum(all)} under={owesLine(new Map([[currency, { ...NOTHING, now, ahead: all - now }]]), house.lang) || t.theyOwe} />
      {old ? <p className="ws-cust-soft"><a href={to('debts', `${row}|${currency}`)}>{fill(t.oldThere, { sum: oldWords(sum(old), house.lang) })}</a></p> : null}
      <MoneyBox autoFocus value={typed} onValueChange={enter} label={t.amount} currency={currency} error={problem} />
      <span><Button size="sm" variant="outline" type="button" onClick={() => enter(typedSum(all, currency))}>{[t.whole, sum(all)].join(' · ')}</Button></span>
      <SegmentedControl options={methods} value={way} label={t.method} onValueChange={method => setWay(method as PayWay)} />
      {mine ? <p className="ws-cust-soft">{fill(t.intoDrawer, { till: mine.till })}</p> : null}
      <section><h2>{t.paysWhat}</h2><p className="ws-cust-soft">{t.oldest}</p><Pays all={parts} sum={sum} />{over || !amount ? null : <p className="ws-cust-after"><span>{t.after}</span><strong>{sum(all - amount)}</strong></p>}</section>
      <ActionFoot stick><Button type="submit" disabled={over}>{t.record}</Button></ActionFoot>
    </form>
  )
}
