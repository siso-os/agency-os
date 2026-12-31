// origin: a partner's 6-shelf missing-pictures matrix, drawn for both shops and agencies.
// Shows per product or per client job which needed pictures exist on each shelf and which are missing, with safe external link entry.
import { useMemo, useState } from 'react'
import { Link2 } from 'lucide-react'
import { Button, DateBox, Field, Input, SearchInput, SegmentedControl, Select, StatusBadge, useToast } from '@siso-blocks/bos/ui'
import { Drawer } from '@siso-blocks/bos/desk'
import { useAll, useBox } from '../base/box.ts'
import type { MediaScope, MediaShelf } from './kinds.ts'
import { Nothing } from '../base/nothing.tsx'
import { Bar } from '../base/page-bar.tsx'
import { words } from '../base/words.ts'
import {
  MEDIA_SCOPES, MEDIA_SHELVES, addMediaLink, jobShelfMatrix, productShelfMatrix,
} from './shelves.ts'
import './files.css'

const useT = words(
  {
    title: 'Missing pictures & shelves', back: 'Files', addLink: 'Add link', more: 'More', close: 'Close', cancel: 'Cancel', save: 'Save link',
    products: 'Products', jobs: 'Client jobs', onlyMissing: 'Missing only', allRows: 'All', search: 'Search name, SKU or brand',
    noneProducts: 'Every product has its needed pictures.', noneJobs: 'Every client job has its needed pictures.',
    noneAny: 'Nothing matches these filters.', missing: 'Missing', complete: 'Complete', item: 'Item',
    sh_product_originals: 'Originals', sh_shoot_raw: 'Shoot raw', sh_shoot_final: 'Shoot final',
    sh_final_posts: 'Published', sh_brand_assets: 'Brand assets', sh_brand_certs: 'Certificates',
    sc_product: 'Product', sc_multi_product: 'Multi-product', sc_brand: 'Brand', sc_ad: 'Ad', sc_customer_feedback: 'Customer feedback', sc_category: 'Category',
    fName: 'Title', fUrl: 'Link (https://…)', fShelf: 'Shelf', fScope: 'Purpose', fChannel: 'Channel (for Published)', fDate: 'Posted date', fBrand: 'Brand (for Brand shelves)', fCampaign: 'Campaign (for Ads)',
    saved: 'Link saved', e_invalid_url: 'Use a valid http:// or https:// link without hidden characters.', e_final_posts_meta: 'Published posts need a channel and valid date.', e_brand_required: 'Brand shelves need a brand name.', e_campaign_required: 'Ad assets need a campaign name.', e_other: 'Check the fields and try again.',
  },
  {
    title: 'Ảnh còn thiếu & kệ media', back: 'Tệp', addLink: 'Thêm liên kết', more: 'Thêm', close: 'Đóng', cancel: 'Huỷ', save: 'Lưu liên kết',
    products: 'Sản phẩm', jobs: 'Việc khách hàng', onlyMissing: 'Chỉ mục thiếu', allRows: 'Tất cả', search: 'Tìm tên, mã hoặc thương hiệu',
    noneProducts: 'Sản phẩm nào cũng đã đủ ảnh cần thiết.', noneJobs: 'Công việc nào cũng đã đủ ảnh cần thiết.',
    noneAny: 'Không có mục nào khớp bộ lọc.', missing: 'Thiếu', complete: 'Đủ', item: 'Mục',
    sh_product_originals: 'Ảnh gốc', sh_shoot_raw: 'Chụp thô', sh_shoot_final: 'Đã dựng',
    sh_final_posts: 'Bài đã đăng', sh_brand_assets: 'Tài sản hãng', sh_brand_certs: 'Chứng nhận',
    sc_product: 'Sản phẩm', sc_multi_product: 'Nhiều SP', sc_brand: 'Thương hiệu', sc_ad: 'Quảng cáo', sc_customer_feedback: 'Phản hồi khách', sc_category: 'Danh mục',
    fName: 'Tiêu đề', fUrl: 'Liên kết (https://…)', fShelf: 'Kệ', fScope: 'Phạm vi', fChannel: 'Kênh (cho Bài đã đăng)', fDate: 'Ngày đăng', fBrand: 'Thương hiệu', fCampaign: 'Chiến dịch (cho Quảng cáo)',
    saved: 'Đã lưu liên kết', e_invalid_url: 'Chỉ dùng đường dẫn http:// hoặc https:// hợp lệ, không chứa ký tự ẩn.', e_final_posts_meta: 'Bài đã đăng cần tên kênh và ngày hợp lệ.', e_brand_required: 'Kệ thương hiệu cần tên thương hiệu.', e_campaign_required: 'Tài sản quảng cáo cần tên chiến dịch.', e_other: 'Kiểm tra lại các mục vừa nhập.',
  },
)

export default function TrackerView() {
  const box = useBox(), t = useT()
  const files = useAll('file'), rows = useAll('row'), clips = useAll('clip'), consents = useAll('consent')
  const [mode, setMode] = useState<'products' | 'jobs'>('products')
  const [onlyMissing, setOnlyMissing] = useState(true)
  const [missingShelf, setMissingShelf] = useState<MediaShelf | ''>('')
  const [query, setQuery] = useState('')
  const [adding, setAdding] = useState(false)

  const productRows = useMemo(
    () => productShelfMatrix(box, { onlyMissing, missingShelf: missingShelf || undefined, query }),
    [box, files, rows, consents, onlyMissing, missingShelf, query],
  )
  const jobRows = useMemo(
    () => jobShelfMatrix(box, { onlyMissing, missingShelf: missingShelf || undefined, query }),
    [box, files, clips, consents, onlyMissing, missingShelf, query],
  )
  const items = mode === 'products' ? productRows : jobRows

  return (
    <div className="ws-sheet ws-files ws-tracker">
      <Bar title={t.title} say={t.more} back={{ at: ['files'], label: t.back }} act={{ label: t.addLink, icon: <Link2 aria-hidden="true" />, run: () => setAdding(true) }} />
      <div className="ws-tracker-tools">
        <SegmentedControl
          label={t.title}
          value={mode}
          onValueChange={(v) => setMode(v as 'products' | 'jobs')}
          options={[{ value: 'products', label: t.products }, { value: 'jobs', label: t.jobs }]}
        />
        <SegmentedControl
          label={t.onlyMissing}
          value={onlyMissing ? 'missing' : 'all'}
          onValueChange={(v) => setOnlyMissing(v === 'missing')}
          options={[{ value: 'missing', label: t.onlyMissing }, { value: 'all', label: t.allRows }]}
        />
        <SearchInput label={t.search} placeholder={t.search} value={query} onValueChange={setQuery} />
      </div>
      <div className="ws-tracker-shelves" role="group" aria-label={t.fShelf}>
        <button type="button" aria-pressed={!missingShelf} onClick={() => setMissingShelf('')}>{t.allRows}</button>
        {MEDIA_SHELVES.map((s) => (
          <button key={s} type="button" aria-pressed={missingShelf === s} onClick={() => setMissingShelf(missingShelf === s ? '' : s)}>
            {t[`sh_${s}`]}
          </button>
        ))}
      </div>

      {!items.length ? (
        <Nothing scene="all-done" under title={query || missingShelf ? t.noneAny : mode === 'products' ? t.noneProducts : t.noneJobs} />
      ) : (
        <div className="ws-tracker-wrap">
          <table className="ws-tracker-table">
            <thead>
              <tr>
                <th>{t.item}</th>
                {MEDIA_SHELVES.map((s) => <th key={s}>{t[`sh_${s}`]}</th>)}
              </tr>
            </thead>
            <tbody>
              {items.map((row) => {
                const label = 'name' in row ? row.name : row.title
                const sub = 'brand' in row ? [row.code, row.brand].filter(Boolean).join(' · ') : row.client
                return (
                  <tr key={row.id}>
                    <td>
                      <div className="ws-tracker-item">
                        <b>{label}</b>
                        {sub ? <small>{sub}</small> : null}
                      </div>
                    </td>
                    {MEDIA_SHELVES.map((s) => {
                      const n = row.counts[s]
                      const isMiss = row.missing.includes(s)
                      return (
                        <td key={s} data-label={t[`sh_${s}`]}>
                          {n > 0
                            ? <StatusBadge tone="ok">{n}</StatusBadge>
                            : isMiss
                              ? <StatusBadge tone="crit">{t.missing}</StatusBadge>
                              : <span className="ws-tracker-zero">0</span>}
                        </td>
                      )
                    })}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <Drawer open={adding} onClose={() => setAdding(false)} title={t.addLink} closeLabel={t.close}>
        {adding ? <LinkForm onDone={() => setAdding(false)} /> : null}
      </Drawer>
    </div>
  )
}

function LinkForm({ onDone }: { onDone: () => void }) {
  const box = useBox(), t = useT(), { toast } = useToast()
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  const [shelf, setShelf] = useState<MediaShelf>('final_posts')
  const [scope, setScope] = useState<MediaScope>('product')
  const [channel, setChannel] = useState('')
  const [postedOn, setPostedOn] = useState('')
  const [brand, setBrand] = useState('')
  const [campaign, setCampaign] = useState('')
  const [err, setErr] = useState('')

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const res = addMediaLink(box, { name, url, shelf, scope, channel, postedOn, brand, campaign })
    if (!res.ok) {
      setErr(res.stop === 'invalid_url' ? t.e_invalid_url : res.stop === 'final_posts_meta' ? t.e_final_posts_meta : res.stop === 'brand_required' ? t.e_brand_required : res.stop === 'campaign_required' ? t.e_campaign_required : t.e_other)
      return
    }
    toast({ type: 'success', title: t.saved })
    onDone()
  }

  return (
    <form className="ws-consent-form" onSubmit={submit}>
      <Field label={t.fName}>{(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />}</Field>
      <Field label={t.fUrl}>{(p) => <Input {...p} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" maxLength={1000} />}</Field>
      <Field label={t.fShelf}>{(p) => (
        <Select {...p} className="ws-box" value={shelf} onChange={(e) => setShelf(e.target.value as MediaShelf)}>
          {MEDIA_SHELVES.map((s) => <option key={s} value={s}>{t[`sh_${s}`]}</option>)}
        </Select>
      )}</Field>
      <Field label={t.fScope}>{(p) => (
        <Select {...p} className="ws-box" value={scope} onChange={(e) => setScope(e.target.value as MediaScope)}>
          {MEDIA_SCOPES.map((s) => <option key={s} value={s}>{t[`sc_${s}`]}</option>)}
        </Select>
      )}</Field>
      {shelf === 'final_posts' ? <>
        <Field label={t.fChannel}>{(p) => <Input {...p} value={channel} onChange={(e) => setChannel(e.target.value)} maxLength={40} />}</Field>
        <Field label={t.fDate}>{(p) => <DateBox {...p} value={postedOn} onChange={(e) => setPostedOn(e.target.value)} />}</Field>
      </> : null}
      {shelf === 'brand_assets' || shelf === 'brand_certs' ? <Field label={t.fBrand}>{(p) => <Input {...p} value={brand} onChange={(e) => setBrand(e.target.value)} maxLength={80} />}</Field> : null}
      {scope === 'ad' ? <Field label={t.fCampaign}>{(p) => <Input {...p} value={campaign} onChange={(e) => setCampaign(e.target.value)} maxLength={80} />}</Field> : null}
      {err ? <p className="ws-consent-err" role="alert">{err}</p> : null}
      <div className="ws-consent-actions"><Button type="submit">{t.save}</Button><Button type="button" variant="outline" onClick={onDone}>{t.cancel}</Button></div>
    </form>
  )
}
