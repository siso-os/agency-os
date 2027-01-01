// A review applies only to outstanding items in the selected accounting month. History in partner.jsonl.
import { useState } from 'react'
import { Button, Input, useToast } from '@siso-blocks/bos/ui'
import { EmptyLine, PickBar, PickOne } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import type { Odd } from '../base/model.ts'
import { hrefOf, rowName } from '../base/links.ts'
import { to } from '../base/words.ts'
import { Two } from '../base/list.tsx'
import { ClosedTop } from '../base/reading.tsx'
import { inDays } from '../money/sums.ts'
import { keepers } from '../profit/tell.ts'
import { isOwner } from '../base/line.ts'
import { useClosed } from '../roles/sees.ts'
import { dayKey } from '../fields/values.ts'
import { oddsOf, since } from './check.ts'
import { lookedAt } from './odd.ts'
import { day, fill, useMoney, useT } from './rec-say.ts'


function reference(box: ReturnType<typeof useBox>, t: ReturnType<typeof useT>, { on, day: date }: Odd) {
  if (on.of === 'entry') {
    const entry = box.one('entry', on.id)
    return { url: to('money', 'bank', 'line', on.id), title: entry?.who || entry?.words, number: fill(t.lineOf, { d: day(entry?.on ?? date) }) }
  }
  if (on.of === 'slip') return { url: to('stock', 'slip', on.id), title: t.count, number: box.one('slip', on.id)?.number ?? '' }
  if (on.of === 'row') return { url: hrefOf(box, { of: 'row', id: on.id }), title: rowName(box, on.id), number: '' }
  const payment = on.of === 'payment' && box.one('payment', on.id)
  const bill = box.one('bill', payment ? payment.bill : on.of === 'bill' ? on.id : undefined)
  const order = box.one('order', payment ? payment.order : on.of === 'order' ? on.id : undefined)
  const document = bill ?? order
  return { url: bill ? to('money', bill.id) : to('orders', order?.id ?? ''), title: document?.who || t.walkIn, number: document?.number || '—' }
}

export function Odds() {
  const box = useBox(), t = useT(), money = useMoney(), users = usePeople(), { toast } = useToast()
  const { me, exceptionKeeper } = useHouse(), owner = isOwner(box.one('person', me)), closed = useClosed(['entry'], true)
  const [period, changePeriod] = useState(() => inDays(0).substring(0, 7))
  const [selection, select] = useState<string[]>([]), [note, edit] = useState('')
  useAll('payment'); useAll('order'); useAll('entry'); useAll('bill'); useAll('row'); useAll('slip')
  const items = oddsOf(useAll('odd'), period)
  const pending = items.flatMap(item => item.seen ? [] : item.id)
  const checked = new Set(owner ? pending.filter(id => selection.includes(id)) : [])
  const name = (id: string) => users.get(id)?.name ?? ''
  const options = keepers(box).filter(id => !isOwner(users.get(id))).map(value => ({ value, label: name(value) }))
  function review(ids: string[]) {
    lookedAt(box, ids, note)
    toast({ title: fill(t.lookDone, { n: ids.length }), type: 'success' })
    select([]); edit('')
  }
  function evidence(item: Odd) {
    if (item.on.of === 'entry' || item.on.of === 'row' || item.on.of === 'slip') return null
    const result = since(box, item)
    switch (result.says) {
      case 'same': return <small className="text-ok">{t.sinceSame}</small>
      case 'day': return <small className="text-crit">{fill(t.sinceDay, { d: day(result.line!.on) })}</small>
      default: return <small>{t.sinceNone}</small>
    }
  }
  const rows = items.map(item => {
    const { title, number, url } = reference(box, t, item), { id, seen } = item
    const audit = fill(item.alone ? t.done2 : item.on.of === 'entry' ? t.flag2 : t.let2, { who: name(item.by), d: day(dayKey(item.at)) })
    const status = seen ? fill(t.seenBy, { who: name(seen.by) }) : t.notSeen
    const toggle = () => select(current => checked.has(id) ? current.filter(key => key !== id) : current.concat(id))
    return <li key={id}>
      <span>{owner && !seen && <label className="ws-rec-tick"><input aria-label={fill(t.pick, { n: number || title || '' })} type="checkbox" onChange={toggle} checked={checked.has(id)} /></label>}</span>
      <Two who={title || number} under={title ? number : undefined} top={<a href={url} className="ws-rec-name">{title || number}</a>} />
      <Two under={day(item.day)} top={<b className="tabular-nums">{money(item.cents, item.currency)}</b>} />
      <Two under={audit} top={item.why} />
      <span className="ws-rec-since">{evidence(item)}<small>{[status, seen?.words].filter(Boolean).join(' · ')}</small></span>
    </li>
  })
  const empty = closed ? <ClosedTop of={closed} says={t.odds} /> : <EmptyLine>{t.oddNone}</EmptyLine>
  return <section className="ws-rec-view">
    <div role="group" aria-label={t.odds} className="dk-tools ws-work-line">
      <label className="ws-rec-month"><span>{t.month}</span><Input value={period} type="month" onChange={({ target }) => {
        if (target.value) { select([]); changePeriod(target.value) }
      }} /></label>
      {owner && !!(options.length || exceptionKeeper) && <PickOne showLabel options={options} value={exceptionKeeper ?? ''} label={t.delegate} empty={t.onlyOwner}
        onChange={id => box.patch('house', 'house', { exceptionKeeper: id || undefined })} />}
      {rows.length > 0 && <p className={pending.length ? 'text-warn' : 'text-ok'} role="status">{pending.length ? fill(t.oddWait, { n: pending.length }) : t.oddAll}</p>}
      {owner && pending.length > 0 && !checked.size && <Button variant="outline" onClick={() => review(pending)}>{fill(t.lookAll, { n: pending.length })}</Button>}
    </div>
    {rows.length ? <ul className="ws-rec-odds">{rows}</ul> : empty}
    {!owner && pending.length > 0 && <p className="ws-rec-says">{t.lookOwner}</p>}
    {owner && rows.length > 0 && <PickBar total={pending.length} count={checked.size} onNone={() => select([])} onAll={() => select(pending)}>
      <Input value={note} onChange={e => edit(e.target.value)} maxLength={500} placeholder={t.lookNote} aria-label={t.lookNote} />
      <Button onClick={() => review([...checked])}>{t.look}</Button>
    </PickBar>}
  </section>
}
