// origin: siso build. Do the bank and our books say the same, on the evening of any day? If not: exactly which lines make the difference, each
// a press away from being put right.
import { useState } from 'react'
import { Check } from 'lucide-react'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { go, to } from '../base/words.ts'
import { cents, major } from '../money/sums.ts'
import { dayWords } from '../fields/values.ts'
import { linesOf, proofOf } from './books.ts'
import type { Because } from './prove.ts'
import { bookedAs } from './say.ts'
import { fill, useT } from './said.ts'
import { nextDay } from './sheet.ts'
import { useAccount, useLines, useSum } from './use-bank.ts'
import { DateBox } from '@siso-blocks/bos/ui'

const MOST = 40
export function ProofPage({ account: said, day: asked }: { account?: string; day?: string }) {
  const box = useBox(), t = useT(), sum = useSum(), many = useLines(), { all, one: account, pick } = useAccount(said), [typed, setTyped] = useState(''), [most, setMost] = useState(MOST)
  useAll('entry'); useAll('payment'); useAll('bill'); useAll('statement'); useAll('order')
  if (!account) return <p className="ws-none">{t.noLines}</p>
  const lines = linesOf(box, account.id), day = /^\d{4}-\d{2}-\d{2}$/.test(asked ?? '') ? asked! : (lines.at(-1)?.on ?? ''), proof = proofOf(box, account, day), show = (n: number) => sum.signed(n, account.id), start = lines[0] ? nextDay(lines[0].on, -1) : day
  const keep = () => { const minus = /^\s*[-−(]/.test(typed), n = cents(typed, account.currency); if (typed.trim()) box.patch('account', account.id, { opens: { on: start, cents: minus ? -n : n } }) }
  return (
    <div className="ws-bank-proof">
      <h2 className="sr-only">{t.proof}</h2>
      <div className="ws-bank-on">{all.length > 1 ? <div className="ws-layers" role="group" aria-label={t.account}>{all.map((one) => <button key={one.id} type="button" aria-pressed={one.id === account.id} onClick={() => { pick(one.id); go('money', 'bank', 'proof', one.id) }}>{one.name}</button>)}</div> : null}<label>{t.proofOn} <DateBox className="ws-box" value={day} onChange={(event) => { if (event.target.value) go('money', 'bank', 'proof', account.id, event.target.value) }} /></label></div>
      <dl data-same={!proof.diff || undefined}><div><dt>{t.bankSays}</dt><dd>{show(proof.bank)}</dd></div><div><dt>{t.booksSay}</dt><dd>{show(proof.books)}</dd></div><div><dt>{t.diff}</dt><dd>{proof.diff ? show(proof.diff) : show(0)}</dd></div></dl>
      {proof.diff || proof.because.length ? <section><h3>{t.makes}</h3><ul className="ws-bank-rows">{proof.because.slice(0, most).map((one, n) => <Made key={n} one={one} show={show} />)}</ul>{proof.because.length > most ? <button type="button" className="ws-quiet" onClick={() => setMost(most + 200)}>{fill(t.more, { n: proof.because.length - most })}</button> : null}</section>
        : <p className="ws-bank-good"><Check aria-hidden="true" /><span><b>{t.equal}.</b> {fill(t.equalWhy, { day: dayWords(day, true) })} {fill(t.ofLines, { n: many(lines.filter((one) => one.on <= day).length) })}.</span></p>}
      {proof.blind ? <form className="ws-bank-blind" onSubmit={(event) => { event.preventDefault(); keep() }}><label><b>{fill(t.blind, { day: dayWords(start, true) })}</b><small>{t.blindWhy}</small><span><input className="ws-box" inputMode="decimal" value={typed} placeholder={major(0, account.currency)} onChange={(event) => setTyped(event.target.value)} /><button type="submit" className="ws-do" data-quiet="" disabled={!typed.trim()}>{t.keep}</button></span></label></form> : null}
    </div>
  )
}
/** One thing the difference is made of. */
function Made({ one, show }: { one: Because; show: (cents: number) => string }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), why = { open: t.whyOpen, differs: t.whyDiffers, absent: t.whyAbsent, way: t.whyWay, hole: t.whyHole }[one.why]
  if ('line' in one) { const line = box.one('entry', one.line); return <li><a href={to('money', 'bank', 'line', one.line)}><span>{dayWords(line?.on)}</span><b>{line?.who || line?.words}<small>{why}</small></b><strong>{show(one.cents)}</strong></a></li> }
  if (one.why === 'hole') return <li><div><span>{dayWords(one.on)}</span><b>{why}</b><strong>{show(one.cents)}</strong></div></li>
  const said = one.of === 'move' ? undefined : bookedAs(box, { do: one.of, id: one.id }, lang), bill = one.of === 'bill' ? box.one('bill', one.id) : undefined, paid = one.of === 'payment' ? box.one('payment', one.id) : undefined
  return <li><a href={said?.to ? to(...said.to) : undefined}><span>{dayWords(bill?.paid ?? paid?.on ?? (paid && new Date(paid.at).toISOString()))}</span><b>{said?.words}<small>{why}</small></b><strong>{show(one.cents)}</strong></a>{bill && one.why === 'absent' ? <button type="button" className="ws-quiet" onClick={() => box.patch('bill', bill.id, { cash: true })}>{t.isCash}</button> : null}</li>
}
