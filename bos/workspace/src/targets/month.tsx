// origin: siso build. The targets of one month: how many posts are out of how many, and a line for each account.
import { useMemo, useState } from 'react'
import { useNow } from '@siso-blocks/bos'
import { DataTable, type DeskColumn } from '@siso-blocks/bos/desk'
import { Button, formatNumber, StatusBadge } from '@siso-blocks/bos/ui'
import { useAll, useHouse } from '../base/box.ts'
import { useClients } from '../base/clients.tsx'
import { Top, Two } from '../base/list.tsx'
import { fill } from '../base/money-say.ts'
import { MonthPick, monthOf, monthSays } from '../base/month-pick.tsx'
import { Nothing } from '../base/nothing.tsx'
import { go } from '../base/words.ts'
import { Filled, zoneOf } from './filled.tsx'
import { goingIn, type Going } from './look.ts'
import { PACE_TONE, useT } from './words.ts'
import { outInWeek } from './kept.ts'

export function Targets({ onAdd }: { onAdd: () => void }) {
  const t = useT(), house = useHouse(), { name } = useClients(), targets = useAll('posttarget'), posts = useAll('clientpost'), accounts = useAll('viewaccount'), snaps = useAll('viewsnap'), now = useNow(60_000), here = monthOf(now, zoneOf(house.zone)), [month, setMonth] = useState(here)
  const { all, out, many } = useMemo(() => goingIn(month, targets, posts, accounts, snaps, now), [month, targets, posts, accounts, snaps, now]), handle = (id: string) => accounts.find((one) => one.id === id)?.handle ?? ''
  if (!targets.length) return <Nothing under scene="road-map" title={t.empty} line={t.emptyLine}><Button onClick={onAdd}>{t.addTarget}</Button></Nothing>
  const columns: DeskColumn<Going>[] = [
    { id: 'client', header: t.client, sortable: false, value: ({ one }) => name(one.client), cell: ({ one }) => <Two top={name(one.client)} under={[handle(one.account), one.week && one.month === here ? fill(t.thisWeek, { a: outInWeek(one, posts, snaps, now), b: one.week }) : '', one.words].filter(Boolean).join(' · ')} /> },
    { id: 'bar', header: t.tabPosts, sortable: false, priority: 2, cell: ({ report }) => <Filled bps={report.completionBps} label={fill(t.progress, { a: report.counted, b: report.target })} /> },
    { id: 'pace', header: t.state, sortable: false, value: ({ report }) => t[report.pacing.status], cell: ({ report }) => <StatusBadge tone={PACE_TONE[report.pacing.status]}>{t[report.pacing.status]}</StatusBadge> },
    { id: 'out', header: t.published, sortable: true, numeric: true, phone: 'end', value: ({ report }) => report.counted, cell: ({ report }) => <b className="tg-sum">{formatNumber(report.counted)} / {formatNumber(report.target)}</b> },
  ]
  return <>
    <div className="tg-pick"><MonthPick value={month} now={here} ahead={3} onPick={setMonth} /></div>
    <Top figure={formatNumber(out)} says={fill(t.out, { n: formatNumber(many), month: monthSays(month) })} />
    {all.length ? <DataTable<Going> label={t.title} columns={columns} rows={all} rowKey={({ one }) => one.id} openIn="client" columnFilters={false} maxHeight="none" state="ready" onOpen={({ one }) => go('targets', one.id)} /> : <p className="ws-none">{t.empty}</p>}
  </>
}
