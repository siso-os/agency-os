// Warehouse shelf bins (zone, aisle, bin): create, search, assign products or batches, and unassign.
import { useState } from 'react'
import { MapPin, Plus, X } from 'lucide-react'
import { Button, Input, SearchInput, SearchSelect, useToast } from '@siso-blocks/bos/ui'
import { Drawer } from '@siso-blocks/bos/desk'
import { useAll, useBox } from '../base/box.ts'
import { fold } from '../base/fold.ts'
import { words } from '../base/words.ts'
import { binScanCode, contentsOfBin, mayManageBins, type ShelfBin } from '../stock/bins.ts'
import type { Stock } from './use.ts'

const useText = words({
  title: 'Shelf places (bins)',
  close: 'Close',
  addTitle: 'Add shelf place',
  zone: 'Zone',
  aisle: 'Aisle',
  bin: 'Bin',
  note: 'Label / note',
  add: 'Add place',
  search: 'Find bin, zone or label',
  empty: 'No shelf places yet. Add a zone, aisle and bin so staff can find items while picking or receiving.',
  assignItem: 'Assign product to this bin',
  assign: 'Assign',
  unassign: 'Remove',
  saved: 'Shelf place saved',
  assigned: 'Product placed in bin',
  cleared: 'Removed from bin',
  deactivate: 'Deactivate',
  reactivate: 'Reactivate',
  batches: 'Batches',
}, {
  title: 'Vị trí kệ kho (Khu - Dãy - Ô)',
  close: 'Đóng',
  addTitle: 'Thêm vị trí kệ',
  zone: 'Khu',
  aisle: 'Dãy',
  bin: 'Ô / Tầng',
  note: 'Ghi chú',
  add: 'Thêm vị trí',
  search: 'Tìm mã kệ, khu hoặc ghi chú',
  empty: 'Chưa có vị trí kệ nào. Thêm khu, dãy và ô để nhân viên tìm nhanh khi lấy hàng hoặc nhập kho.',
  assignItem: 'Gắn sản phẩm vào ô này',
  assign: 'Gắn vào ô',
  unassign: 'Gỡ',
  saved: 'Đã lưu vị trí kệ',
  assigned: 'Đã gắn sản phẩm vào vị trí kệ',
  cleared: 'Đã gỡ khỏi vị trí kệ',
  deactivate: 'Tắt vị trí',
  reactivate: 'Bật lại',
  batches: 'Các lô',
})

export function BinsDrawer({ open, stock, onClose }: { open: boolean; stock: Stock; onClose: () => void }) {
  const box = useBox(), t = useText(), { toast } = useToast()
  const canWrite = mayManageBins(box, box.one('person', box.me))
  const bins = useAll('shelfBin')
  const [q, setQ] = useState('')
  const [zone, setZone] = useState('')
  const [aisle, setAisle] = useState('')
  const [binPart, setBinPart] = useState('')
  const [name, setName] = useState('')
  const [pickRow, setPickRow] = useState<Record<string, string | null>>({})
  const [busy, setBusy] = useState(false)

  const send = async (body: object) => {
    if (!box.source.shelfBins) return null
    setBusy(true)
    try {
      const res = await box.source.shelfBins(body)
      return res.ok ? res.json() : null
    } finally { setBusy(false) }
  }

  const create = async () => {
    if (!zone.trim() || !aisle.trim() || !binPart.trim()) return
    const res = await send({ action: 'create', store: stock.stores[0]?.id ?? '', zone, aisle, bin: binPart, name })
    if (res) {
      setZone(''); setAisle(''); setBinPart(''); setName('')
      toast({ type: 'success', title: t.saved })
    }
  }

  const assignRow = async (b: ShelfBin) => {
    const rowId = pickRow[b.id]
    if (!rowId) return
    const res = await send({ action: 'assign', binId: b.id, row: rowId, store: b.store })
    if (res) {
      setPickRow({ ...pickRow, [b.id]: null })
      toast({ type: 'success', title: t.assigned })
    }
  }

  const unassignRow = async (rowId: string, store: string) => {
    const res = await send({ action: 'assign', binId: null, row: rowId, store })
    if (res) toast({ type: 'success', title: t.cleared })
  }

  const needle = fold(q.trim())
  const shown = [...bins]
    .filter((b) => !needle || fold(`${b.code} ${b.zone} ${b.aisle} ${b.slot} ${b.name ?? ''}`).includes(needle))
    .sort((a, z) => a.code.localeCompare(z.code))

  const rowOptions = stock.all.map((item) => ({ value: item.thing.row.id, label: item.thing.name }))

  return (
    <Drawer open={open} onClose={onClose} title={t.title} closeLabel={t.close}>
      <div className="grid gap-4">
        {canWrite ? (
          <section className="grid gap-2 rounded-md border border-[var(--sys-line)] p-3">
            <h4 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t.addTitle}</h4>
            <div className="grid grid-cols-3 gap-2">
              <Input aria-label={t.zone} placeholder={t.zone} value={zone} onChange={(e) => setZone(e.target.value)} />
              <Input aria-label={t.aisle} placeholder={t.aisle} value={aisle} onChange={(e) => setAisle(e.target.value)} />
              <Input aria-label={t.bin} placeholder={t.bin} value={binPart} onChange={(e) => setBinPart(e.target.value)} />
            </div>
            <Input aria-label={t.note} placeholder={t.note} value={name} onChange={(e) => setName(e.target.value)} />
            <div>
              <Button size="sm" disabled={busy} onClick={() => void create()}>
                <Plus className="size-3.5" aria-hidden="true" />
                {t.add}
              </Button>
            </div>
          </section>
        ) : null}

        <SearchInput label={t.search} placeholder={t.search} value={q} onValueChange={setQ} />

        {shown.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t.empty}</p>
        ) : (
          <ul className="grid gap-2">
            {shown.map((b) => {
              const inside = contentsOfBin(box, b.id)
              return (
                <li key={b.id} className="grid gap-2 rounded-md border border-[var(--sys-line)] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-sm font-medium">
                      <MapPin className="size-3.5 text-muted-foreground" aria-hidden="true" />
                      <span>{b.code}</span>
                      {b.name ? <span className="font-normal text-muted-foreground">· {b.name}</span> : null}
                    </div>
                    <span className="font-mono text-xs text-muted-foreground">{binScanCode(b.code)}</span>
                  </div>
                  {inside.rows.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {inside.rows.map((r) => (
                        <span key={`${r.id}-${r.store}`} className="inline-flex items-center gap-1 rounded border border-[var(--sys-line)] px-2 py-0.5 text-xs">
                          {r.name}
                          {canWrite ? (
                            <button type="button" aria-label={t.unassign} onClick={() => void unassignRow(r.id, r.store)}><X className="size-3" /></button>
                          ) : null}
                        </span>
                      ))}
                    </div>
                  ) : null}
                  {inside.batches.length > 0 ? (
                    <div className="text-xs text-muted-foreground">
                      {t.batches}: {inside.batches.map((lot) => lot.code).join(', ')}
                    </div>
                  ) : null}
                  {canWrite && !b.off && rowOptions.length > 0 ? (
                    <div className="flex flex-wrap items-end gap-2">
                      <SearchSelect
                        label={t.assignItem}
                        placeholder={t.assignItem}
                        emptyMessage={t.assignItem}
                        value={pickRow[b.id] ?? null}
                        onValueChange={(v) => setPickRow({ ...pickRow, [b.id]: v })}
                        options={rowOptions}
                      />
                      <Button size="sm" variant="outline" disabled={busy || !pickRow[b.id]} onClick={() => void assignRow(b)}>{t.assign}</Button>
                    </div>
                  ) : null}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </Drawer>
  )
}
