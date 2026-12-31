// origin: siso build. The ledger a share is worked out from: what each client sold, in the money it was paid in.
import { Trash2 } from 'lucide-react'
import { DataTable, RowMenu, type DeskColumn } from '@siso-blocks/bos/desk'
import { StatusBadge } from '@siso-blocks/bos/ui'
import { useAll, useBox } from '../base/box.ts'
import { useClients } from '../base/clients.tsx'
import { Two } from '../base/list.tsx'
import { sum } from '../base/money-say.ts'
import { Nothing } from '../base/nothing.tsx'
import { formatDate } from '../base/words.ts'
import { setSale } from './acts.ts'
import { billedOn } from './kept.ts'
import type { ShareSale } from './kinds.ts'
import { newestSales, useInvoices } from './look.ts'
import { SALE_TONE, useT } from './words.ts'

const STATES = ['settled', 'pending', 'refunded', 'voided'] as const
export function Sales() {
  const t = useT(), box = useBox(), { name } = useClients(), all = useAll('sharesale'), invoices = useInvoices()
  if (!all.length) return <Nothing under scene="reading-room" title={t.noSales} line={t.noSalesLine} />
  const columns: DeskColumn<ShareSale>[] = [
    { id: 'words', header: t.words, sortable: false, value: (one) => one.words, cell: (one) => <Two top={one.words} under={name(one.client)} /> },
    { id: 'on', header: t.day, sortable: true, priority: 2, value: (one) => one.on, cell: (one) => formatDate(one.on) },
    { id: 'state', header: t.state, sortable: false, value: (one) => t[one.state], cell: (one) => <StatusBadge tone={SALE_TONE[one.state]}>{t[one.state]}</StatusBadge> },
    { id: 'net', header: t.amount, sortable: true, numeric: true, phone: 'end', value: (one) => one.net, cell: (one) => <b className="rv-sum">{sum(one.net, one.currency)}</b> },
    { id: 'more', header: '', sortable: false, phone: 'menu', cell: (one) => billedOn(invoices, one.id) ? <span className="rv-soft">{t.onInvoice}</span> : <RowMenu items={[...STATES.filter((state) => state !== one.state).map((state) => ({ id: state, label: t[state], onSelect: () => setSale(box, one, state) })), { id: 'out', label: t.remove, icon: <Trash2 aria-hidden="true" />, separated: true, onSelect: () => box.drop('sharesale', one.id) }]} /> },
  ]
  return <DataTable<ShareSale> label={t.tabSales} columns={columns} rows={newestSales(all)} rowKey={(one) => one.id} columnFilters={false} maxHeight="none" pageSize={50} state="ready" />
}
