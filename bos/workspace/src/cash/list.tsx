// Historical source recorded in partner.jsonl.
import { useMemo, useState } from 'react'
import { Button, SearchInput, StateNotice, formatNumber, matches } from '@siso-blocks/bos/ui'
import { DataTable, EmptyLine, HelpNote, Notice, Period, useMedia, usePageBar, type DeskColumn, type PeriodDays } from '@siso-blocks/bos/desk'
import { Landmark, Pencil, Store, Undo2 } from 'lucide-react'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Top, Two } from '../base/list.tsx'
import { ClosedTop } from '../base/reading.tsx'
import { Views } from '../base/views.tsx'
import { words } from '../base/words.ts'
import { askedFrom, rowShown, shownIn } from '../proof/papers.ts'
import { reasonSays } from '../proof/reasons.ts'
import { BOOKS, useClosed } from '../roles/sees.ts'
import { useT as useProof } from '../proof/say.ts'
import { inDays } from '../money/sums.ts'
import { Places } from './boxes.tsx'
import { between, both, centsIn, leftOn, sumsOf, type Book, type Row, type Where } from './book.ts'
import { day, fill, kindSays, nameOf, shortDay, useMoney, useSigned, useT, whereSays } from './say.ts'

interface Props {
  book: Book; days: PeriodDays; setDays(value: PeriodDays): void
  open: string | null; onOpen(key: string): void; onOpening(): void; onSafe(): void
}
type Filter = Where | '' | 'missing' | 'back'
const funds = ['cash', 'bank'] as const
const reversed = (row: Row) => !!(row.taken || row.takes)
const useGuide = words(
  { note: 'To correct an entry, reverse it. Both the original and today’s adjustment stay in the book.' },
  { note: 'Khi cần sửa, hãy ghi bút toán đảo. Sổ giữ cả dòng gốc và dòng điều chỉnh hôm nay.' },
)

function useColumns(fund: Where | undefined, balances: boolean) {
  const t = useT(), house = useHouse(), money = useMoney(), signed = useSigned()
  const compact = useMedia('(max-width: 1023.98px)')
  function description(row: Row) {
    const title = nameOf(t, row)
    const Icon = reversed(row) ? Undo2 : row.hand ? Pencil : row.to || row.where === 'bank' ? Landmark : Store
    const prefix = row.taken ? t.taken : row.takes ? reasonSays(house, row.reason) ?? t.takes : ''
    const details = new Set([kindSays(t, row), row.hand && row.words !== row.heap && row.heap, !title.includes(row.number) && row.number])
    details.delete(title)
    const caption = [prefix, ...details].filter(Boolean).join(' · ')
    return <Two {...(row.who ? { who: row.who } : { mark: <Icon /> })} top={<span data-off={row.taken ? '' : undefined}>{title}</span>}
      under={<><span className="md:hidden">{shortDay(row.day)} · {whereSays(t, row)} · </span>{caption}</>} />
  }
  const amount = (row: Row) => !fund && row.to ? 0 : centsIn(row, fund)
  const balance = ({ left }: Row) => left ? (fund ? left[fund] : both(left)) : null
  const columns: DeskColumn<Row>[] = [
    { id: 'what', header: t.what, cell: description, value: row => nameOf(t, row) },
    { id: 'day', priority: 2, header: t.date, sortable: true, value: row => row.day, cell: row => <span className="tabular-nums text-muted-foreground">{day(row.day)}</span> },
  ]
  if (!fund) columns.push({ id: 'where', priority: 2, header: t.where, value: row => whereSays(t, row), cell: row => <span className="text-muted-foreground">{whereSays(t, row)}</span> })
  columns.push({ id: 'amount', sortable: true, numeric: true, phone: 'end', header: t.amount, value: amount,
    cell: row => <span className="ws-cash-sum" data-off={row.taken ? '' : undefined} data-in={amount(row) > 0 ? '' : undefined}>{!fund && row.to ? signed(Math.abs(row.cents), true) : signed(amount(row))}</span> })
  if (balances && !compact) columns.push({ id: 'left', sortable: false, numeric: true, header: t.left, value: balance, cell: row => {
    const left = balance(row)
    return <span className="text-muted-foreground tabular-nums">{left === null ? '—' : money(left)}</span>
  } })
  return columns
}

export function List({ book, days, setDays, onSafe, onOpening, open, onOpen }: Props) {
  const t = useT(), proof = useProof(), money = useMoney(), bar = usePageBar(), guide = useGuide()
  const box = useBox(), exceptions = useAll('odd'), closed = useClosed(BOOKS, true)
  const [query, search] = useState(''), [filter, choose] = useState<Filter>('')
  const fund = filter === 'cash' || filter === 'bank' ? filter : undefined
  const columns = useColumns(fund, !!book.opens && !closed)
  const today = inDays(0), current = days.to >= today, total = current ? book.now : leftOn(book, days.to)
  const period = useMemo(() => between(book.rows, days.from, days.to), [book, days])
  const missing = useMemo(() => {
    const start = askedFrom(box, today), proofOf = rowShown(shownIn(box))
    return new Set(period.filter(row => row.day >= start && proofOf(row) === 'missing'))
  }, [box, exceptions, period, today])
  const rows = period.filter(row => {
    if (fund && row.where !== fund && row.to !== fund) return false
    if (filter === 'back' && !reversed(row)) return false
    if (filter === 'missing' && !missing.has(row)) return false
    return matches(query, row.words, row.who, row.number, row.heap ?? '', kindSays(t, row))
  })
  const options = [{ value: '', label: t.all }]
  if (missing.size || filter === 'missing') options.push({ value: 'missing', label: proof.missing + ' ' + formatNumber(missing.size) })
  for (const value of funds) options.push({ value, label: t[value] })
  if (filter === 'back' || period.some(reversed)) options.push({ value: 'back', label: proof.back })
  function summary() {
    if (closed) return <ClosedTop of={closed} says={t.haveNow} />
    if (!book.opens) return <Notice action={<Button onClick={onOpening} size="sm" variant="outline">{t.setOpening}</Button>}>{t.noOpening}</Notice>
    if (!total) return null
    const sums = sumsOf(rows, fund), scale = Math.max(1, sums.in, sums.out)
    const range = days.from ? ' · ' + shortDay(days.from) + ' – ' + shortDay(current ? today : days.to) : ''
    const parts = funds.map(id => ({ id, sum: total[id], shown: money(total[id]), says: id === 'cash' ? t.inCash : t.atTheBank,
      tone: id === 'cash' ? 'info' as const : 'action' as const, go: () => choose(fund === id ? '' : id) }))
    const warning = parts.filter(p => p.sum < 0).map(p => <b key={p.id} className="text-crit">{p.says}: {p.shown} </b>)
    return <Top parts={parts} says={current ? t.haveNow : fill(t.haveOn, { d: day(days.to) })} figure={money(both(total))}
      line={<>{warning}<span className="md:hidden">{fill(t.sums, { in: money(sums.in), out: money(sums.out) })}</span></>}>
      <dl className="ws-cash-flow">{(['in', 'out'] as const).map(key => <div data-is={key} key={key}>
        <dt>{key === 'in' ? t.cameIn : t.wentOut}{range}</dt><dd>{money(sums[key])}</dd>
        <i aria-hidden="true"><i style={{ transform: 'scaleX(' + Math.max(0, sums[key]) / scale + ')' }} /></i>
      </div>)}</dl>
    </Top>
  }
  const reset = () => { choose(''); search('') }
  const empty = period.length ? <StateNotice kind="no-results" title={t.noMatch} action={<Button size="sm" onClick={reset} variant="outline">{t.clear}</Button>} /> : <EmptyLine>{t.none}</EmptyLine>
  return <section className="ws-cash-view">
    {bar && <HelpNote>{guide.note}</HelpNote>}
    {summary()}
    {book.opens && current && <Places onSafe={onSafe} />}
    <div role="group" aria-label={t.find} className="dk-tools ws-work-line">
      <SearchInput label={t.search} placeholder={t.searchHint} value={query} onValueChange={search} className="ws-work-long" />
      <div className="ws-work-slide ws-work-long"><Views options={options} value={filter} label={t.where} onValueChange={value => choose(value as Filter)} /></div>
      <Period value={days} onValueChange={setDays} label={t.when} />
    </div>
    {rows.length ? <DataTable<Row> rows={rows} label={t.book} activeKey={open} columns={columns} columnFilters={false} openIn="what" state="ready" maxHeight="none"
      rowKey={row => row.key} empty={{ title: t.none }} onOpen={row => onOpen(row.key)} /> : empty}
    {!!book.others && <p className="ws-cash-note">{fill(t.others, { n: formatNumber(book.others) })}</p>}
  </section>
}
