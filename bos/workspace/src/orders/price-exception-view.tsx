// origin: siso build. On a draft: asking an owner for a price below the lowest one, and what became of it. The yes itself is said with the other approvals.
import { useState, type ReactNode } from 'react'
import { BadgeCheck, Hourglass, MessageCircle } from 'lucide-react'
import { Drawer } from '@siso-blocks/bos/desk'
import { Button, Field, formatNumber, Textarea } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, usePeople, useSaving } from '../base/box.ts'
import { newId, type Order } from '../base/model.ts'
import { inLine, useDoor } from '../base/use-door.ts'
import { when } from '../base/words.ts'
import { exact, fill } from '../till/said.ts'
import { lowWords, useLowT } from './price-exception-say.ts'
import { askLow, lowPrices, lowState, saidLow } from './price-exception-state.ts'

export function PriceAsk({ order, closeLabel }: { order: Order; closeLabel: string }) {
  const box = useBox(), t = useLowT(), saving = useSaving(), people = usePeople(), [open, setOpen] = useState(false), [refused, setRefused] = useState(false)
  useHouse(); useAll('priceException')
  if (!refused && saidLow(box, saving)) setRefused(true)
  const now = lowState(box, order, refused), name = (id?: string) => people.get(id ?? '')?.name || t.somebody
  if (now.is === 'none') return null
  if (now.is === 'used') return <p className="ws-ord-line">{fill(t.used, { who: name(now.by) })} · {now.why}</p>
  const line = (icon: ReactNode, title: string, more?: string) => <><p>{icon}<b>{title}</b></p>{more ? <p>{more}</p> : null}</>
  return <section className="ws-ord-low" data-is={now.is} role="status">
    {now.is === 'waits' ? line(<Hourglass aria-hidden="true" />, t.pending, `${fill(t.by, { who: name(now.one.by), when: when(now.one.at) })} · ${now.one.reason}`)
      : now.is === 'yes' ? line(<BadgeCheck aria-hidden="true" />, fill(t.yes, { who: name(now.one.decidedBy) }), inLine(now.one.note, t.yesDo))
        : now.is === 'no' ? line(null, fill(t.no, { who: name(now.one.decidedBy) }), now.one.note)
          : now.is === 'stopped' ? line(null, t.stopped) : <p>{now.is === 'changed' ? t.changed : t.maybe}</p>}
    {now.is === 'waits' || now.is === 'yes' ? null : <Button size="sm" variant="outline" onClick={() => setOpen(true)}><MessageCircle aria-hidden="true" />{'one' in now ? t.again : t.open}</Button>}
    <Drawer open={open} onClose={() => setOpen(false)} title={t.title} closeLabel={closeLabel}>{open ? <LowPriceForm order={order} onDone={() => setOpen(false)} /> : null}</Drawer>
  </section>
}

function LowPriceForm({ order, onDone }: { order: Order; onDone: () => void }) {
  const box = useBox(), t = useLowT(), { lang } = useHouse(), { busy, wrong, setWrong, ask } = useDoor(lowWords(lang)), [id] = useState(newId), [why, setWhy] = useState('')
  const { lines, all } = lowPrices(order), sum = (n: number) => exact(n, order.currency)
  const send = async () => { if (await ask(() => askLow(box, id, order.id, why), t.sent)) onDone() }
  return (
    <form className="ws-ord-bfs" onSubmit={(event) => { event.preventDefault(); void send() }}>
      <p className="ws-ord-bfs-empty">{t.form}</p>
      <ul className="ws-ord-low-lines">{lines.map((one) => <li key={one.line}><span>{one.words}</span><b>{sum(one.price)}</b><small>{fill(t.each, { n: formatNumber(one.count), sum: sum(Math.round(one.price / one.count)) })}</small></li>)}
        <li data-all=""><span>{t.total}</span><b>{sum(all)}</b></li></ul>
      <Field label={t.why} help={t.whyHint} required {...(wrong ? { error: wrong } : {})}>{(part) => <Textarea {...part} rows={3} autoFocus maxLength={500} value={why} onChange={(event) => { setWhy(event.target.value); setWrong('') }} />}</Field>
      <div className="ws-ord-bfs-actions"><Button type="submit" disabled={busy || why.trim().length < 3}>{t.send}</Button></div>
    </form>
  )
}
