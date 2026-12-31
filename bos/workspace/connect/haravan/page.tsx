// origin: siso build. What stands between a Haravan shop and this house: since when its orders come in here, and what still has to be set.
import { ArrowRight, Copy, Settings } from 'lucide-react'
import { useToast } from '@siso-blocks/bos/ui'
import { isOwner } from '../../src/base/line.ts'
import { useBox } from '../../src/base/box.ts'
import { Head } from '../../src/base/parts.tsx'
import { to, when, words } from '../../src/base/words.ts'
import { useOwn } from '../../src/own/ask.ts'
import './page.css'

export interface HaravanStatus { ready: boolean; since: string | null; fetches: boolean; tells: boolean; path: string | null }

const useT = words(
  { title: 'Haravan', line: 'Orders of your Haravan shop come in here, once each, at the price they have here.', wait: 'Looking…', away: 'This could not be read. Try again in a moment.', owner: 'Ask an owner to connect Haravan.',
    orders: 'Orders', since: 'Taken when made after {when}', off: 'Not set up yet: no order comes in', noShop: 'Make a web shop first (Website). It may stay shut.', missed: 'Missed orders', fetches: 'Fetched every 5 minutes', noFetch: 'Not fetched: there is no access token', out: 'Stock and prices', tells: 'Can be told. You turn it on under the places that sell your goods.', noTell: 'Cannot be told: the access token or the place that counts the goods is missing', at: 'Address for its webhooks', copy: 'Copy the address', copied: 'Copied', notCopied: 'Not copied', keys: 'Set it up', stalls: 'Places that sell our goods' },
  { title: 'Haravan', line: 'Đơn của cửa hàng Haravan vào đây, mỗi đơn một lần, theo giá ở đây.', wait: 'Đang xem…', away: 'Chưa đọc được. Thử lại sau ít phút.', owner: 'Nhờ chủ doanh nghiệp kết nối Haravan.',
    orders: 'Đơn hàng', since: 'Nhận đơn đặt sau {when}', off: 'Chưa cài: chưa có đơn nào vào', noShop: 'Tạo cửa hàng web trước (mục Website). Có thể để đóng.', missed: 'Đơn bị lỡ', fetches: 'Lấy lại mỗi 5 phút', noFetch: 'Không lấy lại: chưa có mã truy cập', out: 'Tồn kho và giá', tells: 'Báo được. Bật ở mục nơi khác bán hàng của mình.', noTell: 'Chưa báo được: thiếu mã truy cập hoặc mã kho', at: 'Địa chỉ nhận webhook', copy: 'Chép địa chỉ', copied: 'Đã chép', notCopied: 'Chưa chép được', keys: 'Cài đặt', stalls: 'Nơi khác bán hàng của mình' },
)

export default function HaravanPage() {
  const t = useT(), { toast } = useToast(), box = useBox(), owner = isOwner(box.one('person', box.me)), { said, wrong } = useOwn<HaravanStatus>('haravan', '/status')
  const address = said?.path ? `${location.origin}${said.path}` : ''
  const copy = async () => { try { await navigator.clipboard.writeText(address); toast({ type: 'success', title: t.copied }) } catch { toast({ type: 'error', title: t.notCopied }) } }
  return (
    <div className="ws-sheet">
      <Head title={t.title} line={t.line} />
      {!owner ? <p>{t.owner}</p> : !said ? <p role="status">{wrong ? t.away : t.wait}</p> : <>
        <dl className="hrv-facts">
          <div><dt>{t.orders}</dt><dd>{!said.path ? t.noShop : said.ready && said.since ? t.since.replace('{when}', when(Date.parse(said.since))) : t.off}</dd></div>
          <div><dt>{t.missed}</dt><dd>{said.fetches ? t.fetches : t.noFetch}</dd></div>
          <div><dt>{t.out}</dt><dd>{said.tells ? t.tells : t.noTell}</dd></div>
          {address ? <div><dt>{t.at}</dt><dd><code>{address}</code></dd></div> : null}
        </dl>
        <p className="hrv-acts">
          <a className="ws-do" href={to('settings', 'services')}><Settings aria-hidden="true" />{t.keys}</a>
          {address ? <button type="button" className="ws-quiet" onClick={() => void copy()}><Copy aria-hidden="true" />{t.copy}</button> : null}
          <a className="ws-quiet" href={to('goods', 'stalls')}>{t.stalls}<ArrowRight aria-hidden="true" /></a>
        </p>
      </>}
    </div>
  )
}
