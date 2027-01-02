// origin: siso build. On a cancelled order: making it out again as a new draft, once, for the same customer. The rules are the server's (`reissue.ts`).
import { useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { Chips, Drawer } from '@siso-blocks/bos/desk'
import { Button, buttonVariants, Field, Textarea } from '@siso-blocks/bos/ui'
import { askDoor } from '../base/ask-door.ts'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { newId, type Order } from '../base/model.ts'
import { useDoor } from '../base/use-door.ts'
import { to } from '../base/words.ts'
import { fill } from '../till/said.ts'
import { PAY_MODES, payModeWords, reissueWords, useReissueT } from './reissue-say.ts'
import type { ReissuePayMode } from './reissue.ts'

export function Reissue({ order, closeLabel }: { order: Order; closeLabel: string }) {
  const t = useReissueT(), orders = useAll('order'), [open, setOpen] = useState(false)
  if (order.state !== 'cancelled') return null
  // The server looks for the link from both sides, so the page does too.
  const next = orders.find((one) => one.id === order.reissuedTo || one.reissuedFrom === order.id)
  if (next) return <p className="ws-ord-line" role="status">{t.became} <a className={buttonVariants({ variant: 'outline', size: 'sm' })} href={to('orders', next.id)}>{next.number}</a></p>
  if (order.reissuedTo) return <p className="ws-ord-line" role="status">{t.gone}</p>
  return <div className="ws-ord-line">
    <Button variant="outline" onClick={() => setOpen(true)}><RotateCcw aria-hidden="true" />{t.open}</Button>
    <Drawer open={open} onClose={() => setOpen(false)} title={fill(t.title, { n: order.number })} closeLabel={closeLabel}>{open ? <ReissueForm order={order} onDone={() => setOpen(false)} /> : null}</Drawer>
  </div>
}

function ReissueForm({ order, onDone }: { order: Order; onDone: () => void }) {
  const box = useBox(), t = useReissueT(), { lang } = useHouse(), names = payModeWords(lang), { busy, wrong, setWrong, ask } = useDoor(reissueWords(lang))
  const [id] = useState(newId), [payMode, setPayMode] = useState<ReissuePayMode | ''>(''), [reason, setReason] = useState('')
  const send = async () => {
    const body = { id, source: order.id, payMode, reason: reason.trim() }, door = box.source.orderReissue
    if (await ask(() => askDoor(box, { path: '/modules/orders/reissue', body, ...(door ? { door: () => door(body) } : {}), rules: async () => (await import('./requests.ts')).requests }), t.done)) onDone()
  }
  return (
    <form className="ws-ord-bfs" aria-busy={busy} onSubmit={(event) => { event.preventDefault(); void send() }}>
      <p className="ws-ord-bfs-empty">{t.sub}</p>
      <div><p>{t.pay}</p><Chips label={t.pay} value={payMode} onValueChange={(next) => { setPayMode(next as ReissuePayMode | ''); setWrong('') }} options={PAY_MODES.map((value) => ({ value, label: names[value] }))} /></div>
      <Field label={t.why} required {...(wrong ? { error: wrong } : {})}>{(part) => <Textarea {...part} rows={3} maxLength={500} value={reason} onChange={(event) => { setReason(event.target.value); setWrong('') }} />}</Field>
      <div className="ws-ord-bfs-actions"><Button type="submit" disabled={busy || !payMode || !reason.trim()}>{busy ? t.sending : t.send}</Button></div>
    </form>
  )
}
