// origin: siso build. Settings: what is the same on every paper of the business, with a true paper beside it that changes as it is written.
import { useMemo } from 'react'
import { BusinessTax } from './business-tax.tsx'
import { useBox, useHouse } from '../base/box.ts'
import type { Bill, House } from '../base/model.ts'
import { to, words } from '../base/words.ts'
import { dayKey } from '../fields/values.ts'
import { inkOf, paperOf } from './papers.ts'
import { canonical } from './sheet.ts'
import { Pages } from './sheet.tsx'
import { useShown } from './use-print.ts'
import './print.css'

const useT = words(
  { line: 'It stands on every invoice, quote, order, delivery note, receipt and page you print or send.', logo: 'Name and logo', change: 'Change them', address: 'Address, phone, email', foot: 'At the foot of each page', footHint: 'Bank, account number, opening hours', ink: 'Colour', look: 'As the look', size: 'Paper', who: 'Alma Berg', where: '4 Harbour Street', one: 'What somebody bought', two: 'And something else', sample: 'This is how it looks' },
  { line: 'Có trên mọi hoá đơn, báo giá, đơn hàng, phiếu giao, biên nhận và trang bạn in hoặc gửi.', logo: 'Tên và logo', change: 'Thay đổi', address: 'Địa chỉ, điện thoại, email', foot: 'Ở cuối mỗi trang', footHint: 'Ngân hàng, số tài khoản, giờ mở cửa', ink: 'Màu', look: 'Theo giao diện', size: 'Khổ giấy', who: 'Lê Minh Anh', where: '12 Lý Thường Kiệt', one: 'Món khách đã mua', two: 'Và một món nữa', sample: 'Sẽ trông như thế này' },
)
export default function Letterhead() {
  const box = useBox(), t = useT(), house = useHouse(), { paper = {} } = house
  const set = (part: NonNullable<House['paper']>) => { const all = Object.fromEntries(Object.entries({ ...paper, ...part }).filter(([, one]) => one)); box.patch('house', 'house', { paper: Object.keys(all).length ? all : undefined }) }
  const sheet = useMemo(() => {
    const today = Date.now(), fine = /^(VND|JPY|KRW)$/.test(house.currency) ? 10_000 : 1, sample: Bill = { id: 'sample', way: 'in', number: `${new Date().getFullYear()}-0042`, who: t.who, address: t.where, lines: [{ id: '1', words: t.one, count: 2, price: 4_500 * fine }, { id: '2', words: t.two, count: 1, price: 12_000 * fine }], tax: '10', currency: house.currency, sent: dayKey(today), due: dayKey(today + 14 * 86_400_000), state: 'sent', by: box.me, at: today }
    return paperOf({ one: (kind: string, id: string) => (kind === 'house' ? house : id === 'sample' ? sample : undefined), all: () => [] } as unknown as typeof box, { of: 'bill', id: 'sample', kind: 'invoice' })
  }, [house, t, box.me]), shown = useShown(sheet ? canonical(sheet) : '', async () => { const { preview } = await import('./here.ts'); return sheet ? [await preview(box, sheet)] : [] })
  const lines = (value: string | undefined, label: string, hint: string, rows: number, keep: (value: string | undefined) => void) => <label>{label}<textarea key={value ?? ''} className="ws-box" rows={rows} defaultValue={value ?? ''} placeholder={hint} onBlur={(event) => { const next = event.target.value.trim() || undefined; if (next !== value) keep(next) }} /></label>
  return (
    <div className="ws-print-head">
      <div>
        <p>{t.line}</p>
        <p><b>{t.logo}</b><a className="ws-quiet" href={to('settings', 'look')}>{t.change}</a></p>
        {lines(house.head, t.address, `${t.where}\n+1 555 0100`, 4, (head) => box.patch('house', 'house', { head }))}
        {box.pack?.taxLookup && <BusinessTax value={paper.tax} lookup={box.source.pack?.taxLookup ?? box.localPack?.taxLookup?.lookup} save={tax => set({ tax })} />}
        {lines(paper.foot, t.foot, t.footHint, 2, (foot) => set({ foot }))}
        <div><b>{t.ink}</b><span><input type="color" aria-label={t.ink} value={paper.ink ?? inkOf(house)} onChange={(event) => set({ ink: event.target.value })} />{paper.ink ? <button type="button" className="ws-quiet" onClick={() => set({ ink: undefined })}>{t.look}</button> : null}</span></div>
        <div><b>{t.size}</b><div className="ws-two" role="group" aria-label={t.size}>{(['A4', 'A5', '80mm', 'Letter'] as const).map((one) => <button key={one} type="button" aria-pressed={(paper.size ?? 'A4') === one} onClick={() => set({ size: one })}>{one === 'Letter' ? 'US Letter' : one}</button>)}</div></div>
      </div>
      <figure aria-label={t.sample}>{shown ? <Pages pages={shown.pages.slice(0, 1)} urls={shown.urls} name={t.sample} /> : <div className="ws-print-pages" aria-busy="true"><i /></div>}</figure>
    </div>
  )
}
