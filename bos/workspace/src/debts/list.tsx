// Historical source recorded in partner.jsonl.
import { useState } from 'react'
import { Button, SearchInput, SegmentedControl, formatNumber } from '@siso-blocks/bos/ui'
import { DataTable, FilterGroup, FilterMenu, best, type DeskColumn } from '@siso-blocks/bos/desk'
import { useHouse, usePeople } from '../base/box.ts'
import { Nothing } from '../base/nothing.tsx'
import { Top, Two } from '../base/list.tsx'
import { ClosedTop } from '../base/reading.tsx'
import { to } from '../base/words.ts'
import { AGES, byAge, dueWhen, isOver, toCall, type Debtor } from './owed.ts'
import { LastSays, Late, Reach, WordSays } from './parts.tsx'
import { daysSays, fill, useMoney, useT, type T } from './say.ts'
import { useCallsClosed, useOwedClosed } from './use.ts'

type Props = { all: Debtor[]; today: string; week: number; away: number; open: string | null; onOpen(id: string): void }
type View = 'call' | 'word' | 'undated' | 'all'
const undated = (row: Debtor) => row.pieces.some(piece => !piece.due)

function breakdown(rows: Debtor[], key: 'kind' | 'whose', name = (key: string) => key) {
  const counts = new Map<string, number>()
  for (const row of rows) {
    const value = row[key]
    if (value) counts.set(value, 1 + (counts.get(value) ?? 0))
  }
  return Array.from(counts, ([value, count]) => ({ count, value, label: name(value) }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
}

function Summary({ all, today, away, week, onUndated }: Pick<Props, 'all' | 'today' | 'away' | 'week'> & { onUndated(): void }) {
  const { currency } = useHouse(), t = useT(), money = useMoney()
  const due = dueWhen(all, currency, today), sums = new Map<string, number>()
  for (const row of all) sums.set(row.currency, row.owes + (sums.get(row.currency) ?? 0))
  const amount = (n: number) => money(n, currency)
  const total = amount(sums.get(currency) ?? 0)
  sums.delete(currency)
  const others = Array.from(sums, ([code, n]) => money(n, code)).join(' + ')
  const count = all.length === 1 ? t.owedBy1 : fill(t.owedBy, { n: formatNumber(all.length) })
  const ages = byAge(all.flatMap(row => row.currency === currency ? row.pieces : []))
  const active = AGES.filter(age => ages[age] > 0), peak = Math.max(1, ...active.map(age => ages[age]))
  const line = [away > 0 && fill(t.away, { v: amount(away) }), week > 0 ? fill(t.came, { v: amount(week) }) : t.cameNone]
  const labels = { late: t.isLate, week: t.dueWeek, later: t.dueLater, undated: t.noDay }
  return <Top figure={total} says={[count, others && fill(t.plus, { v: others })].filter(Boolean).join(' ')} line={line.filter(Boolean).join(' · ')}
    parts={(['late', 'week', 'later', 'undated'] as const).map(id => ({
      id, says: labels[id], sum: due[id], shown: amount(due[id]), tone: id === 'late' ? 'crit' : id === 'week' ? 'warn' : 'neutral',
      ...(id === 'undated' ? { go: onUndated } : {}),
    }))}>
    {active.length ? <a aria-label={t.agesSums} href={to('debts', 'ages')} className="ws-owe-ages"><dl>
      {active.map(age => <div data-age={age} key={age}><dt>{t[age]}</dt><dd>{amount(ages[age])}</dd>
        <i aria-hidden="true"><i style={{ transform: 'scaleX(' + ages[age] / peak + ')' }} /></i></div>)}
    </dl></a> : undefined}
  </Top>
}

function useColumns(t: T, calls: boolean, person: (id?: string) => string) {
  const money = useMoney()
  function identity({ pieces, phone, kind, name }: Debtor) {
    const title = pieces.length !== 1 ? fill(t.papers, { n: pieces.length }) : pieces[0]!.number || t.paper
    return <Two top={name || '—'} who={name} under={[title, phone, kind].filter(Boolean).join(' · ')} />
  }
  function amount(one: Debtor) {
    const { currency, owes, over } = one
    return <span className="ws-owe-sum">{money(owes, currency)}
      {over > 0 && over < owes && <small>{fill(t.part, { v: money(over, currency) })}</small>}
      {isOver(one) && <small className="text-crit">{t.overLimit}</small>}
      <span className="md:hidden"><Reach one={one} /></span>
    </span>
  }
  function status(one: Debtor) {
    const detail = { days: one.late, undated: !one.pieces.some(p => p.due) }
    return <>
      <span className="max-md:hidden"><Late {...detail} short={daysSays(t, one.late)} /></span>
      <span className="ws-owe-dots md:hidden"><Late {...detail} />{calls && <><i><WordSays one={one} /></i><i><LastSays one={one} /></i></>}</span>
    </>
  }
  const cols: DeskColumn<Debtor>[] = [
    { id: 'who', cell: identity, value: row => row.name, header: t.customer },
    { id: 'owes', cell: amount, value: row => row.owes, header: t.owed, phone: 'end', sortable: true, numeric: true },
    { id: 'late', cell: status, value: row => row.late, header: t.late, phone: 'sub', sortable: true, numeric: true },
  ]
  if (calls) cols.push(
    { id: 'word', cell: one => <WordSays one={one} />, value: row => row.word?.on ?? null, header: t.promise, priority: 2, sortable: true },
    { id: 'last', cell: one => <LastSays one={one} />, value: row => row.last?.at ?? null, header: t.last, priority: 2, sortable: true },
  )
  return cols.concat([
    { id: 'whose', value: row => person(row.whose) || null, header: t.whose, priority: 3, sortable: true, cell: row => <span className="text-muted-foreground">{person(row.whose)}</span> },
    { id: 'reach', cell: one => <Reach one={one} />, header: <span className="sr-only">{t.reach}</span>, width: '88px', priority: 2, sortable: false },
  ])
}

export function List({ all, today, week, away, open, onOpen }: Props) {
  const t = useT(), users = usePeople(), { collections } = useHouse(), restricted = useOwedClosed(), calls = !useCallsClosed()
  const person = (id?: string) => id ? users.get(id)?.name ?? '' : ''
  const columns = useColumns(t, calls, person)
  const [query, search] = useState(''), [kind, byKind] = useState(''), [owner, byOwner] = useState(''), [selected, choose] = useState<View>('call')
  if (!all.length) return restricted ? <ClosedTop of={restricted} says={t.byAll} /> : <Nothing card="owl-closes-ledger" title={t.none} line={t.noneWhy} under scene="all-done" />
  const kinds = breakdown(all, 'kind'), hands = breakdown(all, 'whose', person)
  const count = Number(!!kind) + Number(!!owner), term = query.trim()
  const clear = () => { byKind(''); byOwner('') }
  const reset = (view: View) => { clear(); search(''); choose(view) }
  const hits = term ? best(term, all, row => ({ label: row.name, codes: [row.phone, ...row.pieces.map(p => p.number)] })) : all
  const found = hits.filter(row => (!kind || kind === row.kind) && (!owner || owner === row.whose))
  const groups = new Map<View, Debtor[]>()
  if (calls) {
    groups.set('call', found.filter(row => toCall(row, today, collections)))
    groups.set('word', found.filter(row => row.word))
  }
  if (all.some(undated)) groups.set('undated', found.filter(undated))
  groups.set('all', found)
  const view = groups.has(selected) ? selected : 'all'
  const options = Array.from(groups, ([value, rows]) => ({ value, label: t[value] + ' ' + formatNumber(rows.length) }))
  const empty = term || count ? { title: t.noMatch, action: <Button size="sm" variant="outline" onClick={() => reset('all')}>{t.clear}</Button> }
    : { title: view === 'word' ? t.noWord : t.noCall, why: view === 'word' ? undefined : t.noCallWhy, action: <Button size="sm" variant="outline" onClick={() => choose('all')}>{t.seeAll}</Button> }
  return <section className="ws-owe-view">
    {restricted ? <ClosedTop of={restricted} says={t.byAll} /> : <Summary all={all} week={week} away={away} today={today} onUndated={() => reset('undated')} />}
    <div role="group" aria-label={t.find} className="dk-tools ws-work-line">
      <SearchInput label={t.search} placeholder={t.searchHint} value={query} onValueChange={search} />
      {groups.size > 1 && <span className="ws-work-slide"><SegmentedControl options={options} label={t.filter} value={view} onValueChange={key => choose(key as View)} /></span>}
      {(kinds.length > 1 || hands.length > 1) && <FilterMenu onClear={clear} count={count}>
        {kinds.length > 1 && <FilterGroup options={kinds} onValueChange={byKind} value={kind} name={t.kind} />}
        {hands.length > 1 && <FilterGroup options={hands} onValueChange={byOwner} value={owner} name={t.whose} />}
      </FilterMenu>}
    </div>
    <DataTable<Debtor> columns={columns} rows={groups.get(view)!} empty={empty} rowKey={row => row.id} activeKey={open} onOpen={row => onOpen(row.id)}
      label={t.list} openIn="who" columnFilters={false} state="ready" maxHeight="none" />
  </section>
}
