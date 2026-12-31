// origin: a partner's rules on our page. Every invoice and every order of some days, and whether its money was seen to come: who, how it was paid, when it came,
// how it stands and how much, with a button only where a hand is needed. It opens on what is to be done. The rest of a paper is on its own page.
import { useMemo, useRef, useState } from 'react'
import { Button, SearchInput, SegmentedControl, StateNotice, formatNumber, matches } from '@siso-blocks/bos/ui'
import { DataTable, FilterGroup, FilterMenu, Period, periodDays, type DeskColumn, type PeriodDays } from '@siso-blocks/bos/desk'
import { useBox, useHouse, usePeople } from '../base/box.ts'
import { Top } from '../base/list.tsx'
import { Nothing } from '../base/nothing.tsx'
import { ClosedTop } from '../base/reading.tsx'
import { go } from '../base/words.ts'
import { inDays, major } from '../money/sums.ts'
import { looseOf, yetToMatch, type Paper } from './check.ts'
import { mayPass } from './odd.ts'
import { canReceive } from './received.ts'
import { useApprove } from './rec-paper.tsx'
import { StateSays, Whose, paidOf, placeSays, stateOf, waysSay } from './rec-row.tsx'
import { BOOKS, useClosed } from '../roles/sees.ts'
import { day, fill, useMoney, useT } from './rec-say.ts'
import { save, sheetOf, usePapers } from './rec-use.ts'

const VIEWS = ['todo', 'wait', 'odd', 'done', 'all'] as const
type View = (typeof VIEWS)[number]
/** `todo`: a hand has something to say of it. `wait`: nobody has, for now: it is not paid, or its money is on its way. */
const viewOf = (one: Paper): View => (one.state === 'guess' || (one.state === 'open' && one.because === 'bank') ? 'todo' : one.state === 'open' ? 'wait' : one.state)
/** The papers of these days, what they are narrowed by, and how to take them out as a file. */
export function useTable() {
  const { all: every, today } = usePapers(), t = useT(), people = usePeople(), [days, setDays] = useState<PeriodDays>(() => periodDays('month', inDays(0))), [asked, setAsked] = useState(''), [picked, setView] = useState<View | null>(null), [sold, setSold] = useState(''), [way, setWay] = useState(''), [paid, setPaid] = useState('')
  const all = useMemo(() => every.filter((one) => one.day >= days.from && one.day <= days.to), [every, days]), found = all.filter((one) => (!sold || one.sold === sold) && (!way || one.ways.includes(way as never)) && (!paid || paidOf(one) === paid) && matches(asked, one.number, one.who, one.away?.holder ?? '')), view = asked.trim() && !picked ? 'all' : picked ?? (all.some((one) => viewOf(one) === 'todo') ? 'todo' : 'all'), rows = view === 'all' ? found : found.filter((one) => viewOf(one) === view)
  const table = useRef<HTMLElement>(null), [paste, setPaste] = useState<Paper[]>()
  // The table owns sorting and pagination. Freeze exactly this page in its rendered order when opening the drawer.
  const openPaste = () => {
    const byKey = new Map(rows.map(one => [one.key, one]))
    const visible = Array.from(table.current?.querySelectorAll<HTMLElement>('[data-paper-key]') ?? [])
      .flatMap(cell => byKey.get(cell.dataset.paperKey!) ?? []).filter(canReceive)
    if (visible.length) setPaste(visible)
  }
  const filename = [t.file, days.from, days.to].join(' ')
  // A column owns its conversion, so an inserted text column can never turn an invoice number into money.
  const fields = {
    no: (p: Paper) => p.number,
    who: (p: Paper) => p.who || t.walkIn,
    left: (p: Paper) => p.owes,
    pays: (p: Paper) => t[paidOf(p)],
    way: (p: Paper) => waysSay(t, p),
    away: (p: Paper) => p.away?.cents,
    match: (p: Paper) => t[stateOf(p).key],
    came: (p: Paper) => p.came,
    place: (p: Paper) => placeSays(t, p, id => people.get(id)?.name ?? ''),
    here: (p: Paper) => p.here,
    diff: (p: Paper) => p.diff,
    note: (p: Paper) => p.pieces.flatMap(({ shown }) => shown?.by === 'odd' ? shown.odd.why : []).join(' · '),
  }
  const head = (Object.keys(fields) as (keyof typeof fields)[]).map(key => t[key])
  const cells = (numeric: boolean) => rows.map(row => Object.values(fields).map(read => {
    const value = read(row)
    if (typeof value !== 'number') return value ?? ''
    const printed = major(value, row.currency)
    return numeric && printed ? Number(printed) : printed
  }))
  const out = () => save(filename, sheetOf(head, cells(false).map(row => row.map(String))))
  const excel = async () => {
    const { xlsxOf } = await import('../books/xlsx.ts')
    const body = cells(true)
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([xlsxOf(t.file, head, body, Date.now())], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
    link.download = filename + '.xlsx'
    link.click()
    URL.revokeObjectURL(link.href)
  }
  return { every, all, found, rows, today, days, setDays, asked, setAsked, view, setView, sold, setSold, way, setWay, paid, setPaid, out, excel, table, openPaste, paste, setPaste }
}
export function Table({ of }: { of: ReturnType<typeof useTable> }) {
  const box = useBox(), t = useT(), closed = useClosed(BOOKS, true), unmatched = useClosed(['entry'], true), money = useMoney(), { currency } = useHouse(), approve = useApprove(), { rows, found, all, view } = of, picked = [of.sold, of.way, of.paid].filter(Boolean).length, clear = () => { of.setSold(''); of.setWay(''); of.setPaid('') }
  const sums = yetToMatch(all, currency), open = sums.guess + sums.wait + sums.lost, sum = (cents: number) => money(cents, currency)
  const columns: DeskColumn<Paper>[] = [
    { id: 'who', header: t.paperOf, sortable: true, value: (one) => one.who || one.number, cell: (one) => <span data-paper-key={one.key}><Whose one={one} /></span> },
    { id: 'way', header: t.way, priority: 3, sortable: true, value: (one) => waysSay(t, one) || null, cell: (one) => <span className="text-muted-foreground">{waysSay(t, one) || '—'}</span> },
    { id: 'came', header: t.gotDay, priority: 2, sortable: true, value: (one) => one.came ?? null, cell: (one) => <span className="text-muted-foreground tabular-nums">{one.came ? day(one.came) : '—'}</span> },
    { id: 'state', header: t.state2, phone: 'sub', sortable: true, value: (one) => t[stateOf(one).key], cell: (one) => <StateSays one={one} /> },
    { id: 'amount', header: t.amount, numeric: true, sortable: true, phone: 'end', value: (one) => one.worth, cell: (one) => <span className="ws-rec-sum">{money(one.worth, one.currency)}{one.diff && !one.owes ? <small className={one.diff < 0 ? 'text-crit' : undefined}>{fill(one.diff < 0 ? t.less : t.more2, { v: money(Math.abs(one.diff), one.currency) })}</small> : null}</span> },
    ...(rows.some((one) => viewOf(one) === 'todo') ? [{ id: 'do', header: <span className="sr-only">{t.toDo}</span>, sortable: false, width: '150px', phone: 'sub', cell: (one: Paper) => (one.guess ? <span className="ws-rec-act"><Button size="sm" variant="outline" onClick={() => approve(one)}>{t.approve}</Button></span> : mayPass(box) && looseOf(one).length ? <span className="ws-rec-act"><Button size="sm" variant="outline" onClick={() => go('bank', 'paper', one.key, 'let')}>{t.letIt}</Button></span> : null) } satisfies DeskColumn<Paper>] : []),
  ]
  // Without the lines of the bank every paper of ours would look as if no money had come for it.
  if (unmatched) return <section ref={of.table} className="ws-rec-view"><ClosedTop says={t.notSeen2} of={unmatched} /></section>
  return (
    <section ref={of.table} className="ws-rec-view">
      {closed ? <ClosedTop says={t.notSeen2} of={closed} /> : all.length ? <Top figure={sum(open || sums.done)} says={open ? t.notSeen2 : t.allSeen} parts={open ? [{ id: 'guess', sum: sums.guess, shown: sum(sums.guess), says: t.pGuess, tone: 'action' }, { id: 'wait', sum: sums.wait, shown: sum(sums.wait), says: t.pWait, tone: 'neutral' }, { id: 'lost', sum: sums.lost, shown: sum(sums.lost), says: t.pLost, tone: 'crit' }] : []} line={open && sums.done ? fill(t.isMatched, { v: sum(sums.done) }) : undefined} /> : null}
      <div className="dk-tools ws-work-line" role="group" aria-label={t.find}>
        <SearchInput value={of.asked} onValueChange={of.setAsked} label={t.search} placeholder={t.searchHint} />
        <span className="ws-work-slide"><SegmentedControl label={t.state} value={view} onValueChange={(to) => of.setView(to as View)} options={VIEWS.filter((value) => value === 'all' || value === view || found.some((one) => viewOf(one) === value)).map((value) => ({ value, label: `${t[value]} ${formatNumber(value === 'all' ? found.length : found.filter((one) => viewOf(one) === value).length)}` }))} /></span>
        <Period label={t.when} value={of.days} onValueChange={of.setDays} />
        <FilterMenu count={picked} onClear={clear}>
          <FilterGroup name={t.kind} all={t.all} value={of.sold} onValueChange={of.setSold} options={(['till', 'order', 'bill'] as const).map((value) => ({ value, label: t[value] }))} />
          <FilterGroup name={t.way} all={t.all} value={of.way} onValueChange={of.setWay} options={(['cash', 'card', 'transfer', 'other'] as const).map((value) => ({ value, label: t[value] }))} />
          <FilterGroup name={t.paidIs} all={t.all} value={of.paid} onValueChange={of.setPaid} options={(['pAll', 'pPart', 'pNone', 'pAway', 'pBack'] as const).map((value) => ({ value, label: t[value] }))} />
        </FilterMenu>
      </div>
      {!all.length ? closed ? null : <Nothing under scene="finding-nothing" title={t.none} line={t.noneWhy} />
        : !rows.length && (of.asked.trim() || picked) ? <StateNotice kind="no-results" title={t.noMatch} action={<Button variant="outline" size="sm" onClick={() => { of.setAsked(''); of.setView('all'); clear() }}>{t.clear}</Button>} />
          : !rows.length && view === 'todo' ? <Nothing card="owl-closes-ledger" under scene="all-done" title={t.nothingToDo} line={t.nothingWhy} />
            : <DataTable<Paper> label={t.papers} rows={rows} columns={columns} rowKey={(one) => one.key} openIn="who" columnFilters={false} stickyStart maxHeight="65vh" state="ready" onOpen={(one) => go('bank', 'paper', one.key)} empty={{ title: t.nothingToDo, why: view === 'todo' ? t.nothingWhy : undefined }} />}
    </section>
  )
}
