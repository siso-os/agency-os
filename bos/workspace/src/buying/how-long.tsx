// origin: a partner's screen, taken over as code and set on the box. Under what is awaited: how many days goods take, as the usual number and the
// longest, supplier by supplier.
import { useState } from 'react'
import { SegmentedControl, formatNumber } from '@siso-blocks/bos/ui'
import { DataTable, type DeskColumn } from '@siso-blocks/bos/desk'
import { useNow } from '@siso-blocks/bos'
import { fill, useT } from './say.ts'
import { howLong, type HeapTook } from './took.ts'
import type { Line } from './use.ts'

export function HowLong({ lines }: { lines: Line[] }) {
  const t = useT(), now = useNow(60_000), [window, setWindow] = useState('90'), { by } = howLong(lines.map((one) => one.buy), now - Number(window) * 86_400_000), say = (n: number | null) => (n === null ? '—' : n === 1 ? t.dayOne : fill(t.dayCount, { n: formatNumber(n) }))
  const columns: DeskColumn<HeapTook>[] = [
    { id: 'name', header: t.supplier, value: (one) => one.name || t.noSupplier },
    { id: 'came', header: t.arrived, numeric: true, priority: 2, value: (one) => one.came }, { id: 'waits', header: t.waiting, numeric: true, priority: 2, value: (one) => one.waits },
    { id: 'middle', header: t.usual, numeric: true, phone: 'end', value: (one) => one.middle, cell: (one) => say(one.middle) }, { id: 'longest', header: t.slowest, numeric: true, priority: 2, value: (one) => one.longest, cell: (one) => say(one.longest) },
  ]
  return (
    <section className="ws-buy-view" aria-label={t.how}>
      <div className="dk-tools"><SegmentedControl label={t.window} value={window} onValueChange={setWindow} options={[{ value: '30', label: t.days30 }, { value: '90', label: t.days90 }, { value: '180', label: t.days180 }]} /></div>
      {by.length ? <DataTable<HeapTook> label={t.how} columns={columns} rows={by} rowKey={(one) => one.key} columnFilters={false} memoryKey={false} maxHeight="none" /> : <p className="ws-buy-none">{t.howNone}</p>}
    </section>
  )
}
