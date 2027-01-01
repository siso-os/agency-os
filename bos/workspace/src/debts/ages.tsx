// Historical source recorded in partner.jsonl.
import { useState } from 'react'
import { Button, SegmentedControl, formatNumber } from '@siso-blocks/bos/ui'
import { DataTable, type DeskColumn } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Top, Two } from '../base/list.tsx'
import { ClosedTop } from '../base/reading.tsx'
import type { Tone } from '../base/model.ts'
import { payables } from '../cash/payables.ts'
import { useClosed } from '../roles/sees.ts'
import { AGES, byAge, type Age, type Debtor } from './owed.ts'
import { fill, useMoney, useT } from './say.ts'
import { useDebtorsClosed, useOwedClosed } from './use.ts'

type Account = { id: string; name: string; many: number; total: number; amounts: Record<Age, number> }
const tones: Record<Age, Tone> = { soon: 'neutral', d30: 'info', d60: 'warn', d90: 'warn', older: 'crit' }
type Props = { today: string; all: Debtor[]; open: string | null; onOpen(id: string): void }

function supplierAccounts(bills: ReturnType<typeof payables>, currency: string): Account[] {
  const groups = new Map<string, typeof bills>()
  for (const bill of bills) {
    if (bill.currency !== currency) continue
    const key = bill.from ?? bill.who
    const group = groups.get(key)
    if (group) group.push(bill)
    else groups.set(key, [bill])
  }
  return Array.from(groups, ([id, items]) => ({
    id, name: items[0]!.who, many: items.length, total: items.reduce((n, b) => n + b.owes, 0), amounts: byAge(items),
  }))
}

export function Ages({ today, all, open, onOpen }: Props) {
  const box = useBox(), { currency } = useHouse(), t = useT(), money = useMoney()
  const [supplier, switchSide] = useState(false), [bucket, filter] = useState<Age>()
  const receivables = useOwedClosed(), bills = useClosed(['bill'], true), hidden = !!useDebtorsClosed()
  useAll('bill'); useAll('buy')
  const suppliers = supplierAccounts(payables(box, today), currency)
  const selling = hidden ? !!bills : !supplier, closed = selling ? receivables : bills
  const rows: Account[] = selling ? all.filter(row => row.currency === currency).map(row => ({
    id: row.id, name: row.name, total: row.owes, many: row.pieces.length, amounts: byAge(row.pieces),
  })) : suppliers
  const parts = AGES.map(id => {
    const sum = rows.reduce((n, row) => n + row.amounts[id], 0)
    return { id, sum, shown: money(sum), says: t[id], tone: tones[id], go: () => filter(bucket === id ? undefined : id) }
  })
  const group = selling ? (rows.length === 1 ? t.owedBy1 : fill(t.owedBy, { n: formatNumber(rows.length) })) : t.oneSide
  const sides = [{ value: 'us', label: t.customersOwe }, { value: 'them', label: t.weOwe }]
  function identity({ name, many, amounts }: Account) {
    const age = bucket ?? AGES.findLast(key => amounts[key] > 0)
    const count = many === 1 ? t.paper : fill(t.papers, { n: many })
    return <Two top={name || '—'} who={name} under={<>{count}{age && <span className="md:hidden"> · {t[age]}</span>}</>} />
  }
  const columns: DeskColumn<Account>[] = [{ id: 'name', sortable: true, header: selling ? t.customer : t.supplier, value: row => row.name, cell: identity }]
  for (const { id, sum, says, tone } of parts) {
    if (!sum) continue
    const style = tone === 'crit' ? 'text-crit' : tone === 'warn' ? 'text-warn' : undefined
    columns.push({ id, header: says, priority: 2, numeric: true, sortable: true, value: row => row.amounts[id] || null,
      cell: row => row.amounts[id] ? <span className={style}>{money(row.amounts[id])}</span> : null })
  }
  columns.push({ id: 'all', numeric: true, sortable: true, phone: 'end', header: t.total, value: row => row.total, cell: row => <b className="tabular-nums">{money(row.total)}</b> })
  return <section className="ws-owe-view">
    {closed ? <ClosedTop of={closed} says={group} /> : <Top parts={parts} says={group} figure={money(parts.reduce((n, part) => n + part.sum, 0))} />}
    {((suppliers.length > 0 && !hidden) || bucket) && <div className="dk-tools">
      {!hidden && <SegmentedControl options={sides} label={t.side} value={selling ? 'us' : 'them'} onValueChange={value => { switchSide(value === 'them'); filter(undefined) }} />}
      {bucket && <Button size="sm" variant="outline" onClick={() => filter(undefined)}>{t[bucket]} ×</Button>}
    </div>}
    {(!closed || !!rows.length) && <DataTable<Account> key={selling ? 'us' : 'them'} label={selling ? t.customersOwe : t.weOwe}
      columns={columns} rows={bucket ? rows.filter(row => row.amounts[bucket]) : rows} initialSort={{ id: 'all', dir: 'desc' }} rowKey={row => row.id}
      openIn="name" columnFilters={false} state="ready" maxHeight="none" memoryKey={false} empty={{ title: t.agesNone }}
      {...(selling ? { activeKey: open, onOpen: (row: Account) => onOpen(row.id) } : {})} />}
  </section>
}
