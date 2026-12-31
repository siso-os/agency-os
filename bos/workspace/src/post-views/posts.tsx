// origin: siso build. One client, one month: what all posts were seen, then every post by how much it gained.
import { useMemo, useState } from 'react'
import { DataTable, type DeskColumn } from '@siso-blocks/bos/desk'
import { formatNumber } from '@siso-blocks/bos/ui'
import { useAll, useHouse } from '../base/box.ts'
import { ClientPick, useClients } from '../base/clients.tsx'
import { Top, Two } from '../base/list.tsx'
import { fill } from '../base/money-say.ts'
import { MonthPick, monthOf, monthSays } from '../base/month-pick.tsx'
import { go } from '../base/words.ts'
import { resolveMonthWindow } from '../targets/index.ts'
import { monthOfClient, type PostLine } from './look.ts'
import { useT } from './words.ts'

export function Posts({ client }: { client: string }) {
  const t = useT(), house = useHouse(), { list } = useClients(), accounts = useAll('viewaccount'), snaps = useAll('viewsnap'), zone = house.zone || Intl.DateTimeFormat().resolvedOptions().timeZone, now = monthOf(Date.now(), zone), [month, setMonth] = useState(now)
  const { totals, posts } = useMemo(() => { const { startMs, endMs } = resolveMonthWindow(month, zone); return monthOfClient(accounts, snaps, client, startMs, endMs) }, [accounts, snaps, client, month, zone])
  // A post we made ourselves is called by its own words; of any other only the code on its account is known.
  const ours = useAll('clientpost'), words = useMemo(() => new Map(ours.map((one) => [`${one.account} ${one.post}`, one.words])), [ours])
  const top = (one: PostLine) => { const said = words.get(one.id), called = said || one.post, code = said ? {} : { translate: 'no' as const }; return one.link ? <a className="pv-link" href={one.link} target="_blank" rel="noreferrer" {...code}>{called}</a> : <span {...code}>{called}</span> }
  const columns: DeskColumn<PostLine>[] = [
    { id: 'post', header: t.post, sortable: false, value: (one) => words.get(one.id) || one.post, cell: (one) => <Two top={top(one)} under={`${one.account} · ${fill(t.readings, { n: one.readings })}`} /> },
    { id: 'likes', header: t.liked, sortable: true, numeric: true, priority: 2, value: (one) => one.likes, cell: (one) => formatNumber(one.likes) },
    { id: 'views', header: t.gained, sortable: true, numeric: true, phone: 'end', value: (one) => one.views, cell: (one) => <b className="pv-sum">{formatNumber(one.views)}</b> },
  ]
  return <>
    <div className="pv-pick"><ClientPick always list={list} value={client} onPick={(id) => { if (id) go('post-views', id) }} /><MonthPick value={month} now={now} onPick={setMonth} /></div>
    <div className="pv-month">
      <Top apart figure={formatNumber(totals.views)} says={fill(t.viewsIn, { month: monthSays(month) })} parts={[{ id: 'likes', sum: totals.likes, shown: formatNumber(totals.likes), says: t.likes, tone: 'action' }, { id: 'comments', sum: totals.comments, shown: formatNumber(totals.comments), says: t.comments, tone: 'info' }, { id: 'shares', sum: totals.shares, shown: formatNumber(totals.shares), says: t.shares, tone: 'ok' }]} />
      {posts.length ? <DataTable<PostLine> label={t.tabPosts} columns={columns} rows={posts} rowKey={(one) => one.id} columnFilters={false} maxHeight="none" pageSize={50} state="ready" /> : <p className="ws-none">{t.noViews}. {t.noViewsLine}</p>}
    </div>
  </>
}
