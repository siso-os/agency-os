// origin: siso build. Every line the bank ever said, the newest first, with what it was booked as; and the files they came in.
import { useState } from 'react'
import { X } from 'lucide-react'
import { useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { to } from '../base/words.ts'
import { dayWords } from '../fields/values.ts'
import { FEED_ACTOR } from './auto.ts'
import { useF } from './feed-words.ts'
import { isDone, linesOf, takeOut } from './books.ts'
import { bookedWords } from './say.ts'
import { fill, useT } from './said.ts'
import { useLines, useSum } from './use-bank.ts'

const AT_ONCE = 60
type Show = 'all' | 'waits' | 'isBooked'
export function Lines({ statement }: { statement?: string }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), sum = useSum(), many = useLines(), { toast } = useToast(), [show, setShow] = useState<Show>('all'), [most, setMost] = useState(AT_ONCE), [on, setOn] = useState(''), accounts = useAll('account'), files = [...useAll('statement')].sort((a, z) => z.at - a.at)
  useAll('entry'); useAll('payment'); useAll('bill')
  const onlyAuto = statement === 'auto', labels = useF()
  const all = linesOf(box, on || undefined).filter((one) => onlyAuto ? one.did?.by === FEED_ACTOR : !statement || one.statement === statement).reverse().map((entry) => ({ entry, done: isDone(box, entry) })), some = all.filter((one) => show === 'all' || one.done === (show === 'isBooked')), file = files.find((one) => one.id === statement)
  return (
    <div className="ws-bank-lines">
      {onlyAuto ? <a className="ws-quiet" href={to('money', 'bank', 'lines')}>{labels.auto} · {t.all}</a> : null}
      <h2 className={file ? undefined : 'sr-only'}>{file?.name ?? t.lines}</h2>
      <div className="ws-layers" role="group" aria-label={t.lines}>{(['all', 'waits', 'isBooked'] as const).map((one) => <button key={one} type="button" aria-pressed={show === one} onClick={() => setShow(one)}>{t[one]}{one === 'all' ? null : <small>{all.filter((each) => each.done === (one === 'isBooked')).length}</small>}</button>)}{accounts.length > 1 ? accounts.map((one) => <button key={one.id} type="button" aria-pressed={on === one.id} onClick={() => setOn(on === one.id ? '' : one.id)}>{one.name}</button>) : null}</div>
      {some.length ? <ul className="ws-bank-rows">{some.slice(0, most).map(({ entry, done }) => <li key={entry.id} data-quiet={done || undefined}><a href={to('money', 'bank', 'line', entry.id)}><span>{dayWords(entry.on)}</span><b>{entry.who || entry.words}<small>{done ? bookedWords(box, entry.did, lang) : t.waits}</small></b><strong data-way={entry.cents > 0 ? 'in' : 'out'}>{sum.of(entry)}</strong></a></li>)}</ul> : <p className="ws-none">{t.none}</p>}
      {some.length > most ? <button type="button" className="ws-quiet" onClick={() => setMost(most + 5 * AT_ONCE)}>{fill(t.more, { n: some.length - most })}</button> : null}
      {files.length && !statement ? <section className="ws-block"><h2>{t.files}</h2><ul className="ws-bank-files">{files.map((one) => <li key={one.id}><a href={to('money', 'bank', 'lines', one.id)}><b>{one.name}</b><small>{fill(t.fileLine, { from: dayWords(one.from), until: dayWords(one.until), n: many(one.many) })}{accounts.length > 1 ? ` · ${box.one('account', one.account)?.name ?? ''}` : ''}</small></a><button type="button" className="ws-quiet" onClick={() => { if (!takeOut(box, one.id)) toast({ title: t.takeOutNo }) }}><X aria-hidden="true" />{t.takeOut}</button></li>)}</ul></section> : null}
    </div>
  )
}
