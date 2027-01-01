// A live price test is a separate decision. It never enables the scheduled sender.
import { useState } from 'react'
import { Button, Switch } from '@siso-blocks/bos/ui'
import { PickOne } from '@siso-blocks/bos/desk'
import { words } from '../base/words.ts'
import { useAll, useMe } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import type { Stall } from '../base/model.ts'
import { minor } from '../money/sums.ts'

const useWords = words({
  source: 'Stock rules', standard: 'Use the channel holdback', shop: 'Shop', sourceHint: 'On matching shelves, use this shop’s quantities instead of the channel holdback. Requests to ask count as zero.',
  paused: 'Sending paused', live: 'Sending changes', pause: 'Pause sending', prices: 'Prices', stock: 'Stock',
  preview: 'Review changes', enable: 'Enable sending', changed: 'Changes', baseline: 'Starting values kept without sending',
  choose: 'One product to test', test: 'Send this price once', warning: 'This changes the live price. It cannot be undone here.',
  done: 'Price verified. Sending is still paused.', stale: 'The list changed or a send is in progress. Review again.',
  failed: 'Could not confirm the change. Check the other shop before trying again.', unknown: 'Unconfirmed', more: 'Show more',
  flowLine: 'Every web order lands as a waiting order; staff confirm, invoice, or cancel here, and the web shop follows once sending is enabled.',
}, {
  source: 'Quy tắc tồn kho', standard: 'Dùng mức giữ lại của kênh', shop: 'Cửa hàng', sourceHint: 'Với sản phẩm tương ứng, dùng số lượng của cửa hàng thay cho mức giữ lại của kênh. Hàng cần hỏi được tính là 0.',
  paused: 'Đã tạm dừng gửi', live: 'Đang gửi thay đổi', pause: 'Tạm dừng gửi', prices: 'Giá', stock: 'Tồn kho',
  preview: 'Xem thay đổi', enable: 'Bật gửi', changed: 'Thay đổi', baseline: 'Giá trị ban đầu được giữ lại, không gửi',
  choose: 'Chọn một sản phẩm để thử', test: 'Gửi giá này một lần', warning: 'Giá trên cửa hàng sẽ thay đổi. Không thể hoàn tác ở đây.',
  done: 'Đã xác nhận giá. Vẫn đang tạm dừng gửi.', stale: 'Danh sách đã đổi hoặc đang gửi. Vui lòng xem lại.',
  failed: 'Chưa xác nhận được. Hãy kiểm tra cửa hàng trước khi thử lại.', unknown: 'Chưa xác nhận', more: 'Xem thêm',
  flowLine: 'Mọi đơn web tự về thành đơn chờ xác nhận; nhân viên xác nhận, tạo hoá đơn hoặc huỷ ở đây, còn cửa hàng web đi theo khi bật gửi.',
})
type Value = { cents: number; n: number | null }
type Preview = { stamp: string; selective: boolean; baseline: number; currency: string
  changes: (Value & { code: string; was: Value & { is: string } })[]; offers: { code: string; cents: number }[] }

export function Channel({ stall }: { stall: Stall }) {
  const t = useWords(), owner = isOwner(useMe())
  const sources = useAll('site').filter(one => one.kind === 'shop' && one.shop?.availability)
  const [shop, choose] = useState(stall.sync?.shop ?? '')
  const [prices, price] = useState(stall.sync?.prices ?? true), [stock, count] = useState(stall.sync?.stock ?? true)
  const [preview, show] = useState<Preview>(), [code, pick] = useState(''), [busy, wait] = useState(false)
  const [message, say] = useState(''), [limit, more] = useState(20), [selective, allow] = useState(false)
  if (!owner || stall.way === 'feed') return null
  const money = (n: number) => minor(n, preview!.currency, undefined, true)
  const value = (v: Value) => [prices ? money(v.cents) : '', stock ? t.stock + ' ' + (v.n ?? '—') : ''].filter(Boolean).join(' · ')
  async function send(action: 'pause' | 'preview' | 'enable' | 'test') {
    wait(true); say('')
    try {
      const response = await fetch('/api/outways/review', { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action, id: stall.id, prices, stock, shop, stamp: preview?.stamp, code }) })
      show(undefined); pick('')
      if (!response.ok) { say(response.status === 409 ? t.stale : t.failed); return }
      if (action === 'preview') {
        const result: Preview = await response.json()
        show(result); allow(result.selective)
      }
      if (action === 'test') say(t.done)
    } catch { show(undefined); say(t.failed) } finally { wait(false) }
  }
  return <section className="gk-form" data-channel="">
    <p className="gd-quiet">{t.flowLine}</p>
    <strong>{stall.on ? t.live : t.paused}</strong>
    {stall.on ? <Button disabled={busy} onClick={() => void send('pause')}>{t.pause}</Button> : <>
      {selective && <>
        <Switch label={t.prices} checked={prices} disabled={busy || !stock} onCheckedChange={on => { price(on); show(undefined) }} />
        <Switch label={t.stock} checked={stock} disabled={busy || !prices} onCheckedChange={on => { count(on); show(undefined) }} />
      </>}
      {stock && (sources.length > 0 || !!shop) && <>
        <PickOne label={t.source} showLabel value={shop} empty={t.standard} onChange={value => { choose(value); show(undefined) }}
          options={sources.map(site => ({ value: site.id, label: site.shop?.name || site.shop?.slug || t.shop }))} />
        {shop && <small>{t.sourceHint}</small>}
      </>}
      <Button variant="outline" disabled={busy} onClick={() => void send('preview')}>{t.preview}</Button>
      {preview && <>
        <small>{t.baseline} · {preview.baseline}</small>
        <b>{t.changed} · {preview.changes.length}</b>
        <ul className="gk-see">{preview.changes.slice(0, limit).map(row => <li key={row.code}>
          <span>{row.code}<br />{row.was.is === 'sent' ? value(row.was) : t.unknown} → {value(row)}</span>
        </li>)}</ul>
        {preview.changes.length > limit && <Button variant="outline" onClick={() => more(limit + 20)}>{t.more}</Button>}
        <Button disabled={busy || preview.changes.length > limit} onClick={() => void send('enable')}>{t.enable}</Button>
        {preview.selective && prices && preview.offers.length > 0 && <>
          <PickOne label={t.choose} showLabel value={code} empty={t.choose} onChange={pick}
            options={preview.offers.map(row => ({ value: row.code, label: row.code + ' · ' + money(row.cents) }))} />
          {code && <><small>{t.warning}</small><Button variant="outline" disabled={busy} onClick={() => void send('test')}>{t.test}</Button></>}
        </>}
      </>}
    </>}
    {message && <span role="status">{message}</span>}
  </section>
}
