// origin: siso build. Sales report aggregated by sales channel, sub-source, and seller across all standing orders
// and standalone sales invoices (net of returns). Pure, respects caller visibility, never exposes buying costs.
import type { Box } from '../base/box.ts'
import { dayKey } from '../fields/values.ts'
import { billSum } from '../money/sums.ts'
import { returned, sumOf, isBought, salesChannelOf, sellerOf } from '../order-rules/api.ts'

export type Here = Pick<Box, 'one' | 'all'>

export interface SalesReportQuery {
  from?: string
  until?: string
  channel?: string
  subSource?: string
  seller?: string
  currency?: string
}

export interface SalesBucket {
  key: string
  label?: string
  channel?: string
  subSource?: string
  orders: number
  invoices: number
  gross: number
  returns: number
  net: number
}

export interface SalesReport {
  currency: string
  totals: { orders: number; invoices: number; gross: number; returns: number; net: number }
  byChannel: SalesBucket[]
  bySubSource: SalesBucket[]
  bySeller: SalesBucket[]
}

const clean = (v: unknown) => (typeof v === 'string' ? v.normalize('NFC').trim() : '')

const addTo = (
  map: Map<string, SalesBucket>,
  key: string,
  meta: Partial<Pick<SalesBucket, 'label' | 'channel' | 'subSource'>>,
  entry: { isInvoice: boolean; gross: number; ret: number },
) => {
  const cur = map.get(key) ?? { key, ...meta, orders: 0, invoices: 0, gross: 0, returns: 0, net: 0 }
  if (entry.isInvoice) cur.invoices += 1
  else cur.orders += 1
  cur.gross += entry.gross
  cur.returns += entry.ret
  cur.net = cur.gross - cur.returns
  map.set(key, cur)
}

const sortBuckets = (map: Map<string, SalesBucket>): SalesBucket[] =>
  [...map.values()].sort((a, z) => z.net - a.net || z.gross - a.gross || a.key.localeCompare(z.key))

/** Aggregates confirmed/ready/over orders and standalone sales invoices by channel, sub-source, and seller. */
export function salesReportOf(here: Here, query: SalesReportQuery = {}): SalesReport {
  const currency = clean(query.currency) || here.one('house', 'house')?.currency || 'USD'
  const from = clean(query.from)
  const until = clean(query.until)
  const fChannel = clean(query.channel)
  const fSub = clean(query.subSource)
  const fSeller = clean(query.seller)

  const byChannel = new Map<string, SalesBucket>()
  const bySubSource = new Map<string, SalesBucket>()
  const bySeller = new Map<string, SalesBucket>()
  const totals = { orders: 0, invoices: 0, gross: 0, returns: 0, net: 0 }
  const personName = (id: string) => here.one('person', id)?.name || id

  const record = (channel: string, subSource: string, seller: string, isInvoice: boolean, gross: number, ret: number) => {
    if (fChannel && channel !== fChannel) return
    if (fSub && subSource !== fSub) return
    if (fSeller && seller !== fSeller) return
    if (isInvoice) totals.invoices += 1
    else totals.orders += 1
    totals.gross += gross
    totals.returns += ret
    totals.net = totals.gross - totals.returns
    addTo(byChannel, channel, { channel }, { isInvoice, gross, ret })
    const subKey = `${channel}:${subSource || 'none'}`
    addTo(bySubSource, subKey, { channel, subSource: subSource || '', label: subSource || channel }, { isInvoice, gross, ret })
    addTo(bySeller, seller, { label: personName(seller) }, { isInvoice, gross, ret })
  }

  for (const order of here.all('order')) {
    if (!isBought(order) || order.currency !== currency) continue
    const day = dayKey(order.at)
    if (from && day < from) continue
    if (until && day > until) continue
    const gross = sumOf(order).all
    const ret = returned(order).all
    record(salesChannelOf(order), order.subSource?.trim() ?? '', sellerOf(order), false, gross, ret)
  }

  // Standalone sales invoices (not linked to an order already counted above).
  for (const bill of here.all('bill')) {
    if (bill.way !== 'in' || (bill.state !== 'sent' && bill.state !== 'paid') || bill.currency !== currency) continue
    if (bill.order && here.one('order', bill.order)) continue
    if (from && bill.sent < from) continue
    if (until && bill.sent > until) continue
    const gross = billSum(bill).all
    const channel = bill.channel?.trim() || 'direct'
    const subSource = bill.subSource?.trim() ?? ''
    const seller = bill.seller?.trim() || bill.by
    record(channel, subSource, seller, true, gross, 0)
  }

  return {
    currency,
    totals,
    byChannel: sortBuckets(byChannel),
    bySubSource: sortBuckets(bySubSource),
    bySeller: sortBuckets(bySeller),
  }
}
