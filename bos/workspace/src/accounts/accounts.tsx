// uihub: accounts
import { useState } from 'react'
import { ArrowUpRight, Bot, KeyRound } from 'lucide-react'
import { DataTable } from '@siso-blocks/bos/desk'
import { SearchInput } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, useMe, usePeople } from '../base/box.ts'
import { FirmLogo } from '../base/firm.tsx'
import { Head } from '../base/parts.tsx'
import { PageTabs, Top, Two } from '../base/list.tsx'
import { Nothing } from '../base/nothing.tsx'
import { Opened } from '../base/opened.tsx'
import { fold, go, to } from '../base/words.ts'
import { keeps, mayUse } from '../logins/logins.ts'
import { minor } from '../money/sums.ts'
import type { Desk } from './contract.ts'
import { Detail } from './detail.tsx'
import { lines, totals, type Line } from './summary.ts'
import { useDesk } from './use-screen.ts'
import { useT } from './words.ts'
import './accounts.css'

const offline: Desk = { online: false, costs: [] }
export default function Accounts({ path: [first, second] }: { path: string[] }) {
  const box = useBox(), t = useT(), me = useMe(), people = usePeople(), house = useHouse()
  const records = useAll('accounts'), logins = useAll('login').filter(one => mayUse(box, one, me))
  const api = box.source.accounts, desk = useDesk(api, offline, records, me.id), [query, search] = useState('')
  const { rows, idle, seats, next } = lines(logins, records, desk.costs, Date.now())
  const tab = first === 'idle' || first === 'seats' ? first : 'all'
  const shown = tab === 'all' ? rows : tab === 'idle' ? idle : seats
  const picked = rows.find(one => one.id === (tab === 'all' ? first : second))
  const owner = (row: Line) => people.get(row.login.by)?.name ?? '—'
  const matches = shown.filter(row => fold([row.login.name, row.login.user, row.meta?.client, owner(row)].join(' ')).includes(fold(query.trim())))
  const amount = (row: Line) => row.cost ? minor(row.cost.monthly, row.cost.currency) : row.meta?.seat?.unit === 'money' ? t.metered : '—'
  const sum = (list: Line[]) => Array.from(totals(list), ([currency, n]) => minor(n, currency)).join(' + ') || '—'
  const date = (day?: string | null) => day ? new Date(day + 'T12:00:00Z').toLocaleDateString(house.lang === 'vi' ? 'vi-VN' : 'en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }) : '—'
  const goTo = (id?: string) => go('accounts', tab === 'all' ? undefined : tab, id)
  const requests = rows.filter(row => row.meta?.request?.state === 'waiting' && row.meta.request.until > Date.now() && keeps(row.login, me))
  const [launch, press] = useState<string>()
  return <div className="ws-sheet ws-work ws-accounts">
    <Head title={t.title}>{!desk.online && <span className="ac-off">{t.offline}</span>}</Head>
    {!rows.length ? <><Nothing scene="locked" under title={t.empty} line={t.emptyLine}/><a href={to('people', 'logins')}>{t.manage}</a></> : <>
      <div className="ac-overview">
        <Top figure={sum(rows)} says={t.fixed} line={desk.lost ? t.unknown : undefined}/>
        <div className="ac-glance">
          <button disabled={!next} onClick={() => goTo(next?.id)}><span>{t.next}</span><b>{next ? [next.login.name, amount(next), date(next.cost?.renew)].join(' · ') : t.none}</b></button>
          <a href={to('accounts', 'idle')}><span>{t.unused}</span><b>{idle.length} · {sum(idle)}</b></a>
        </div>
      </div>
      {requests.map(row => <button key={row.id} className="ac-request" onClick={() => goTo(row.id)}><Bot size={18}/>{people.get(row.meta!.request!.agent)?.name} {t.request} · {row.login.user}<ArrowUpRight size={18}/></button>)}
      <PageTabs label={t.title} at={tab} all={[{ id: 'all', label: t.all + ' ' + rows.length, href: to('accounts') },
        { id: 'seats', label: t.seats + ' ' + seats.length, href: to('accounts', 'seats') },
        { id: 'idle', label: t.idle + ' ' + idle.length, href: to('accounts', 'idle') }]}/>
      <div className="ac-index"><SearchInput label={t.search} placeholder={t.search} value={query} onValueChange={search}/>
      {matches.length ? <DataTable<Line> label={t.title} rows={matches} rowKey={row => row.id} columnFilters={false} maxHeight="none" pageSize={50} state="ready" openIn="name" onOpen={row => goTo(row.id)}
        columns={[
          { id: 'name', header: t.account, value: row => row.login.name, cell: row => <Two top={row.login.name} under={row.login.user} mark={<FirmLogo name={row.login.name} url={row.login.url} else={row.meta?.seat ? <Bot/> : <KeyRound/>}/>}/> },
          { id: 'owner', header: t.owner + ' · ' + t.client, phone: 'line', value: owner, cell: row => <Two top={owner(row)} under={row.meta?.client || house.name}/> },
          { id: 'date', header: tab === 'idle' ? t.last : t.renewal, phone: 'named', value: row => tab === 'idle' ? row.since : row.cost?.renew ?? '', cell: row => tab === 'idle' ? (row.meta?.last ? date(new Date(row.since).toISOString().slice(0,10)) : t.never) : date(row.cost?.renew) },
          { id: 'cost', header: t.monthly, numeric: true, phone: 'end', value: row => row.cost?.monthly ?? null, cell: row => <b>{amount(row)}</b> },
          ...(desk.online ? [{ id: 'open', header: t.open, sortable: false, cell: (row: Line) => row.login.set && (!row.meta?.seat || row.meta.seat.employee === me.id)
            ? <button className="ws-quiet ac-go" data-row-go="" onClick={event => { event.stopPropagation(); press(row.id); goTo(row.id) }}>{t.open}<ArrowUpRight size={16}/></button> : null }] : []),
        ]}/> : <p role="status">{t.noMatch}</p>}
      </div>
    </>}
    <Opened open={!!picked} title={picked?.login.name ?? t.title} description={picked?.login.user} onClose={() => { press(undefined); goTo() }}>
      {picked && <Detail key={picked.id + me.id} row={picked} cost={amount(picked)} renewal={date(picked.cost?.renew)} online={desk.online}
        launch={launch === picked.id} consumed={() => press(undefined)}/>}
    </Opened>
  </div>
}
