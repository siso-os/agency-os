// origin: siso build. What stands between a Haravan shop and this house: bulk product photo approval, and (for owners) connection status.
import { useState } from 'react'
import { ArrowRight, Copy, Settings } from 'lucide-react'
import { SegmentedControl, StateNotice, useToast } from '@siso-blocks/bos/ui'
import { useBox, useMe } from '../../src/base/box.ts'
import { isOwner } from '../../src/base/line.ts'
import { Head } from '../../src/base/parts.tsx'
import { to, when, words } from '../../src/base/words.ts'
import { useOwn } from '../../src/own/ask.ts'
import { canEditProductPhotos } from './photo-rights.ts'
import PhotosView from './photos-view.tsx'
import './page.css'

export interface HaravanStatus { ready: boolean; since: string | null; fetches: boolean; tells: boolean; path: string | null }

const useT = words(
  {
    title: 'Haravan',
    line: 'Orders of your Haravan shop come in here, once each, at the price they have here.',
    photosLine: 'Review product photos from Haravan and matched supplier files in bulk.',
    tabPhotos: 'Product photos',
    tabStatus: 'Connection',
    wait: 'Looking…',
    away: 'This could not be read. Try again in a moment.',
    denied: 'You do not have permission to edit product photos.',
    orders: 'Orders',
    since: 'Taken when made after {when}',
    off: 'Not set up yet: no order comes in',
    noShop: 'Make a web shop first (Website). It may stay shut.',
    missed: 'Missed orders',
    fetches: 'Fetched every 5 minutes',
    noFetch: 'Not fetched: there is no access token',
    out: 'Stock and prices',
    tells: 'Can be told. You turn it on under the places that sell your goods.',
    noTell: 'Cannot be told: the access token or the place that counts the goods is missing',
    at: 'Address for its webhooks',
    copy: 'Copy the address',
    copied: 'Copied',
    notCopied: 'Not copied',
    keys: 'Set it up',
    stalls: 'Places that sell our goods',
  },
  {
    title: 'Haravan',
    line: 'Đơn của cửa hàng Haravan vào đây, mỗi đơn một lần, theo giá ở đây.',
    photosLine: 'Duyệt hàng loạt ảnh sản phẩm từ Haravan và tệp nhà cung cấp.',
    tabPhotos: 'Ảnh chờ duyệt',
    tabStatus: 'Kết nối',
    wait: 'Đang xem…',
    away: 'Chưa đọc được. Thử lại sau ít phút.',
    denied: 'Bạn không có quyền sửa ảnh sản phẩm.',
    orders: 'Đơn hàng',
    since: 'Nhận đơn đặt sau {when}',
    off: 'Chưa cài: chưa có đơn nào vào',
    noShop: 'Tạo cửa hàng web trước (mục Website). Có thể để đóng.',
    missed: 'Đơn bị lỡ',
    fetches: 'Lấy lại mỗi 5 phút',
    noFetch: 'Không lấy lại: chưa có mã truy cập',
    out: 'Tồn kho và giá',
    tells: 'Báo được. Bật ở mục nơi khác bán hàng của mình.',
    noTell: 'Chưa báo được: thiếu mã truy cập hoặc mã kho',
    at: 'Địa chỉ nhận webhook',
    copy: 'Chép địa chỉ',
    copied: 'Đã chép',
    notCopied: 'Chưa chép được',
    keys: 'Cài đặt',
    stalls: 'Nơi khác bán hàng của mình',
  },
)

function StatusPanel({ t }: { t: ReturnType<typeof useT> }) {
  const { toast } = useToast()
  const { said, wrong } = useOwn<HaravanStatus>('haravan', '/status')
  const address = said?.path ? `${location.origin}${said.path}` : ''
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address)
      toast({ type: 'success', title: t.copied })
    } catch {
      toast({ type: 'error', title: t.notCopied })
    }
  }
  if (!said) return <p role="status">{wrong ? t.away : t.wait}</p>
  return (
    <>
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
    </>
  )
}

export default function HaravanPage({ path = [] }: { path?: string[] }) {
  const t = useT()
  const box = useBox()
  const me = useMe()
  const owner = isOwner(me)
  const canEdit = canEditProductPhotos(box, me)
  const [tab, setTab] = useState<'photos' | 'status'>(() => (path[0] === 'status' ? 'status' : 'photos'))

  if (!owner && !canEdit) {
    return (
      <div className="ws-sheet">
        <Head title={t.title} line={t.photosLine} />
        <StateNotice kind="empty" title={t.denied} />
      </div>
    )
  }

  const active = owner ? tab : 'photos'
  return (
    <div className="ws-sheet">
      <Head title={t.title} line={active === 'photos' ? t.photosLine : t.line} />
      {owner ? (
        <div className="hrv-tabs">
          <SegmentedControl
            label={t.title}
            value={active}
            onValueChange={(next) => setTab(next as 'photos' | 'status')}
            options={[
              { value: 'photos', label: t.tabPhotos },
              { value: 'status', label: t.tabStatus },
            ]}
          />
        </div>
      ) : null}
      {active === 'photos' ? <PhotosView /> : <StatusPanel t={t} />}
    </div>
  )
}
