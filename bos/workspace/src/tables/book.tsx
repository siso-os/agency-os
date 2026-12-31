// origin: siso build. Somebody is on the phone: who, what, booked, without leaving the day. It stands where the finger fell; what it takes
// longer or shorter shows at once.
import { useMemo, useState } from 'react'
import { Minus, Plus, X } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { useAll, useBox } from '../base/box.ts'
import { rowName } from '../base/links.ts'
import type { Row, Table, View } from '../base/model.ts'
import { byFinger, PickList } from '../base/pop.tsx'
import { clock, words } from '../base/words.ts'
import { asksOf, calledFor, endAt, freshAt } from './diary.ts'
import { makeRow } from '../fields/api.ts'

const useT = words({ who: 'Who is it?', name: 'What is it?', book: 'Book', more: 'All fields', other: 'Somebody else', less: 'Fewer', plus: 'More' }, { who: 'Khách là ai?', name: 'Việc gì?', book: 'Đặt', more: 'Mọi trường', other: 'Người khác', less: 'Bớt', plus: 'Thêm' })
export interface At { start: number; end: number; key: string }
export function Book({ table, view, rows, at, lane, onLong, onKeep, onDone }: { table: Table; view: View; rows: Row[]; at: At; lane: string; /** It takes until then. */ onLong: (end: number) => void; /** Goes with it, in one step. */ onKeep: () => void; onDone: (id: string, open: boolean) => void }) {
  const box = useBox(), t = useT(), all = useAll('row'), asks = useMemo(() => asksOf(box, table, view, rows), [box, table, view, rows]), [who, setWho] = useState<{ id?: string; name: string }>(), [name, setName] = useState(''), [what, setWhat] = useState<string[]>([]), [count, setCount] = useState(2)
  const people = useMemo(() => (asks.who ? all.filter((one) => one.table === asks.who!.to && !one.bin).sort((a, z) => z.at - a.at) : []), [all, asks.who]), guests = box.one('table', asks.who?.to ?? ''), reach = guests?.fields.find((one) => one.type === 'phone') ?? guests?.fields.find((one) => one.type === 'email')
  const things = asks.what?.type === 'link' ? all.filter((one) => one.table === asks.what!.to && !one.bin).sort((a, z) => a.order - z.order).slice(0, 14).map((one) => ({ id: one.id, name: rowName(box, one.id) })) : (asks.what?.options ?? []).map((one) => ({ id: one.id, name: one.label }))
  const values = (some: string[], end = at.end) => ({ ...freshAt(table, view, at.start, end, at.key), ...(asks.what && some.length ? { [asks.what.id]: asks.what.type === 'link' ? some : some[0] } : {}), ...(asks.count ? { [asks.count.id]: count } : {}) })
  const turn = (id: string) => { const next = what.includes(id) ? what.filter((one) => one !== id) : asks.what?.type === 'link' ? [...what, id] : [id]; setWhat(next); if (asks.what?.type === 'link' && next.length && table.fields.find((one) => one.id === view.until)?.type === 'sum') onLong(endAt(box, table, view, { values: values(next) } as Row, at.start)) }
  const ready = asks.who ? !!who : !!name.trim()
  const keep = (open: boolean) => {
    const id = box.together(() => {
      onKeep()
      const guest = who && asks.who ? who.id ?? makeRow(box, guests!, { [guests!.fields[0]!.id]: who.name }).id : undefined, title = table.fields[0]!
      return makeRow(box, table, { ...values(what), ...(guest ? { [asks.who!.id]: [guest] } : {}), ...(title.type === 'sum' ? {} : { [title.id]: asks.who ? (who ? calledFor(who.name, things.filter((one) => what.includes(one.id)).map((one) => one.name), asks.join) : '') : name.trim() }) }).id
    })
    onDone(id, open)
  }
  return (
    <form className="ws-book" onSubmit={(event) => { event.preventDefault(); if (ready) keep(false) }}>
      <header><b>{clock(at.start)}<i> – </i>{clock(at.end)}</b><span>{lane}</span></header>
      {!asks.who ? <input className="ws-box" autoFocus={!byFinger()} value={name} placeholder={t.name} aria-label={t.name} onChange={(event) => setName(event.target.value)} />
        : who ? <button type="button" className="ws-book-who" title={t.other} onClick={() => setWho(undefined)}><b>{who.name}</b><X aria-hidden="true" /></button>
        : <PickList label={t.who} placeholder={t.who} items={people.map((one) => ({ id: one.id, label: rowName(box, one.id), line: reach ? String(one.values[reach.id] ?? '') || undefined : undefined }))} onPick={(id) => setWho({ id, name: rowName(box, id) })} onMake={guests ? (words) => setWho({ name: words }) : undefined} />}
      {things.length && ready ? <fieldset><legend>{asks.what!.name}</legend>{things.map((one, n) => <button key={one.id} type="button" autoFocus={!n && !!asks.who && !byFinger()} aria-pressed={what.includes(one.id)} onClick={() => turn(one.id)}>{one.name}</button>)}</fieldset> : null}
      {asks.count && ready ? <div className="ws-book-count"><span>{asks.count.name}</span><button type="button" aria-label={t.less} disabled={count < 2} onClick={() => setCount(count - 1)}><Minus aria-hidden="true" /></button><b>{count}</b><button type="button" aria-label={t.plus} onClick={() => setCount(count + 1)}><Plus aria-hidden="true" /></button></div> : null}
      <footer><Button type="submit" disabled={!ready}>{t.book}</Button><button type="button" className="ws-quiet" onClick={() => keep(true)}>{t.more}</button></footer>
    </form>
  )
}
