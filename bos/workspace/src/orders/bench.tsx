// origin: siso build. The order, the goods to count, and the brief wait before stock leaves.
import { useRef, useState, type ReactNode } from 'react'
import { Check, X } from 'lucide-react'
import { GraceRing, useGrace, type Waits } from '@siso-blocks/bos'
import { Button } from '@siso-blocks/bos/ui'
import { useBox, useHouse } from '../base/box.ts'
import type { Order, PayWay } from '../base/model.ts'
import { words } from '../base/words.ts'
import { ThingPicture } from '../base/thing-picture.tsx'
import { isKept, WAYS, stopSays } from '../order-rules/door.ts'
import { finishOrder } from './handover.ts'
import { wayWords } from '../order-rules/api.ts'
import { exact, numbered } from '../till/said.ts'
import { fill } from './said.ts'
import { usePictures } from './things.tsx'
import './bench.css'

export const useBench = words(
  { more: 'and {n} more', change: 'Change the day', now: 'Take {sum} now?', paid: 'Paid', later: 'Later', undo: 'Undo', going: 'Handing over', done: 'Handed over', changed: 'The order changed. Check it again.', method: 'How did they pay?', cancel: 'Cancel', prices: 'Price details' },
  { more: 'và {n} mặt hàng khác', change: 'Đổi ngày', now: 'Nhận {sum} ngay?', paid: 'Đã nhận', later: 'Để sau', undo: 'Rút lại', going: 'Đang giao hàng', done: 'Đã giao hàng', changed: 'Đơn đã thay đổi. Hãy kiểm tra lại.', method: 'Khách đã trả bằng cách nào?', cancel: 'Huỷ', prices: 'Chi tiết giá' },
)

export function Bench({ order, children, quiet }: { order: Order; children: ReactNode; quiet: boolean }) {
  const t = useBench(), picture = usePictures(), lines = order.lines.slice(0, 4)
  return <div className="ws-bench" data-quiet={quiet || undefined}>
    <div className="ws-bench-goods" data-many={lines.length > 1 || undefined}>
      {lines.map(one => <figure key={one.id} className="kit-thing">
        <div className="kit-thing-plate" />
        <div className="kit-thing-art"><ThingPicture first src={picture(one.stock)} name={one.words} /></div>
        <figcaption><strong>{numbered(one.count)} ×</strong> {one.words}</figcaption>
      </figure>)}
      {order.lines.length > lines.length ? <button type="button" className="ws-quiet" onClick={e => {
        const list = e.currentTarget.closest('.ws-order')?.querySelector<HTMLElement>('.ws-ord-parts')
        list?.focus({ preventScroll: true })
        list?.scrollIntoView({ block: 'start' })
      }}>{fill(t.more, { n: numbered(order.lines.length - lines.length) })}</button> : null}
    </div>
    <div className="ws-bench-for">{children}</div>
  </div>
}

export { countTable, finishOrder } from './handover.ts'

export function useHandover(order: Order, owes: number, blocked: boolean) {
  const box = useBox(), { lang } = useHouse(), grace = useGrace(), t = useBench()
  const [ask, setAsk] = useState<{ step: 'when' | 'way'; amount: number }>(), [wait, setWait] = useState<Waits>()
  const row = useRef<HTMLDivElement>(null)
  const start = (way?: PayWay) => {
    if (blocked || wait) return
    setAsk(undefined)
    setWait(grace({
      title: order.number, line: t.going, ms: 8000, at: row.current ? [row.current] : [],
      back: () => setWait(undefined),
      go: async () => {
        try {
          const stop = finishOrder(box, order, owes, way)
          if (stop) return { type: 'error' as const, title: stop === 'changed' ? t.changed : stopSays(stop, lang) }
          return await isKept(box) ? { title: t.done } : { type: 'error' as const, title: t.changed }
        } finally { setWait(undefined) }
      },
    }))
  }
  const choice = wait ? <div className="ws-bench-done" role="status"><Check aria-hidden="true" />{t.going}<Button variant="ghost" data-undo="" onClick={wait.back}><GraceRing ms={8000} size={18} />{t.undo}</Button></div> :
    ask && ask.amount === owes && !blocked ? <div className="ws-bench-ask" role="group" onKeyDown={event => { if (event.key === 'Escape') setAsk(undefined) }}>
      <b aria-live="polite">{ask.step === 'when' ? fill(t.now, { sum: exact(owes, order.currency) }) : t.method}</b>
      <Button variant="ghost" aria-label={t.cancel} onClick={() => setAsk(undefined)}><X aria-hidden="true" /></Button>
      {ask.step === 'when' ? <><Button onClick={() => setAsk({ step: 'way', amount: owes })}>{t.paid}</Button><Button variant="outline" onClick={() => start()}>{t.later}</Button></> :
        WAYS.map(way => <Button variant="outline" key={way} onClick={() => start(way)}>{wayWords(lang)[way]}</Button>)}
    </div> : null
  return { row, choice, waiting: !!wait, begin: () => owes ? setAsk({ step: 'when', amount: owes }) : start() }
}
