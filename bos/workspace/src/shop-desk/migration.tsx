import { useState } from 'react'
import { Button, Dialog, DialogContent, DialogTitle, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useMe } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import { words } from '../base/words.ts'
import { exportMoves, foundIn, moveShop, oldHoldings, oldUrls, type Redirect } from '../shop/found.ts'
import type { Tab } from './desk.tsx'
import { Part } from './parts.tsx'

const useLabels = words({
  title: 'Move an old shop', open: 'Review addresses', intro: 'Upload the old sitemap and optionally the number of products by type and brand. Files stay in this browser.',
  urls: 'Old addresses (XML sitemap or JSON)', data: 'Products and collections (optional JSON)', bad: 'Check the sitemap and counts. Use files up to 10 MB each.',
  from: 'Old path', to: 'New page', rule: 'Reason', confidence: 'Confidence', high: 'High', medium: 'Medium', low: 'Low',
  type: 'Leading type', group: 'Leading group', brand: 'Brand', vendor: 'Supplier brand', product: 'Product', directory: 'All brands', shelf: 'Category',
  both: 'Category and brand', page: 'Page', near: 'Similar name', all: 'All products', search: 'Search',
  empty: 'All these addresses already work.', review: 'Preview', apply: 'Replace redirects', undo: 'Undo', clear: 'Remove redirects', done: 'Redirects updated',
  live: 'Active redirects', more: 'Show more', warning: 'Review low confidence matches. Replacing the list affects this shop immediately. Browsers can remember permanent redirects.',
}, {
  title: 'Chuyển cửa hàng cũ', open: 'Xem địa chỉ', intro: 'Tải sơ đồ trang cũ và số lượng sản phẩm theo loại và thương hiệu nếu có. Tệp chỉ ở trong trình duyệt này.',
  urls: 'Địa chỉ cũ (sơ đồ XML hoặc JSON)', data: 'Sản phẩm và danh mục (JSON tùy chọn)', bad: 'Kiểm tra sơ đồ và số lượng. Mỗi tệp tối đa 10 MB.',
  from: 'Địa chỉ cũ', to: 'Trang mới', rule: 'Lý do', confidence: 'Độ tin cậy', high: 'Cao', medium: 'Vừa', low: 'Thấp',
  type: 'Loại chính', group: 'Nhóm chính', brand: 'Thương hiệu', vendor: 'Thương hiệu từ nhà cung cấp', product: 'Sản phẩm', directory: 'Các thương hiệu', shelf: 'Danh mục',
  both: 'Danh mục và thương hiệu', page: 'Trang', near: 'Tên tương tự', all: 'Tất cả sản phẩm', search: 'Tìm kiếm',
  empty: 'Các địa chỉ này vẫn hoạt động.', review: 'Xem trước', apply: 'Thay chuyển hướng', undo: 'Hoàn tác', clear: 'Bỏ chuyển hướng', done: 'Đã cập nhật chuyển hướng',
  live: 'Địa chỉ đang chuyển hướng', more: 'Xem thêm', warning: 'Kiểm tra các kết quả có độ tin cậy thấp. Danh sách mới có hiệu lực ngay. Trình duyệt có thể nhớ chuyển hướng vĩnh viễn.',
})
function sitemap(text: string) {
  if (!text.trimStart().startsWith('<')) return oldUrls(JSON.parse(text))
  if (/<!DOCTYPE/i.test(text)) throw new Error('xml')
  const xml = new DOMParser().parseFromString(text, 'application/xml')
  if (xml.querySelector('parsererror') || xml.documentElement.localName !== 'urlset') throw new Error('xml')
  return oldUrls([...xml.getElementsByTagNameNS('*', 'url')].map(node => node.getElementsByTagNameNS('*', 'loc')[0]?.textContent))
}
function download(rows: Redirect[], caddy: boolean) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([exportMoves(rows, caddy)], { type: 'text/plain' }))
  link.download = caddy ? '_redirects.caddy' : '_redirects'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
export function Migration(tab: Tab) {
  const me = useMe(), t = useLabels(), [open, show] = useState(false)
  if (!isOwner(me)) return null
  return <Part title={t.title}>
    <Button data-move-shop="" size="sm" variant="outline" onClick={() => show(true)}>{t.open}</Button>
    <Dialog open={open} onOpenChange={show}><DialogContent className="ws-shopd-move">
      <DialogTitle>{t.title}</DialogTitle>
      {open && <Preview {...tab} close={() => show(false)} />}
    </DialogContent></Dialog>
  </Part>
}
function Preview({ goods, site, set, close }: Tab & { close: () => void }) {
  const box = useBox(), t = useLabels(), { toast } = useToast()
  useAll('leaf'); useAll('doc')
  const [input, read] = useState<{ urls: ReturnType<typeof oldUrls>; counts: ReturnType<typeof oldHoldings> }>()
  const [bad, fail] = useState(false), [busy, wait] = useState(false), [n, show] = useState(50)
  const rows = input && moveShop(goods, foundIn(box, goods).leaves, input.urls, input.counts)
  const active = Object.keys(site.shop?.redirects ?? {}).length
  async function preview(data: FormData) {
    wait(true); fail(false); read(undefined)
    try {
      const urls = data.get('urls'), counts = data.get('counts')
      if (!(urls instanceof File) || !(counts instanceof File) || Math.max(urls.size, counts.size) > 10 * 1024 * 1024) throw new Error('file')
      read({ urls: sitemap(await urls.text()), counts: counts.size ? oldHoldings(JSON.parse(await counts.text())) : {} })
    } catch { fail(true) } finally { wait(false) }
  }
  const apply = (redirects?: Record<string, string>) => {
    const previous = site.shop?.redirects
    set({ redirects }); close()
    toast({ type: 'success', title: t.done, action: { label: t.undo, onClick: () => set({ redirects: previous }) } })
  }
  return <>
    <p>{t.intro}</p>
    <form onSubmit={e => { e.preventDefault(); void preview(new FormData(e.currentTarget)) }} onChange={() => { read(undefined); fail(false) }}>
      <label>{t.urls}<input name="urls" type="file" required disabled={busy} accept=".xml,.json" /></label>
      <label>{t.data}<input name="counts" type="file" disabled={busy} accept=".json" /></label>
      <Button type="submit" size="sm" disabled={busy}>{t.review}</Button>
    </form>
    {bad && <p role="alert">{t.bad}</p>}
    {rows && (rows.length ? <>
      <div className="ws-shopd-routes">
        <table><thead><tr><th>{t.from}</th><th>{t.to}</th><th>{t.rule}</th><th>{t.confidence}</th></tr></thead>
          <tbody>{rows.slice(0, n).map(row => <tr key={row.from}><td>{row.from}</td><td>{row.to}</td><td>{t[row.rule]}</td><td>{t[row.confidence]}</td></tr>)}</tbody></table>
        {rows.length > n && <Button variant="outline" size="sm" onClick={() => show(n + 50)}>{t.more}</Button>}
      </div>
      <p>{t.warning}</p>
      <div className="ws-shopd-actions">
        {[false, true].map(caddy => <Button variant="outline" key={String(caddy)} size="sm" onClick={() => download(rows, caddy)}>{caddy ? '_redirects.caddy' : '_redirects'}</Button>)}
        <Button size="sm" onClick={() => apply(Object.fromEntries(rows.map(row => [row.from, row.to])))}>{t.apply} ({rows.length})</Button>
      </div>
    </> : <p>{t.empty}</p>)}
    {!!active && <div className="ws-shopd-actions">{t.live} ({active})<Button variant="outline" size="sm" onClick={() => apply()}>{t.clear}</Button></div>}
  </>
}
