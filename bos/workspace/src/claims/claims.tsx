// origin: siso build. Sale claims: what waits to be paid on top, then every claim. The address says where one is: claims, claims/new, claims/<id>.
import { useState, useMemo } from 'react'
import { Plus } from 'lucide-react'
import { DataTable, type DeskColumn } from '@siso-blocks/bos/desk'
import { Button, formatNumber, SegmentedControl, StateNotice, StatusBadge } from '@siso-blocks/bos/ui'
import { claimStanding } from './paid.ts'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import { Top, Two } from '../base/list.tsx'
import { sum } from '../base/money-say.ts'
import { Nothing, NotHere } from '../base/nothing.tsx'
import { Opened } from '../base/opened.tsx'
import { Head } from '../base/parts.tsx'
import { go, when } from '../base/words.ts'
import type { ClaimRecord } from './kinds.ts'
import { NewClaim } from './new.tsx'
import { OneClaim } from './one.tsx'
import { stateOf } from './kept.ts'
import { summarizeClaimsByCurrency } from './rules.ts'
import { TONE_OF, useT } from './words.ts'
import './claims.css'

const RANK = { submitted: 0, approved: 1, rejected: 2, paid: 3 } as const
export default function Claims({ path: [at] }: { path: string[] }) {
  const t = useT(), box = useBox(), { currency } = useHouse(), people = usePeople(), kept = useAll('saleclaim'), runs = useAll('payrun'), all = useMemo(() => kept.map((each) => claimStanding(each, runs)), [kept, runs]), [show, setShow] = useState<'open' | 'all'>('open')
  const found = at && at !== 'new' ? box.one('saleclaim', at) : undefined, one = found && claimStanding(found, runs)
  if (at && at !== 'new' && !one) return <NotHere title={t.gone} back={['claims']} backLabel={t.back} />
  const own = summarizeClaimsByCurrency(stateOf(all)).find((each) => each.currency === currency), open = all.filter((each) => each.state === 'submitted' || each.state === 'approved')
  const rows = (show === 'open' && open.length ? open : all).slice().sort((a, z) => RANK[a.state] - RANK[z.state] || z.at - a.at)
  const columns: DeskColumn<ClaimRecord>[] = [
    { id: 'sale', header: t.sale, sortable: false, value: (each) => each.words, cell: (each) => <Two top={each.words} under={`${each.channel} · ${each.ref}`} /> },
    { id: 'who', header: t.who, sortable: false, priority: 2, value: (each) => people.get(each.by)?.name ?? '', cell: (each) => people.get(each.by)?.name ?? '–' },
    { id: 'sent', header: t.sent, sortable: true, priority: 3, value: (each) => each.at, cell: (each) => when(each.at) },
    { id: 'state', header: t.state, sortable: false, value: (each) => t[each.state], cell: (each) => <StatusBadge tone={TONE_OF[each.state]}>{t[each.state]}</StatusBadge> },
    { id: 'amount', header: t.amount, sortable: true, numeric: true, phone: 'end', value: (each) => each.amount, cell: (each) => <span className="cl-sum">{sum(each.amount, each.currency)}</span> },
  ]
  const part = (id: keyof typeof RANK, says: string, tone: 'warn' | 'info' | 'ok' | 'neutral') => { const n = all.filter((each) => each.state === id).length; return { id, sum: n, shown: formatNumber(n), says, tone } }
  return (
    <div className="ws-sheet ws-work cl-page">
      <Head title={t.title}>{all.length ? <Do icon={<Plus aria-hidden="true" />} label={t.add} onClick={() => go('claims', 'new')} /> : null}</Head>
      {!all.length ? <Nothing under scene="payday" title={t.empty} line={t.emptyLine}><Button onClick={() => go('claims', 'new')}>{t.add}</Button></Nothing> : <>
        <Top apart figure={sum(Number(own?.approvedTotalMinor ?? 0n), currency)} says={t.toPay} parts={[part('submitted', t.waits, 'warn'), part('approved', t.agreed, 'info'), part('paid', t.done, 'ok'), part('rejected', t.refused, 'neutral')]} />
        {open.length && open.length < all.length ? <div className="cl-bar"><SegmentedControl label={t.view} value={show} onValueChange={(next) => setShow(next as 'open' | 'all')} options={[{ value: 'open', label: t.open }, { value: 'all', label: t.all }]} /></div> : null}
        {rows.length ? <DataTable<ClaimRecord> label={t.title} columns={columns} rows={rows} rowKey={(each) => each.id} openIn="sale" columnFilters={false} maxHeight="none" state="ready" onOpen={(each) => go('claims', each.id)} /> : <StateNotice kind="no-results" title={t.none} />}
      </>}
      <Opened open={at === 'new'} onClose={() => go('claims')} title={t.add}>{at === 'new' ? <NewClaim onDone={(id) => go('claims', id)} /> : null}</Opened>
      <Opened open={!!one} onClose={() => go('claims')} title={one?.words ?? ''}>{one ? <OneClaim one={one} /> : null}</Opened>
    </div>
  )
}
