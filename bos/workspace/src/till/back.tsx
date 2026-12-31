// origin: siso build. Something comes back over the counter: which lines, how many, on the shelf or not. The money goes the way it came, and the
// sale itself stays as it was.
import { useTillAction, useCounter, fresh, useKept } from './use.ts'
import { useState } from 'react'
import { ArrowLeft, Minus, Plus, Undo2 } from 'lucide-react'
import { Button, Select, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, useOne } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import { newId, type Drawer } from '../base/model.ts'
import { NotHere } from '../base/nothing.tsx'
import { go, to, words } from '../base/words.ts'
import { leftOf } from '../order-rules/order.ts'
import { stopSays } from '../order-rules/say.ts'
import { shelved } from '../order-rules/shelf.ts'
import { wayWords } from '../order-rules/words.ts'
import { backing, exchange, refundBy } from './acts.ts'
import { inCash } from './pay.ts'
import { round3, totalOf } from './basket.ts'
import { exact, numbered, useT } from './said.ts'

const useReturnWords = words(
  { method: 'Refund by', original: 'Original payment methods', exchange: 'Exchange', collect: 'Collect cash', refund: 'Give back cash', even: 'Nothing to pay', final: 'This cannot be undone. Check the items and amounts.', waiting: 'A return on this receipt is waiting to sync.' },
  { method: 'Hoàn tiền qua', original: 'Phương thức ban đầu', exchange: 'Đổi hàng', collect: 'Thu tiền mặt', refund: 'Trả tiền mặt', even: 'Không cần thanh toán', final: 'Không thể hoàn tác. Hãy kiểm tra hàng và số tiền.', waiting: 'Một lần trả hàng của đơn này đang chờ đồng bộ.' },
)
export function Return({ id, drawer }: { id: string; drawer: Drawer }) {
  const box = useBox(), t = useT(), house = useHouse(), order = useOne('order', id), { toast } = useToast(), [counts, setCounts] = useState<Record<string, number>>({}), [why, setWhy] = useState(''), [shelf, setShelf] = useState(true)
  const save = useTillAction(), r = useReturnWords(), [{ basket }] = useCounter(), [key] = useState(newId), [busy, setBusy] = useState(false)
  const [way, setWay] = useState<'cash' | 'transfer'>()
  const waiting = useKept().some(one => one.id.startsWith('return/') && one.step.some(edit => edit.of === 'order' && edit.item === id))
  useAll('payment')
  const up = <a className="ws-quiet" data-up="" href={to('till', 'sale', id)}><ArrowLeft aria-hidden="true" />{t.receipt}</a>
  if (!order || order.state !== 'over') return <NotHere title={t.gone} back={order ? ['till', 'sale', id] : ['till']} backLabel={order ? t.receipt : t.toSell} />
  const lines = order.lines.filter((one) => leftOf(order, one) > 0), some = lines.flatMap((one) => (counts[one.id] ? [{ line: one.id, count: counts[one.id]! }] : [])), stocked = lines.some((one) => counts[one.id] && shelved(box, one)), refund = backing(box, id, some), { sum, worth } = refund, parts = refundBy(box, refund, way), say = (n: number) => exact(n, order.currency), names = wayWords(house.lang)
  const set = (line: string, n: number, most: number) => setCounts({ ...counts, [line]: round3(Math.max(0, Math.min(most, n))) })
  const disabled = !some.length || !why.trim() || busy || waiting
  const difference = inCash(totalOf(basket).all, house.till?.round).cash - inCash(sum, house.till?.round).cash
  const keep = async (swap = false) => {
    if (disabled) return
    setBusy(true)
    try {
      await save(draft => exchange(draft, drawer, { key, order: id, lines: some, why, shelf: stocked && shelf, way: swap ? 'cash' : way, replacement: swap ? basket : undefined }), async result => {
        if (typeof result === 'string') { toast({ type: 'error', title: stopSays(result, house.lang) }); return }
        const status = await box.settled()
        if (status.state === 'refused') { toast({ type: 'error', title: status.why }); return }
        if (status.state === 'waiting') toast({ type: 'info', title: r.waiting })
        if (swap) fresh(box)
        go('till', 'sale', result.receipt)
      })
    } finally { setBusy(false) }
  }
  return (
    <form className="ws-till-back" onSubmit={(event) => { event.preventDefault(); keep() }}>
      <section>
        {up}
        <h1>{t.backTitle}</h1>
        {lines.length ? <ul>{lines.map((one) => { const most = leftOf(order, one), n = counts[one.id] ?? 0, whole = Number.isInteger(most); return (
          <li key={one.id} data-on={n ? '' : undefined}><span><b>{one.words}</b><small>{numbered(most)}{whole ? '' : ' kg'} · {say(one.price)}</small></span>
            {whole ? <div className="ws-till-step" role="group" aria-label={one.words}><button type="button" aria-label={t.less1} disabled={!n} onClick={() => set(one.id, n - 1, most)}><Minus aria-hidden="true" /></button><input inputMode="numeric" aria-label={t.count} value={n} onFocus={(event) => event.target.select()} onChange={(event) => set(one.id, Math.trunc(Number(event.target.value)) || 0, most)} /><button type="button" aria-label={t.more1} disabled={n >= most} onClick={() => set(one.id, n + 1, most)}><Plus aria-hidden="true" /></button></div>
              : <button type="button" className="ws-till-act" aria-pressed={!!n} onClick={() => set(one.id, n ? 0 : most, most)}><Undo2 aria-hidden="true" /><span>{t.whole}</span></button>}
          </li>) })}</ul> : <p className="ws-none">{t.nothingLeft}</p>}
      </section>
      {lines.length ? <aside>
        <label className="ws-till-in"><span>{t.whyBack}</span><input className="ws-box" value={why} required placeholder={t.whyHint} autoComplete="off" onChange={(event) => setWhy(event.target.value)} /></label>
        {stocked ? <label className="ws-till-tick"><input type="checkbox" checked={shelf} onChange={(event) => setShelf(event.target.checked)} /><span>{t.shelf}</span></label> : null}
        {sum ? <label className="ws-till-in"><span>{r.method}</span><Select className="ws-box" value={way ?? ''} onChange={event => setWay(event.target.value === 'cash' ? 'cash' : event.target.value === 'transfer' ? 'transfer' : undefined)}>
          <option value="">{r.original}</option><option value="cash">{names.cash}</option><option value="transfer">{names.transfer}</option>
        </Select></label> : null}
        <p>{t.gets}</p>
        <strong data-long={say(sum).length > 9 || undefined}>{say(sum)}</strong>
        <small>{worth && !sum ? t.getsNone : parts.map((one) => `${names[one.way]} ${say(one.amount + (one.round ?? 0))}`).join(' · ')}</small>
        {waiting || some.length ? <small role="status">{waiting ? r.waiting : r.final}</small> : null}
        <Do type="submit" icon={<Undo2 aria-hidden="true" />} label={t.giveBack} disabled={disabled} />
        {basket.lines.length && way !== 'transfer' ? <Button type="button" variant="outline" disabled={disabled} onClick={() => void keep(true)}>
          {r.exchange} · {difference ? (difference > 0 ? r.collect : r.refund) + ' ' + say(Math.abs(difference)) : r.even}
        </Button> : null}
      </aside> : null}
    </form>
  )
}
