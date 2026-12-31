// origin: siso build. Bulk product photo approval screen for Haravan and matched supplier files.
import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, Check, ImageOff, RefreshCw, Undo2, X } from 'lucide-react'
import { Button, SearchInput, SegmentedControl, StateNotice, formatNumber, useToast } from '@siso-blocks/bos/ui'
import { useHouse } from '../../src/base/box.ts'
import { when, words } from '../../src/base/words.ts'
import { Wrong, useAskOwn } from '../../src/own/ask.ts'
import './photos.css'

interface PhotoFault {
  kind: string
  message: { en: string; vi: string }
  waitMs?: number
  status?: number
}

interface PhotoItem {
  id: string
  rowId: string
  productName: string
  sku: string
  source: 'haravan' | 'supplier'
  sourceLabel: string
  hasPhoto: boolean
  currentPhotoCount: number
  mime: string
  size: number
  position: number
  createdAt: number
  previewUrl: string
}

interface PhotoBatchSummary {
  id: string
  action: 'accept' | 'refuse'
  at: number
  count: number
}

interface PhotoSync {
  status: 'idle' | 'ok' | 'partial' | 'rate_limited' | 'unreachable' | 'unconfigured' | 'refused'
  lastReadAt?: number
  pagesRead: number
  nextPage: number
  truncated: boolean
  fault?: PhotoFault
}

interface PhotoListResponse {
  total: number
  totalAllPending: number
  missingPhotoCount: number
  haravanCount: number
  supplierCount: number
  page: number
  limit: number
  canSeeSuppliers: boolean
  items: PhotoItem[]
  batches: PhotoBatchSummary[]
  sync: PhotoSync
}

interface ReadResponse {
  status: PhotoSync['status']
  added: number
  skippedExisting: number
  skippedDuplicate: number
  totalPending: number
  busy?: boolean
  fault?: PhotoFault
  sync: PhotoSync
}

interface AcceptResponse {
  batchId: string | null
  accepted: number
  skipped: number
  failed: number
  errors: { id: string; sku: string; message: string }[]
}

interface RefuseResponse {
  batchId: string | null
  refused: number
}

interface UndoResponse {
  batchId: string | null
  undone: number
}

type SourceFilter = 'all' | 'haravan' | 'supplier'

const useT = words(
  {
    pending: 'waiting',
    missingStat: 'no photo yet',
    read: 'Read from Haravan',
    resume: 'Continue reading',
    reading: 'Reading…',
    retry: 'Try again',
    search: 'Product, SKU or source',
    allSources: 'All',
    haravan: 'Haravan',
    supplier: 'Suppliers',
    selectPage: 'Select page',
    selected: 'selected',
    acceptSelected: 'Accept ({n})',
    refuseSelected: 'Refuse ({n})',
    acceptAll: 'Accept all ({n})',
    refuseAll: 'Refuse all ({n})',
    acceptOne: 'Accept',
    refuseOne: 'Refuse',
    noPhoto: 'No photo',
    hasPhoto: 'Has photo',
    undo: 'Undo batch',
    undoShort: 'Undo',
    batchAccept: 'Accepted {n}',
    batchRefuse: 'Refused {n}',
    loading: 'Loading photos…',
    denied: 'You do not have permission to edit product photos.',
    loadFail: 'Could not load the photo queue. Try again in a moment.',
    emptyTitle: 'No photos waiting',
    emptyWhy: 'Read photos from your connected Haravan shop to review them here.',
    noMatch: 'No photos match this filter.',
    showAll: 'Show all',
    prev: 'Previous',
    next: 'Next',
    pageOf: 'Page {page} / {pages}',
    readDone: 'Added {n} new photo(s)',
    readNone: 'No new photos found',
    readBusy: 'Already reading from Haravan…',
    readFail: 'Could not reach the shop right now. Existing photos are kept.',
    acceptedToast: 'Accepted {n} photo(s)',
    acceptedPartial: 'Accepted {a}, {f} failed',
    acceptedNone: 'No new photo needed to be added',
    refusedToast: 'Refused {n} photo(s)',
    undoneToast: 'Undid {n} photo(s)',
    actionFail: 'Could not finish that action. Try again.',
    pickLabel: 'Select photo for {name}',
  },
  {
    pending: 'ảnh chờ duyệt',
    missingStat: 'chưa có ảnh',
    read: 'Đọc ảnh từ Haravan',
    resume: 'Tiếp tục đọc',
    reading: 'Đang đọc…',
    retry: 'Thử lại',
    search: 'Tìm sản phẩm, SKU hoặc nguồn',
    allSources: 'Tất cả',
    haravan: 'Haravan',
    supplier: 'NCC',
    selectPage: 'Chọn trang này',
    selected: 'đã chọn',
    acceptSelected: 'Duyệt đã chọn ({n})',
    refuseSelected: 'Từ chối đã chọn ({n})',
    acceptAll: 'Duyệt tất cả ({n})',
    refuseAll: 'Từ chối tất cả ({n})',
    acceptOne: 'Duyệt',
    refuseOne: 'Từ chối',
    noPhoto: 'Chưa có ảnh',
    hasPhoto: 'Đã có ảnh',
    undo: 'Hoàn tác lô',
    undoShort: 'Hoàn tác',
    batchAccept: 'Đã duyệt {n} ảnh',
    batchRefuse: 'Đã từ chối {n} ảnh',
    loading: 'Đang tải danh sách ảnh…',
    denied: 'Bạn không có quyền sửa ảnh sản phẩm.',
    loadFail: 'Chưa tải được danh sách ảnh. Thử lại sau ít phút.',
    emptyTitle: 'Không có ảnh chờ duyệt',
    emptyWhy: 'Bấm "Đọc ảnh từ Haravan" để tải ảnh từ cửa hàng và duyệt tại đây.',
    noMatch: 'Không có ảnh nào khớp bộ lọc.',
    showAll: 'Xem tất cả',
    prev: 'Trang trước',
    next: 'Trang sau',
    pageOf: 'Trang {page} / {pages}',
    readDone: 'Đã thêm {n} ảnh mới',
    readNone: 'Không có ảnh mới nào',
    readBusy: 'Đang đọc ảnh từ Haravan…',
    readFail: 'Chưa kết nối được cửa hàng. Ảnh đã đọc vẫn được giữ nguyên.',
    acceptedToast: 'Đã duyệt {n} ảnh',
    acceptedPartial: 'Đã duyệt {a} ảnh, {f} ảnh lỗi',
    acceptedNone: 'Các ảnh này đã có sẵn trên sản phẩm',
    refusedToast: 'Đã từ chối {n} ảnh',
    undoneToast: 'Đã hoàn tác {n} ảnh',
    actionFail: 'Chưa thực hiện được. Vui lòng thử lại.',
    pickLabel: 'Chọn ảnh của {name}',
  },
)

const fmt = (template: string, values: Record<string, string | number>) =>
  Object.entries(values).reduce((out, [key, value]) => out.replaceAll(`{${key}}`, String(value)), template)

function Thumb({ src, alt, soon }: { src: string; alt: string; soon: boolean }) {
  const [broken, setBroken] = useState(false)
  if (broken) {
    return (
      <span className="hrv-ph-thumb" aria-hidden="true">
        <ImageOff size={22} />
      </span>
    )
  }
  return (
    <span className="hrv-ph-thumb">
      <img
        src={src}
        alt={alt}
        loading={soon ? 'eager' : 'lazy'}
        decoding="async"
        onError={() => setBroken(true)}
      />
    </span>
  )
}

export default function PhotosView() {
  const t = useT()
  const { lang } = useHouse()
  const ask = useAskOwn('haravan')
  const { toast } = useToast()

  const [data, setData] = useState<PhotoListResponse>()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<Wrong | null>(null)
  const [reading, setReading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [q, setQ] = useState('')
  const [source, setSource] = useState<SourceFilter>('all')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())

  const load = useCallback(async (opts?: { q?: string; source?: SourceFilter; page?: number }) => {
    const query = opts?.q ?? q
    const src = opts?.source ?? source
    const pg = opts?.page ?? page
    const params = new URLSearchParams({ page: String(pg), limit: '50' })
    if (query.trim()) params.set('q', query.trim())
    if (src !== 'all') params.set('source', src)
    try {
      const next = await ask<PhotoListResponse>(`/photos?${params.toString()}`)
      setData(next)
      setError(null)
    } catch (err) {
      setError(err instanceof Wrong ? err : new Wrong(0, ''))
    } finally {
      setLoading(false)
    }
  }, [ask, page, q, source])

  useEffect(() => {
    void load()
  }, [load])

  const faultText = (fault: PhotoFault | undefined) => {
    if (!fault) return ''
    return lang === 'vi' ? fault.message.vi : fault.message.en
  }

  const canResume = Boolean(
    data?.sync &&
      (data.sync.status === 'partial' || data.sync.status === 'rate_limited' || data.sync.status === 'unreachable') &&
      (data.sync.nextPage > 1 || data.sync.truncated),
  )

  const handleRead = async (resume: boolean) => {
    setReading(true)
    try {
      const res = await ask<ReadResponse>('/photos/read', resume ? { resume: true } : {})
      if (res.busy) {
        toast({ type: 'info', title: t.readBusy })
      } else if (res.fault && res.added === 0) {
        toast({ type: 'info', title: faultText(res.fault) })
      } else if (res.added > 0) {
        toast({ type: 'success', title: fmt(t.readDone, { n: formatNumber(res.added) }) })
      } else {
        toast({ type: 'info', title: t.readNone })
      }
      setPage(1)
      await load({ page: 1 })
    } catch (err) {
      toast({ type: 'error', title: err instanceof Wrong && err.message ? err.message : t.readFail })
    } finally {
      setReading(false)
    }
  }

  const handleUndo = async (batchId?: string) => {
    setBusy(true)
    try {
      const res = await ask<UndoResponse>('/photos/undo', batchId ? { batchId } : {})
      toast({ type: 'success', title: fmt(t.undoneToast, { n: formatNumber(res.undone) }) })
      setSelected(new Set())
      await load()
    } catch (err) {
      toast({ type: 'error', title: err instanceof Wrong && err.message ? err.message : t.actionFail })
    } finally {
      setBusy(false)
    }
  }

  const handleAccept = async (payload: { ids?: string[]; all?: true }) => {
    setBusy(true)
    try {
      const body = payload.all
        ? { all: true, ...(q.trim() ? { q: q.trim() } : {}), ...(source !== 'all' ? { source } : {}) }
        : { ids: payload.ids ?? [] }
      const res = await ask<AcceptResponse>('/photos/accept', body)
      const batchId = res.batchId
      const undoAction = batchId ? { label: t.undoShort, onClick: () => void handleUndo(batchId) } : undefined
      if (res.failed > 0) {
        toast({
          type: 'info',
          title: fmt(t.acceptedPartial, { a: formatNumber(res.accepted), f: formatNumber(res.failed) }),
          ...(undoAction ? { action: undoAction } : {}),
        })
      } else if (res.accepted > 0) {
        toast({
          type: 'success',
          title: fmt(t.acceptedToast, { n: formatNumber(res.accepted) }),
          ...(undoAction ? { action: undoAction } : {}),
        })
      } else {
        toast({ type: 'info', title: t.acceptedNone })
      }
      setSelected(new Set())
      await load()
    } catch (err) {
      toast({ type: 'error', title: err instanceof Wrong && err.message ? err.message : t.actionFail })
    } finally {
      setBusy(false)
    }
  }

  const handleRefuse = async (payload: { ids?: string[]; all?: true }) => {
    setBusy(true)
    try {
      const body = payload.all
        ? { all: true, ...(q.trim() ? { q: q.trim() } : {}), ...(source !== 'all' ? { source } : {}) }
        : { ids: payload.ids ?? [] }
      const res = await ask<RefuseResponse>('/photos/refuse', body)
      const batchId = res.batchId
      const undoAction = batchId ? { label: t.undoShort, onClick: () => void handleUndo(batchId) } : undefined
      toast({
        type: 'info',
        title: fmt(t.refusedToast, { n: formatNumber(res.refused) }),
        ...(undoAction ? { action: undoAction } : {}),
      })
      setSelected(new Set())
      await load()
    } catch (err) {
      toast({ type: 'error', title: err instanceof Wrong && err.message ? err.message : t.actionFail })
    } finally {
      setBusy(false)
    }
  }

  if (loading && !data) return <p role="status">{t.loading}</p>
  if (error?.status === 403) return <StateNotice kind="empty" title={t.denied} />
  if (error && !data) {
    return (
      <StateNotice
        kind="error"
        title={t.loadFail}
        action={<Button variant="outline" size="sm" onClick={() => void load()}>{t.retry}</Button>}
      />
    )
  }
  if (!data) return null

  const items = data.items
  const allOnPagePicked = items.length > 0 && items.every((item) => selected.has(item.id))
  const pages = Math.max(1, Math.ceil(data.total / data.limit))
  const showSourceTabs = data.canSeeSuppliers && data.supplierCount > 0
  const latestBatch = data.batches[0]
  const fault = data.sync.fault

  const toggleOne = (id: string, checked: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })
  }

  const togglePage = (checked: boolean) => {
    setSelected(checked ? new Set(items.map((item) => item.id)) : new Set())
  }

  return (
    <div className="hrv-ph">
      <div className="hrv-ph-top">
        <p className="hrv-ph-stats">
          <span><strong>{formatNumber(data.totalAllPending)}</strong> {t.pending}</span>
          {data.missingPhotoCount > 0 ? (
            <span data-warn=""><strong>{formatNumber(data.missingPhotoCount)}</strong> {t.missingStat}</span>
          ) : null}
        </p>
        <Button
          disabled={reading || busy}
          onClick={() => void handleRead(canResume)}
        >
          <RefreshCw aria-hidden="true" />
          {reading ? t.reading : canResume ? t.resume : t.read}
        </Button>
      </div>

      {fault ? (
        <div className="hrv-ph-notice" role="status">
          <span className="hrv-ph-notice-text">
            <AlertTriangle size={18} aria-hidden="true" />
            <span>{faultText(fault)}</span>
          </span>
          <Button variant="outline" size="sm" disabled={reading} onClick={() => void handleRead(canResume)}>
            {canResume ? t.resume : t.retry}
          </Button>
        </div>
      ) : null}

      {latestBatch ? (
        <div className="hrv-ph-undo" role="status">
          <span>
            {fmt(latestBatch.action === 'accept' ? t.batchAccept : t.batchRefuse, { n: formatNumber(latestBatch.count) })}
            {' · '}
            {when(latestBatch.at)}
          </span>
          <span className="hrv-ph-undo-list">
            <Button variant="outline" size="sm" disabled={busy} onClick={() => void handleUndo(latestBatch.id)}>
              <Undo2 aria-hidden="true" />
              {t.undo}
            </Button>
          </span>
        </div>
      ) : null}

      {data.totalAllPending > 0 || q || source !== 'all' ? (
        <div className="hrv-ph-tools">
          <SearchInput
            label={t.search}
            placeholder={t.search}
            value={q}
            onValueChange={(value) => {
              setQ(value)
              setPage(1)
              setSelected(new Set())
            }}
          />
          {showSourceTabs ? (
            <div className="hrv-ph-source">
              <SegmentedControl
                label={t.allSources}
                value={source}
                onValueChange={(value) => {
                  setSource(value as SourceFilter)
                  setPage(1)
                  setSelected(new Set())
                }}
                options={[
                  { value: 'all', label: t.allSources, accessory: <span>{formatNumber(data.totalAllPending)}</span> },
                  { value: 'haravan', label: t.haravan, accessory: <span>{formatNumber(data.haravanCount)}</span> },
                  { value: 'supplier', label: t.supplier, accessory: <span>{formatNumber(data.supplierCount)}</span> },
                ]}
              />
            </div>
          ) : null}
        </div>
      ) : null}

      {items.length > 0 ? (
        <>
          <div className="hrv-ph-bulk">
            <label className="hrv-ph-check">
              <input
                type="checkbox"
                checked={allOnPagePicked}
                onChange={(event) => togglePage(event.target.checked)}
              />
              <span>
                {selected.size > 0
                  ? `${formatNumber(selected.size)} ${t.selected}`
                  : t.selectPage}
              </span>
            </label>
            <div className="hrv-ph-bulk-acts">
              {selected.size > 0 ? (
                <>
                  <Button size="sm" disabled={busy} onClick={() => void handleAccept({ ids: [...selected] })}>
                    <Check aria-hidden="true" />
                    {fmt(t.acceptSelected, { n: formatNumber(selected.size) })}
                  </Button>
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => void handleRefuse({ ids: [...selected] })}>
                    <X aria-hidden="true" />
                    {fmt(t.refuseSelected, { n: formatNumber(selected.size) })}
                  </Button>
                </>
              ) : (
                <>
                  <Button size="sm" disabled={busy} onClick={() => void handleAccept({ all: true })}>
                    <Check aria-hidden="true" />
                    {fmt(t.acceptAll, { n: formatNumber(data.total) })}
                  </Button>
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => void handleRefuse({ all: true })}>
                    <X aria-hidden="true" />
                    {fmt(t.refuseAll, { n: formatNumber(data.total) })}
                  </Button>
                </>
              )}
            </div>
          </div>

          <ul className="hrv-ph-list">
            {items.map((item, idx) => {
              const picked = selected.has(item.id)
              return (
                <li key={item.id} className="hrv-ph-item" data-picked={picked || undefined}>
                  <label className="hrv-ph-pick">
                    <input
                      type="checkbox"
                      checked={picked}
                      aria-label={fmt(t.pickLabel, { name: item.productName })}
                      onChange={(event) => toggleOne(item.id, event.target.checked)}
                    />
                  </label>
                  <Thumb src={item.previewUrl} alt={item.productName} soon={idx < 12} />
                  <div className="hrv-ph-body">
                    <p className="hrv-ph-name">{item.productName}</p>
                    <div className="hrv-ph-meta">
                      {item.sku ? <span>{item.sku}</span> : null}
                      <span className="hrv-ph-tag" data-tone={item.hasPhoto ? 'has' : 'missing'}>
                        {item.hasPhoto ? t.hasPhoto : t.noPhoto}
                      </span>
                      <span className="hrv-ph-tag" data-tone="source">
                        {item.source === 'haravan' ? t.haravan : item.sourceLabel}
                      </span>
                    </div>
                    <div className="hrv-ph-row-acts">
                      <Button size="sm" disabled={busy} onClick={() => void handleAccept({ ids: [item.id] })}>
                        <Check aria-hidden="true" />
                        {t.acceptOne}
                      </Button>
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => void handleRefuse({ ids: [item.id] })}>
                        <X aria-hidden="true" />
                        {t.refuseOne}
                      </Button>
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>

          {pages > 1 ? (
            <div className="hrv-ph-pager">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => {
                  setPage((p) => Math.max(1, p - 1))
                  setSelected(new Set())
                }}
              >
                {t.prev}
              </Button>
              <span>{fmt(t.pageOf, { page: formatNumber(page), pages: formatNumber(pages) })}</span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= pages}
                onClick={() => {
                  setPage((p) => Math.min(pages, p + 1))
                  setSelected(new Set())
                }}
              >
                {t.next}
              </Button>
            </div>
          ) : null}
        </>
      ) : data.totalAllPending > 0 ? (
        <StateNotice
          kind="no-results"
          title={t.noMatch}
          action={
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setQ('')
                setSource('all')
                setPage(1)
              }}
            >
              {t.showAll}
            </Button>
          }
        />
      ) : (
        <StateNotice
          kind="empty"
          title={t.emptyTitle}
          why={t.emptyWhy}
        />
      )}
    </div>
  )
}
