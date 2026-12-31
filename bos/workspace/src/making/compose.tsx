// origin: siso build. A run that is planned: one sentence, and under it what it takes from the shelf.
import { useState } from 'react'
import { ActionFoot } from '@siso-blocks/bos/desk'
import { Button } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Fill } from '../base/fill.tsx'
import { rowName } from '../base/links.ts'
import { DayFill, Keep, Says } from '../base/says.tsx'
import { TypedNumber, exact } from '../base/type-over.tsx'
import { promised } from '../base/words.ts'
import { dayKey } from '../fields/values.ts'
import { openStores } from '../store/stores.ts'
import { Missing, Parts, Stands } from './bits.tsx'
import { freeOfRow, partsForRun } from './recipe.ts'
import { shortagesFor, writeMake } from './runs.ts'
import { useMakeT } from './words.ts'
import { fill } from '../base/money-say.ts'

export function Compose({ first, products, onDone }: { first?: string | undefined; products: { id: string }[]; onDone: (id: string) => void }) {
  const box = useBox(), house = useHouse(), t = useMakeT(), people = useAll('person').filter((one) => !one.left && !one.agent && one.access !== 'guest'), stores = openStores(house.stores ?? [])
  useAll('row'); useAll('batch'); useAll('trip')
  const [row, setRow] = useState(() => products.find((one) => one.id === first)?.id ?? products[0]?.id ?? ''), [n, setN] = useState(1), [store, setStore] = useState(''), [due, setDue] = useState(''), [who, setWho] = useState(() => (people.some((one) => one.id === box.me) ? box.me : ''))
  if (!products.length) return <p className="mk-note">{t.noProduct}</p>
  const short = shortagesFor(box, row, n, store || undefined), lacks = new Map(short.map((one) => [one.row, one])), what = { row, n, ...(store ? { store } : {}), ...(due ? { due } : {}), ...(who ? { who } : {}) }
  const send = () => { const done = writeMake(box, what); if (done.ok) onDone(done.make.id) }
  return (
    <div className="mk-plan">
      <Says>
        {t.make} <TypedNumber label={t.many} value={n} least={0.001} onSave={setN} />{' '}
        <Fill label={t.pickThing} said={rowName(box, row)} items={products.map((one) => ({ id: one.id, label: rowName(box, one.id) }))} chosen={[row]} onPick={setRow} />{' '}
        {stores.length > 1 ? <>{t.at} <Fill label={t.pickStore} said={stores.find((one) => one.id === store)?.name ?? t.mainStore} items={[...(stores.some((one) => !one.id) ? [] : [{ id: '', label: t.mainStore }]), ...stores.map((one) => ({ id: one.id, label: one.name }))]} chosen={[store]} onPick={setStore} />{' '}</> : null}
        {t.by} <Keep><DayFill label={t.pickDay} said={due ? promised(due) : t.anyDay} day={due || undefined} least={dayKey(Date.now())} onPick={setDue}>{due ? (close) => <button type="button" className="ws-quiet" onClick={() => { setDue(''); close() }}>{t.anyDay}</button> : undefined}</DayFill>.</Keep>{' '}
        <Fill label={t.pickWho} said={people.find((one) => one.id === who)?.name ?? t.anybody} items={[{ id: '', label: t.anybody }, ...people.map((one) => ({ id: one.id, label: one.name }))]} chosen={[who]} onPick={setWho} /> {t.makes}.
      </Says>
      <section className="mk-takes"><h3>{t.needs}</h3>
        <Parts label={t.needs} lines={partsForRun(box, row, n).map((one) => { const lack = lacks.get(one.row), free = lack ? undefined : freeOfRow(box, one.row, store || undefined); return { row: one.row, n: exact(one.n), short: !!lack, end: lack ? <Stands short={lack} /> : free === undefined ? undefined : fill(t.have, { n: exact(free) }) } })} />
        <Missing short={short} due={due} store={store} who={who} />
      </section>
      <ActionFoot><Button onClick={send}>{t.plan}</Button></ActionFoot>
    </div>
  )
}
