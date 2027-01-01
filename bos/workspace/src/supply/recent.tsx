// Recently approved supplier matches with one-press undo per match or per bulk batch.
import { useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { Button, SegmentedControl, formatNumber, useToast } from '@siso-blocks/bos/ui'
import { useBox } from '../base/box.ts'
import { words } from '../base/words.ts'
import { applyMatchChanges, mayViewAllRecent, planBulkUndo, recentMatches } from './bulk.ts'
import { fill, momentOf } from './say.ts'

const useText = words({
  mine: 'Mine', all: 'Everybody', days: 'Last {n} days', empty: 'No matches approved in the last {n} days.',
  batches: 'Bulk runs', kindHeld: 'Matched', kindKept: 'Kept', kindRefused: 'Parted', undoBatch: 'Undo batch ({n})', undoOne: 'Undo', undoneBatch: 'Undid {n} matches',
  undoneOne: 'Undid {code}', items: 'Matched codes', by: 'by {name}', alone: 'the night',
}, {
  mine: 'Của tôi', all: 'Tất cả', days: '{n} ngày gần nhất', empty: 'Chưa có mã nào được khớp trong {n} ngày qua.',
  batches: 'Đợt xử lý hàng loạt', kindHeld: 'Đã khớp', kindKept: 'Đã giữ', kindRefused: 'Đã gỡ / từ chối', undoBatch: 'Hoàn tác cả đợt ({n})', undoOne: 'Hoàn tác', undoneBatch: 'Đã hoàn tác {n} mã',
  undoneOne: 'Đã hoàn tác {code}', items: 'Mã vừa khớp', by: 'bởi {name}', alone: 'tự động ban đêm',
})

export function RecentMatches() {
  const box = useBox(), t = useText(), { toast } = useToast()
  const me = box.one('person', box.me), canAll = mayViewAllRecent(box, me)
  const [scope, setScope] = useState<'mine' | 'all'>('mine')
  const [busy, setBusy] = useState(false)
  const effective = canAll ? scope : 'mine'
  const recent = recentMatches(box, box.me, { scope: effective })

  const runUndo = async (body: { batch?: string; items?: { seller: string; code: string }[] }, label: string) => {
    setBusy(true)
    try {
      if (box.source.supplierMatches) {
        const res = await box.source.supplierMatches({ action: 'undo', ...body })
        if (!res.ok) return
        const data = await res.json() as { undone: number }
        if (data.undone > 0) toast({ type: 'success', title: body.batch ? fill(t.undoneBatch, { n: data.undone }) : fill(t.undoneOne, { code: label }) })
      } else {
        const { changes, result } = planBulkUndo(box, box.me, body)
        applyMatchChanges(box, changes)
        if (result.undone > 0) toast({ type: 'success', title: body.batch ? fill(t.undoneBatch, { n: result.undone }) : fill(t.undoneOne, { code: label }) })
      }
    } finally { setBusy(false) }
  }

  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <span className="text-sm text-muted-foreground">{fill(t.days, { n: recent.days })}</span>
        {canAll ? (
          <SegmentedControl
            label={t.items}
            value={effective}
            onValueChange={(value) => setScope(value as 'mine' | 'all')}
            options={[{ value: 'mine', label: t.mine }, { value: 'all', label: t.all }]}
          />
        ) : null}
      </div>

      {recent.batches.length > 0 ? (
        <section className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2">
          <h4 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t.batches}</h4>
          {recent.batches.map((one) => (
            <div key={one.batch} className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--sys-line)] px-3 py-2">
              <div className="min-w-0 flex-1 text-sm">
                <strong>{one.kind === 'kept' ? t.kindKept : one.kind === 'refused' ? t.kindRefused : t.kindHeld} {formatNumber(one.count)}</strong> · {momentOf(one.at)}
                {effective === 'all' ? <span className="text-muted-foreground"> · {fill(t.by, { name: one.by === 'server' ? t.alone : box.one('person', one.by)?.name ?? one.by })}</span> : null}
              </div>
              <Button className="shrink-0" size="sm" variant="outline" disabled={busy} onClick={() => void runUndo({ batch: one.batch }, one.batch)}>
                <RotateCcw className="size-3.5" aria-hidden="true" />
                {fill(t.undoBatch, { n: formatNumber(one.count) })}
              </Button>
            </div>
          ))}
        </section>
      ) : null}

      {recent.items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{fill(t.empty, { n: recent.days })}</p>
      ) : (
        <section className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2">
          <h4 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t.items} · {formatNumber(recent.items.length)}</h4>
          <ul className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2">
            {recent.items.map((item) => (
              <li key={item.key} className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--sys-line)] px-3 py-2">
                <div className="min-w-0 flex-1 text-sm">
                  <div className="truncate font-medium">{item.supplierName}</div>
                  <div className="truncate text-xs text-muted-foreground">
                    {item.code} · {item.who} → {item.rowName}{item.rowCode ? ` (${item.rowCode})` : ''} · {momentOf(item.at)}
                  </div>
                </div>
                <Button className="shrink-0" size="sm" variant="ghost" disabled={busy} onClick={() => void runUndo({ items: [{ seller: item.seller, code: item.code }] }, item.code)}>
                  <RotateCcw className="size-3.5" aria-hidden="true" />
                  {t.undoOne}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
