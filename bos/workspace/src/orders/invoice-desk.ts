// origin: siso build. What the e-invoice register says of one sale, and what an owner asks of the desk that files them. The screen is in sold.tsx.
import { useMemo, useState } from 'react'
import { useAll, useMe } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import type { Order } from '../base/model.ts'

export function useInvoiceDesk(order: Order) {
  const me = useMe(), rows = useAll('row'), [busy, wait] = useState(false), [error, warn] = useState<string | null>(null)
  // Its newest entry in the register: after an adjustment that is not the one whose number stands on the sale.
  const row = useMemo(() => rows.filter((one) => one.table === 'einvoices' && (one.values.order === order.id || (!!order.einvoice && one.values.number === order.einvoice)))
    .sort((a, z) => a.at - z.at || (a.id < z.id ? -1 : 1)).at(-1), [rows, order.id, order.einvoice])
  const filed = [...(order.back ?? []), ...(order.buyerFixes ?? [])].sort((a, z) => a.at - z.at).at(-1)
  const state = row?.values.state
  /** The one step an owner can take now. Signed but not sent, or rejected: the same button sends it again. */
  const next = !isOwner(me) ? null : !order.einvoice || state === 'signed' || state === 'rejected' ? 'issue' : state === 'submitted_tvan' ? 'status' : state === 'tax_authority_accepted' && filed ? 'adjust' : null
  /** `error`: what the desk said, or empty when it said nothing at all. */
  const ask = async (what: 'issue' | 'status' | 'adjust') => {
    const correction = what === 'adjust' ? filed?.id : undefined; wait(true); warn(null)
    try {
      const got = await fetch(`/api/pack/einvoice/${what}`, { method: 'POST', signal: AbortSignal.timeout(30_000), headers: { 'content-type': 'application/json' }, body: JSON.stringify({ order: order.id, ...(correction ? { correction } : {}) }) })
      if (!got.ok) warn(((await got.json().catch(() => null)) as { why?: string } | null)?.why ?? '')
    } catch { warn('') }
    wait(false)
  }
  return { state, next, busy, error, ask } as const
}
