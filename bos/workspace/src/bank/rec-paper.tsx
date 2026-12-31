// origin: a partner's rules on our page. One paper by itself: what it comes to and how it stands, what was paid of it and what shows each payment, and the one
// thing to do about it. What nothing shows cannot be matched plainly: it is let through with a day and a reason, here.
import { useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Button, DateField, Field, Textarea, toDateKey, useToast } from '@siso-blocks/bos/ui'
import { Line, Lines } from '@siso-blocks/bos/desk'
import { useBox, useHouse, usePeople } from '../base/box.ts'
import { ContactFace } from '../base/bust.tsx'
import { NotHere } from '../base/nothing.tsx'
import { go, to } from '../base/words.ts'
import { inDays } from '../money/sums.ts'
import { book } from './books.ts'
import { looseOf, type Paper } from './check.ts'
import { mayPass, enough, letThrough, withdraw } from './odd.ts'
import { pieceSays, stateOf, useWhy } from './rec-row.tsx'
import { day, fill, toDay, useMoney, useT } from './rec-say.ts'
import { cannotSays } from './say.ts'

/** What one yes writes for the line it looks like. */
export function useApprove() {
  const box = useBox(), t = useT(), { lang } = useHouse(), { toast } = useToast()
  return (one: Paper) => { if (!one.guess) return; const stop = book(box, one.guess.entry, one.guess.guess.acts); toast(stop ? { type: 'error', title: cannotSays(stop, lang) } : { type: 'success', title: t.approved }) }
}
export function PaperPage({ one, letting }: { one: Paper | undefined; /** Its form stands open. */ letting: boolean }) {
  const box = useBox(), t = useT(), money = useMoney(), people = usePeople(), why = useWhy(), approve = useApprove(), { toast } = useToast()
  const back = <a data-up="" className="ws-quiet" href={to('bank', 'papers')}><ArrowLeft aria-hidden="true" />{t.back}</a>
  if (!one) return <NotHere bare title={t.gonePaper} back={['bank']} backLabel={t.back} />
  const { key, tone } = stateOf(one), loose = mayPass(box) ? looseOf(one) : [], odds = one.pieces.flatMap((each) => (each.shown?.by === 'odd' ? [each.shown.odd] : [])), name = (id: string) => people.get(id)?.name ?? '', account = (id: string) => box.one('account', id)?.name ?? t.byBank, sum = (cents: number) => money(cents, one.currency)
  const line = one.guess?.entry.id ?? (one.place?.by === 'bank' ? one.place.line : undefined), at = one.of === 'bill' ? to('money', one.id) : to('orders', one.id)
  return (
    <article className="ws-rec-paper">
      {back}
      <header>{one.who ? <ContactFace name={one.who} size={56} /> : null}<div><h2>{one.who || one.number}</h2><p>{[one.who ? one.number : '', day(one.day), t[one.sold]].filter(Boolean).join(' · ')}</p></div><strong>{sum(one.worth)}</strong></header>
      <p className="ws-rec-stand"><b className={tone === 'crit' ? 'text-crit' : tone === 'action' ? 'ws-rec-new' : undefined}>{t[key]}</b> {why(one)}</p>
      {one.pieces.length ? <Lines label={t.pieces2}>{one.pieces.map((each) => <Line key={`${each.of}/${each.id}`} name={`${each.none ? t[`is_${each.none}`] : each.way ? t[each.way] : t.pAll}, ${day(each.day)}`} hint={pieceSays(t, each, name, account)} value={<b className="tabular-nums">{sum(each.cents)}</b>} />)}</Lines> : <p className="ws-rec-says">{t.nothingPaid}</p>}
      {one.owes || one.diff ? <dl className="ws-rec-rest2">{one.owes ? <div><dt>{t.left}</dt><dd>{sum(one.owes)}</dd></div> : null}{one.diff ? <div><dt>{t.diff}</dt><dd className={one.diff < 0 ? 'text-crit' : undefined}>{sum(one.diff)}</dd></div> : null}</dl> : null}
      {letting && loose.length ? <Pass one={one} onPass={(on, words) => { if (letThrough(box, one, on, words)) { toast({ type: 'success', title: t.let }); go('bank', 'paper', one.key) } }} /> : null}
      <footer>
        {one.guess ? <Button onClick={() => approve(one)}>{t.approve}</Button> : loose.length && !letting ? <Button onClick={() => go('bank', 'paper', one.key, 'let')}>{t.letIt}</Button> : null}
        {odds.length && !odds.some((each) => each.seen) ? <Button variant="outline" onClick={() => { withdraw(box, odds); toast({ title: t.undone }) }}>{t.undoOdd}</Button> : null}
        <a className="ws-quiet" href={at}>{fill(t.openPaper, { n: one.number })}</a>{line ? <a className="ws-quiet" href={to('money', 'bank', 'line', line)}>{t.openLine}</a> : null}{one.owes ? <a className="ws-quiet" href={to('debts')}>{t.openDebt}</a> : null}
      </footer>
    </article>
  )
}
/** The day, not one to come, and the reason: both are asked for. */
function Pass({ one, onPass }: { one: Paper; onPass: (day: string, why: string) => void }) {
  const t = useT(), [on, setOn] = useState(looseOf(one).at(-1)?.day ?? ''), [why, setWhy] = useState(''), ready = !!on && on <= inDays(0) && enough(why)
  return (
    <form className="ws-rec-pass" onSubmit={(event) => { event.preventDefault(); if (ready) onPass(on, why) }}>
      <h3>{fill(t.letTitle, { n: one.number })}</h3><p>{t.letSays}</p>
      <div><DateField label={t.letDay} value={toDay(on)} onChange={(date) => setOn(date ? toDateKey(date) : '')} /></div>
      <Field label={t.letWhy}>{(props) => <Textarea {...props} rows={3} maxLength={500} value={why} autoFocus onChange={(event) => setWhy(event.target.value)} />}</Field>
      {!ready && why ? <p>{t.letNeeds}</p> : null}
      <div><Button type="submit" disabled={!ready}>{t.letIt}</Button><Button type="button" variant="outline" onClick={() => go('bank', 'paper', one.key)}>{t.cancel}</Button></div>
    </form>
  )
}
