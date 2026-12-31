// origin: a partner's screen, taken over as code and set on the box. What slides in beside the counter: whose basket it is, and the ones on hold.
import { ROW, useTillAction } from './use.ts'
import { Trash2 } from 'lucide-react'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox } from '../base/box.ts'
import { Marked } from '../base/marked.tsx'
import { clock, go } from '../base/words.ts'
import { PickBuyer } from '../customers/pick.tsx'
import { repriced } from '../trade/terms.ts'
import { stopSays } from '../order-rules/say.ts'
import { recall, letGo } from './acts.ts'
import { isHeld, manyIn, totalOf } from './basket.ts'
import { usePos } from './pos-words.ts'
import { exact, fill } from './said.ts'
import { howMany } from './sell.tsx'
import { rememberClaim, setCounter, useCounter, useDrawer } from './use.ts'

export function Who({ onDone }: { onDone: () => void }) {
  const box = useBox(), p = usePos(), [, turn] = useCounter()
  const take = (who: string, row?: string) => { turn((was) => { const { row: _, ...rest } = was.basket; return { ...was, basket: { ...rest, lines: repriced(box, rest.lines, was.basket.row, row), who, ...(row ? { row } : {}) } } }); onDone() }
  return <div className="ws-pos-form"><PickBuyer onTake={take} autoFocus /><p className="ws-pos-note">{p.whoHint}</p></div>
}

export function Held() {
  const box = useBox(), p = usePos(), drawer = useDrawer(), [{ basket }] = useCounter(), all = useAll('order').filter((one) => isHeld(one) && one.by === box.me && !one.claim && one.id !== basket.id).sort((a, z) => z.at - a.at)
  // What stands on the counter is not lost for it: it is put on hold in its place.
  const save = useTillAction(), { toast } = useToast()
  const back = (id: string) => {
    void save(draft => {
      const result = recall(draft, id, basket, drawer)
      if (typeof result !== 'string') rememberClaim(result)
      return result
    }, result => {
      if (typeof result === 'string') { toast({ type: 'error', title: stopSays(result, box.one('house', 'house')!.lang) }); return }
      setCounter({ basket: result, parts: [] })
      go('till')
    }, 'online')
  }
  if (!all.length) return <div className="ws-pos-empty"><Marked id="emptyBasket" icon={null} size={56} /><strong>{p.noHeld}</strong></div>
  return <ul className="ws-pos-list">{all.map((one) => <li key={one.id}><Button variant="ghost" className={ROW} onClick={() => back(one.id)}><span><strong>{one.who || one.lines.map((line) => line.words).join(', ')}</strong><small>{clock(one.at)} · {fill(p.heldSub, { n: howMany(manyIn(one.lines), p), sum: exact(totalOf(one).all, one.currency) })}</small></span><span className="ws-pos-soft">{p.recall}</span></Button><Button variant="ghost" className="ws-pos-icon" aria-label={fill(p.remove, { name: one.who || one.number })} onClick={() => save(draft => letGo(draft, one.id))}><Trash2 aria-hidden="true" /></Button></li>)}</ul>
}
