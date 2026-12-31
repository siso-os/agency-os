// origin: a partner's screen, taken over as code and set on the box. Suppliers' invoices: one place to put a file in, and under it every paper with what it
// still needs. A paper nobody can read stays here with its file, so none is lost.
import { useMemo, useState } from 'react'
import { FileUp } from 'lucide-react'
import { Button, SearchInput, SegmentedControl, StateNotice, Textarea, formatNumber, useToast } from '@siso-blocks/bos/ui'
import { DataTable, FilterGroup, FilterMenu, best, type DeskColumn } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Two } from '../base/list.tsx'
import type { Invoice, InvoiceRead } from '../base/model.ts'
import { Nothing } from '../base/nothing.tsx'
import { ClosedTop } from '../base/reading.tsx'
import { useClosed } from '../roles/sees.ts'
import { MOST_FILE, bought, bringPaper, known, matchOf, saysOf, stopsOf, sumsOf, type Matched, type Stop } from './papers.ts'
import { useP, type P } from './paper-say.ts'
import { day, fill, sum } from '../base/money-say.ts'
import type { May } from '../buying/use.ts'

export interface Sheet { paper: Invoice; read?: InvoiceRead; matched: Matched; stops: Stop[] }
/** Every paper with what is on it and what it needs, the newest first. */
export function usePapers(may: May): Sheet[] {
  const box = useBox(), papers = useAll('invoice'), rows = useAll('row'), tables = useAll('table'), pairs = useAll('pair'), buys = useAll('buy')
  return useMemo(() => { if (!papers.length) return []; const has = known(box); return [...papers].sort((a, z) => z.at - a.at).map((paper) => { const read = saysOf(paper), matched = matchOf(box, paper, has); return { paper, ...(read ? { read } : {}), matched, stops: stopsOf(box, paper, matched, may.money) } }) }, [box, papers, rows, tables, pairs, buys, may.money])
}
export const isDone = ({ stops }: Pick<Sheet, 'stops'>) => stops[0]?.why === 'done' || stops[0]?.why === 'off'
export const toDo = (all: readonly Sheet[]) => all.filter((one) => !isDone(one))
/** What it needs first, in a word or two; red only for what is wrong with it. */
export function needs(t: P, box: ReturnType<typeof useBox>, { paper, read, stops: [stop] }: Sheet): { says: string; bad?: boolean; quiet?: boolean } {
  if (!stop) return { says: t.ready }
  const n = 'n' in stop ? formatNumber(stop.n) : ''
  switch (stop.why) {
    case 'done': return { says: fill(t.isDone, { n: bought(box, paper)?.number ?? '' }), quiet: true }
    case 'off': return { says: t.isOff, quiet: true }
    case 'things': return { says: stop.n === 1 ? t.thingsOne : fill(t.things, { n }) }
    case 'packs': return { says: fill(t.packs, { n }), bad: true }
    case 'money': return { says: fill(t.money, { c: read?.currency ?? '' }), bad: true }
    case 'twice': case 'sums': case 'layout': return { says: t[stop.why], bad: true }
    case 'total': return { says: t.noTotal }
    case 'day': return { says: t.noDay }
    default: return { says: t[stop.why] }
  }
}
export const nameOfPaper = ({ paper, read, matched }: Sheet) => matched.from?.name || read?.who || paper.name

/** One place for a file, dropped or chosen, and the words of one that is no file. */
function PutIn({ first, onOpen }: { first: boolean; onOpen: (id: string) => void }) {
  const box = useBox(), t = useP(), { toast } = useToast(), [over, setOver] = useState(false), [busy, setBusy] = useState(false), [typed, setTyped] = useState<string | null>(null)
  const take = async (files: readonly { file: Blob; name: string }[]) => {
    if (!files.length) return
    setBusy(true); const came: Invoice[] = []; let had: Invoice | undefined
    for (const { file, name } of files) {
      if (file.size > MOST_FILE) { toast({ type: 'error', title: name, description: t.big }); continue }
      try { const done = await bringPaper(box, file, name); if (done.had) had = done.paper; else came.push(done.paper) } catch (error) { toast({ type: 'error', title: name, description: error instanceof Error ? error.message : t.noKeep }) }
    }
    setBusy(false); const said = (one: Invoice) => one.read?.number || one.name
    if (had) toast({ type: 'info', title: fill(t.had, { n: said(had) }) })
    if (came.length) toast({ type: 'success', title: came.length === 1 ? fill(t.cameOne, { n: said(came[0]!) }) : fill(t.came, { n: formatNumber(came.length) }) })
    // One paper is looked at at once; of many, the list says what each needs.
    const only = files.length === 1 ? came[0] ?? had : undefined; if (only) { setTyped(null); onOpen(only.id) }
  }
  const files = (list: FileList | null) => [...(list ?? [])].map((file) => ({ file, name: file.name }))
  return (
    <div className="ws-inv-in" data-first={first || undefined}>
      <label className="ws-inv-drop" data-over={over || undefined} onDragOver={(event) => { event.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={(event) => { event.preventDefault(); setOver(false); void take(files(event.dataTransfer.files)) }}>
        <FileUp aria-hidden="true" /><span><b>{busy ? t.reading : t.drop}</b><small>{t.dropWhy}</small></span><i>{t.choose}</i>
        <input type="file" multiple disabled={busy} accept=".xml,.xlsx,.csv,.tsv,.txt,.pdf,image/*" className="sr-only" onChange={(event) => { const all = files(event.target.files); event.target.value = ''; void take(all) }} />
      </label>
      {typed === null ? <button type="button" className="ws-inv-paste" onClick={() => setTyped('')}>{t.paste}</button>
        : <Words value={typed} onChange={setTyped} onStop={() => setTyped(null)} onRead={() => void take([{ file: new Blob([typed], { type: 'text/plain' }), name: typed.trim().split('\n')[0]!.slice(0, 60) }])} />}
    </div>
  )
}
export function Words({ value, onChange, onRead, onStop }: { value: string; onChange: (value: string) => void; onRead: () => void; onStop: () => void }) {
  const t = useP()
  return <div className="ws-inv-words"><Textarea autoFocus aria-label={t.paste} placeholder={t.pasteWhy} rows={6} value={value} onChange={(event) => onChange(event.target.value)} /><div><Button variant="ghost" onClick={onStop}>{t.close}</Button><Button variant="outline" disabled={!value.trim()} onClick={onRead}>{t.read}</Button></div></div>
}

function columnsFor(t: P, box: ReturnType<typeof useBox>, house: string, money: boolean): DeskColumn<Sheet>[] {
  return [
    { id: 'paper', header: t.paper, phone: 'sub', value: nameOfPaper, cell: (one) => { const { read } = one, many = read?.lines.length ?? 0; return <Two who={nameOfPaper(one)} top={nameOfPaper(one)} under={read ? [read.kind === 'list' ? t.list : read.number, many === 1 ? t.line : fill(t.lines, { n: formatNumber(many) })].filter(Boolean).join(' · ') : one.matched.from || read ? one.paper.name : undefined} /> } },
    { id: 'day', header: t.day, sortable: true, priority: 3, value: ({ read }) => read?.day ?? '', cell: ({ read }) => <span className="tabular-nums text-muted-foreground">{read?.day ? day(read.day) : '—'}</span> },
    { id: 'needs', header: t.state, phone: 'sub', value: (one) => needs(t, box, one).says, cell: (one) => { const { says, bad, quiet } = needs(t, box, one); return <span className={bad ? 'text-crit' : quiet ? 'text-muted-foreground' : one.stops.length ? 'text-warn' : 'text-ok'}>{says}</span> } },
    ...(money ? [{ id: 'total', header: t.total, numeric: true, sortable: true, phone: 'end', value: ({ read }: Sheet) => (read?.priced ? read.all ?? sumsOf(read).whole : null), cell: ({ read }: Sheet) => (read?.priced ? <b className="font-semibold tabular-nums">{sum(read.all ?? sumsOf(read).whole, read.currency, read.currency === house)}</b> : <span className="text-muted-foreground">—</span>) }] satisfies DeskColumn<Sheet>[] : []),
  ]
}
type Show = 'open' | 'done' | 'all'
const shows = (show: Show, one: Sheet) => show === 'all' || isDone(one) === (show === 'done')
export function Papers({ sheets, may, open, onOpen }: { sheets: Sheet[]; may: May; open?: string; onOpen: (id: string) => void }) {
  const box = useBox(), t = useP(), closed = useClosed(['invoice'], true), house = useHouse(), [asked, setAsked] = useState(''), [wants, setShow] = useState<Show>(), [who, setWho] = useState(''), show = wants ?? (sheets.some((one) => !isDone(one)) ? 'open' : 'all'), q = asked.trim()
  const found = (q ? best(q, sheets, (one) => ({ label: nameOfPaper(one), codes: [one.read?.number, one.paper.name] })) : sheets).filter((one) => !who || nameOfPaper(one) === who), rows = found.filter((one) => shows(show, one)), heaps = new Map<string, number>()
  for (const one of sheets.filter((each) => shows(show, each))) heaps.set(nameOfPaper(one), (heaps.get(nameOfPaper(one)) ?? 0) + 1)
  return (
    <section className="ws-buy-view">
      {closed ? <ClosedTop says={t.tab} of={closed} /> : null}
      {may.write ? <PutIn first={!sheets.length} onOpen={onOpen} /> : null}
      {!sheets.length ? closed ? null : <Nothing card="owl-seals-folder" under scene="reading-room" title={t.none} line={t.noneWhy} /> : <>
        <div className="dk-tools ws-work-line" role="group" aria-label={t.find}>
          <SearchInput value={asked} onValueChange={(next) => { if (!q && next.trim()) setShow('all'); setAsked(next) }} label={t.find} placeholder={t.findHint} />
          <span className="ws-work-slide"><SegmentedControl label={t.which} value={show} onValueChange={(to) => setShow(to as Show)} options={(['open', 'done', 'all'] as const).map((value) => ({ value, label: `${t[value]} ${formatNumber(found.filter((one) => shows(value, one)).length)}` }))} /></span>
          <FilterMenu count={Number(!!who)} onClear={() => setWho('')}><FilterGroup name={t.from} options={[...heaps].map(([value, count]) => ({ value, label: value, count })).sort((a, z) => z.count - a.count || a.label.localeCompare(z.label))} value={who} onValueChange={setWho} /></FilterMenu>
        </div>
        {rows.length ? <DataTable<Sheet> label={t.tab} columns={columnsFor(t, box, house.currency, may.money)} openIn="paper" rows={rows} rowKey={(one) => one.paper.id} columnFilters={false} memoryKey={false} maxHeight="none" pageSize={50} state="ready" onOpen={(one) => onOpen(one.paper.id)} activeKey={open ?? null} />
          : q || who ? <StateNotice kind="no-results" title={t.noMatch} action={<Button variant="outline" size="sm" onClick={() => { setAsked(''); setWho(''); setShow(undefined) }}>{t.clear}</Button>} /> : <Nothing under scene="all-done" title={t.nothing} />}
      </>}
    </section>
  )
}
