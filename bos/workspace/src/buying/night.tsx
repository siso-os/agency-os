// origin: siso build. The orders that were written overnight, on the page of what to order: one for each supplier, each with its yes and its no, and the
// switch of the night under the page.
import { Moon } from 'lucide-react'
import { Button, Switch, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { go, to, words } from '../base/words.ts'
import { minor } from '../money/sums.ts'
import { isOwner } from '../base/line.ts'
import { nightsFor, noNight, worthOfNight, yesNight } from './night.ts'
import { fill, useT } from './say.ts'
import type { Wrong } from './acts.ts'
import { wrongWords } from './wrong.ts'
import './night.css'

const useN = words({
  head: 'Waits for your yes', note: 'Written by itself. Nothing is ordered or sent until you do.', forOrder: 'For {n}', only: 'the only one who has it', enough: 'the only one who has enough', price: 'the cheapest of {n}', last: 'brought it last', list: 'first on your lists', one: '1 thing', many: '{n} things', yes: 'Order it', no: 'No', done: '{n} is ordered. The paper for them is still to be sent.', off: '{n} is put aside', back: 'Undo', paper: 'The paper',
  turn: 'Write orders overnight', why: 'Before the shop opens, one draft for each supplier with things running low. It waits for a yes and is never sent by itself.', owner: 'An owner can have orders written overnight.',
}, {
  head: 'Chờ bạn duyệt', note: 'Phiếu được soạn tự động. Chưa đặt, chưa gửi gì cho đến khi bạn làm.', forOrder: 'Cho đơn {n}', only: 'chỉ họ còn hàng', enough: 'chỉ họ còn đủ', price: 'rẻ nhất trong {n} nơi', last: 'lần trước mua của họ', list: 'đứng đầu danh sách', one: '1 món', many: '{n} món', yes: 'Đặt hàng', no: 'Không', done: 'Đã đặt {n}. Phiếu đặt hàng vẫn cần gửi cho họ.', off: 'Đã bỏ {n}', back: 'Hoàn tác', paper: 'Phiếu đặt',
  turn: 'Soạn phiếu đặt trong đêm', why: 'Trước giờ mở cửa, mỗi nhà cung cấp có hàng sắp hết được soạn một phiếu nháp. Phiếu chờ duyệt, không tự gửi đi.', owner: 'Chủ cửa hàng có thể bật soạn phiếu trong đêm.',
})

export function Nights() {
  const box = useBox(), t = useT(), n = useN(), { toast } = useToast(); useAll('buy')
  const orders = useAll('order'), all = nightsFor(box); if (!all.length) return null
  const names = new Map(orders.map((one) => [one.id, [one.number, one.who].filter(Boolean).join(', ')]))
  const answer = (run: () => Wrong | undefined, title: string, id?: string) => { const wrong = run(); toast(wrong ? { type: 'error', title: wrongWords(t, wrong) } : { type: 'success', title, ...(id ? { action: { label: n.paper, onClick: () => go('print', 'buy', id) } } : {}) }) }
  return (
    <section className="bn-night" aria-labelledby="bn-head">
      <header><h3 id="bn-head">{n.head}</h3><p>{n.note}</p></header>
      <ul>{all.map((buy) => { const worth = worthOfNight(box, buy), many = buy.lines.length; return (
        <li key={buy.id}>
          <a href={to('buying', buy.id)}><b>{buy.who}</b><small>{buy.lines.slice(0, 3).map((line) => `${line.count} × ${line.words}`).join(', ')}{many > 3 ? ' …' : ''}</small>{buy.sells ? <small className="bn-why">{[names.get(buy.order ?? '') ?? buy.sells.sale ? fill(n.forOrder, { n: (names.get(buy.order ?? '') ?? buy.sells.sale)! }) : '', fill(n[buy.sells.by], { n: buy.sells.of })].filter(Boolean).join(' · ')}</small> : null}</a>
          <span className="bn-sum">{worth === undefined ? null : <b>{minor(worth, buy.currency)}</b>}<small>{many === 1 ? n.one : fill(n.many, { n: many })}</small></span>
          <span className="bn-do"><Button size="sm" variant="outline" onClick={() => answer(() => yesNight(box, buy.id), fill(n.done, { n: buy.number }), buy.id)}>{n.yes}</Button><Button size="sm" variant="ghost" onClick={() => answer(() => noNight(box, buy.id), fill(n.off, { n: buy.number }))}>{n.no}</Button></span>
        </li>
      ) })}</ul>
    </section>
  )
}
/** The switch: only an owner turns it, and it is their name the drafts are written in. */
export function NightSwitch() {
  const box = useBox(), house = useHouse(), n = useN()
  if (!isOwner(box.one('person', box.me))) return house.nightBuys ? null : <p className="bn-only">{n.owner}</p>
  return <label className="bn-turn"><Moon aria-hidden="true" /><span><b>{n.turn}</b><small>{n.why}</small></span><Switch hideLabel label={n.turn} checked={!!house.nightBuys} onCheckedChange={(on) => box.patch('house', 'house', { nightBuys: on ? { by: box.me } : undefined })} /></label>
}
