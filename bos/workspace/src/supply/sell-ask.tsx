// origin: siso build. "Xin bán" on a line of a supplier that is none of ours: the one press for somebody who does not say what a code is, and what became of it after.
import { Button, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox } from '../base/box.ts'
import { words } from '../base/words.ts'
import { askToSell } from './sell-ask.ts'
import type { Their } from './work.ts'

export const useSellT = words({
  ask: 'Ask to sell', asked: 'Asked to sell', refused: 'Not for sale', why: 'Reason: {note}', done: 'Asked: the owner or a deputy says yes or no.', twice: 'Already asked.', gone: 'This line is no longer in their list.', there: 'This is a product already.', who: 'You cannot ask for this.',
}, {
  ask: 'Xin bán', asked: 'Đã xin bán', refused: 'Không bán', why: 'Lý do: {note}', done: 'Đã gửi: chủ hoặc phó sẽ duyệt.', twice: 'Đã xin rồi.', gone: 'Dòng này không còn trong danh sách của họ.', there: 'Đã là sản phẩm rồi.', who: 'Bạn không xin bán được dòng này.',
})

/** A line nothing of ours is like, for somebody who may ask for it: the press, or where their ask stands. */
export function AskToSell({ one }: { one: Their }) {
  const box = useBox(), t = useSellT(), { toast } = useToast(), asks = useAll('sellAsk'), ask = asks.find((each) => each.seller === one.seller && each.code === one.code)
  if (one.held || one.gone || one.heap !== 'none') return null
  if (ask?.state === 'open') return <span className="text-muted-foreground">{t.asked}</span>
  if (ask?.state === 'refused') return <span className="text-muted-foreground" title={ask.note ? t.why.replace('{note}', ask.note) : undefined}>{t.refused}</span>
  const press = () => { const done = askToSell(box, one.seller, one.code); toast(done.ok ? { type: 'success', title: done.again ? t.twice : t.done } : { type: 'error', title: t[done.stop] }) }
  return <Button size="sm" variant="ghost" className="ws-sup-quiet" onClick={(event) => { event.stopPropagation(); press() }}>{t.ask}</Button>
}
