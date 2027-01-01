// origin: a partner's screen, taken over as code and set on the box. One supplier in the drawer: its codes, and how many of them wait; each of its
// lists with how fresh it is and what can be done with it; every read there was; and what changed from one read to the next.
import { BankCard } from '../buying/bank-card.tsx'
import { useMemo, useState } from 'react'
import { Ban, Plus, Trash2, Undo2 } from 'lucide-react'
import { Button, DateField, SegmentedControl, formatCount, formatNumber, toDateKey, useToast } from '@siso-blocks/bos/ui'
import { Chips, ConfirmDialog, DataTable, Fold, MoreMenu, type DeskColumn } from '@siso-blocks/bos/desk'
import { useBox } from '../base/box.ts'
import { rowName } from '../base/links.ts'
import { Hatches } from '../hatch/from.tsx'
import type { Supply, SupplyChange, Tone } from '../base/model.ts'
import { go } from '../base/words.ts'
import { Top, Two } from '../base/list.tsx'
import { dayAt, dayKey } from '../fields/values.ts'
import { Alone, HeldList, wasHeld } from './held.tsx'
import { MakePage, useMakeT } from './making.tsx'
import { Originals } from './files.tsx'
import { ReviewList } from './review-list.tsx'
import { Amount } from './parts.tsx'
import { dayOf, fill, momentOf, useT, type T } from './say.ts'
import { SheetEmailNotice } from './sheet-email.tsx'
import type { ToCodes } from './sources.tsx'
import { STATE_TONE, stateOf, stateWords, wayWords, whyWrong, wrongSince, type Source } from './state.ts'
import type { May } from './use.ts'
import type { Their, Work } from './work.ts'

const DAYS = [1, 3, 7, 30]
const holds = (t: T, days: number | undefined) => (days === undefined ? t.holdsEver : days === 1 ? t.holdsOne : fill(t.holds, { n: formatNumber(days) }))
function One({ one, now, may, work }: { work: Work; one: Supply; now: number; may: May }) {
  const box = useBox(), t = useT(), { toast } = useToast(), [asks, setAsks] = useState(false), state = stateOf(one, now), link = one.way === 'link', bad = wrongSince(one), says = (title: string) => toast({ type: 'success', title: fill(title, { name: one.name }) }), again = () => (link ? void box.patch('supply', one.id, { ask: Date.now() }) : go('supply', 'sources', 'renew', one.id))
  const off = (to: boolean) => { box.patch('supply', one.id, { off: to || undefined }); says(to ? t.stopped : t.usedAgain) }
  return (
    <section className="ws-sup-list" aria-label={one.name}>
      <header>
        <div><h3>{one.name}{state === 'ok' ? null : <span data-tone={STATE_TONE[state]}> · {stateWords(t, state)}</span>}</h3><p>{[wayWords(t, one), fill(t.rowsIn, { n: formatNumber(one.lines.length) }), one.read ? fill(t.readAt, { d: momentOf(one.read, now) }) : t.readNever].join(' · ')}</p></div>
        {may.write ? <>{one.off ? <Button size="sm" variant="outline" onClick={() => off(false)}><Undo2 aria-hidden="true" />{t.useAgain}</Button> : <Button size="sm" variant={state === 'ok' || state === 'read' || state === 'look' ? 'outline' : 'default'} disabled={state === 'read'} onClick={again}>{link ? t.readNow : t.newFile}</Button>}
          <MoreMenu label={fill(t.moreFor, { n: one.name })} items={[!one.off && { id: 'stop', label: t.stopUse, icon: <Ban aria-hidden="true" />, onSelect: () => off(true) }, !one.originals?.length && { id: 'away', label: t.takeAway, icon: <Trash2 aria-hidden="true" />, separated: !one.off, onSelect: () => setAsks(true) }]} /></> : null}
      </header>
      {may.money && <Originals one={one} write={may.write} />}
      {!one.off && <ReviewList one={one} work={work} />}
      {one.held && !one.off ? <HeldList key={one.held.id} one={one} now={now} write={may.write} money={may.money} /> : null}
      {state === 'wrong' ? <><p data-tone={STATE_TONE[state]}><b>{fill(t.wrongTitle, { d: dayOf(bad ?? now) })}.</b> {whyWrong(t, one.reads.at(-1)?.wrong)}{one.read ? ` ${t.wrongKeeps}` : ''}</p>{one.reads.at(-1)?.wrong === 'sheet_auth' && may.write ? <SheetEmailNotice compact /> : null}</> : state === 'old' ? <p data-tone="warn">{fill(t.oldSince, { d: dayOf(one.read! + one.days! * 86_400_000) })}</p> : state === 'read' ? <p role="status">{t.askedFor}</p> : null}
      {may.write ? <Fold title={t.howUsed} says={[one.prices ? t.catalogue : t.real, holds(t, one.days)].join(' · ')}><Alone one={one} /><p>{t.kindList}</p><Chips label={t.kindList} value={one.prices ? 'prices' : 'real'} onValueChange={(to) => { if (to) box.patch('supply', one.id, { prices: to === 'prices' || undefined }) }} options={[{ value: 'real', label: t.real }, { value: 'prices', label: t.catalogue }]} /><p>{t.oldAfter}</p><Chips label={t.oldAfter} value={String(one.days ?? 0)} onValueChange={(to) => { if (to) box.patch('supply', one.id, { days: Number(to) || undefined }) }} options={[...[...new Set([...DAYS, ...(one.days ? [one.days] : [])])].sort((a, z) => a - z).map((n) => ({ value: String(n), label: n === 1 ? t.days1 : fill(t.daysN, { n }) })), { value: '0', label: t.ever }]} /></Fold> : null}
      <ConfirmDialog open={asks} onOpenChange={setAsks} variant="danger" title={fill(t.takeAsk, { name: one.name })} description={t.takeWhy} cancelLabel={t.cancel} confirmLabel={t.takeAway} onConfirm={() => { setAsks(false); box.drop('supply', one.id); says(t.taken) }} />
    </section>
  )
}
function Reads({ lists, now }: { lists: readonly Supply[]; now: number }) {
  const t = useT(), box = useBox(), all = lists.flatMap((list) => list.reads.map((read) => ({ list, read }))).sort((a, z) => z.read.at - a.read.at).slice(0, 40)
  return <ul className="ws-sup-reads">{all.map(({ list, read }) => <li key={read.id}><span>{momentOf(read.at, now)}</span><span className="min-w-0"><b>{read.wrong ? <span className={wasHeld(read) ? 'text-warn' : 'text-crit'}>{whyWrong(t, read.wrong)}</span> : fill(t.rowsIn, { n: formatNumber(read.many) })}</b><small>{[lists.length > 1 ? list.name : '', read.file ?? '', read.by === 'server' ? '' : box.one('person', read.by)?.name ?? '', read.odd ? fill(t.oddCells, { n: formatNumber(read.odd) }) : ''].filter(Boolean).join(' · ')}</small></span></li>)}</ul>
}
type Seen = SupplyChange & { currency: string; key: string }
const KINDS = ['new', 'back', 'out', 'due', 'left', 'price', 'gone'] as const
function Changes({ one, work, may, now }: { one: Source; work: Work; may: May; now: number }) {
  const t = useT(), box = useBox(), [what, setWhat] = useState<SupplyChange['what'] | ''>(''), [from, setFrom] = useState(''), [until, setUntil] = useState(''), words = { new: t.cNew, back: t.cBack, out: t.cOut, due: t.cDue, left: t.cLeft, price: t.cPrice, gone: t.cGone }, first = from ? dayAt(from) : now - 30 * 86_400_000
  const all = one.lists.flatMap((list) => list.changes.map((each): Seen => ({ ...each, currency: list.currency, key: `${list.id}/${each.id}` }))).filter((each) => (may.money || each.what !== 'price') && each.at >= first && (!until || dayKey(each.at) <= until)).sort((a, z) => z.at - a.at), rows = what ? all.filter((each) => each.what === what) : all
  // Only what happened in these days is offered: eight words in a row, most of them for nothing, is a riddle.
  const there = KINDS.filter((kind) => kind === what || all.some((each) => each.what === kind))
  const said = (each: Seen, value: number | string | undefined) => (value === undefined ? '—' : each.what === 'price' && typeof value === 'number' ? <Amount cents={value} currency={each.currency} /> : each.what === 'due' && typeof value === 'string' ? dayOf(dayAt(value)) : typeof value === 'number' ? formatCount(value) : value)
  const day = (value: string) => (value ? new Date(dayAt(value)) : undefined), ours = (each: Seen) => { const row = work.byKey.get(`${one.id}/${each.code}`)?.held?.row; return row ? rowName(box, row) : '' }
  const columns: DeskColumn<Seen>[] = [
    { id: 'code', header: t.theirLine, sortable: false, cell: (each) => <Two top={ours(each) || each.name || each.code} under={`${each.code} · ${momentOf(each.at, now)}`} /> },
    { id: 'was', header: t.wasNow, sortable: false, numeric: true, phone: 'end', width: '11rem', cell: (each) => <span className="ws-sup-was"><span>{words[each.what]}</span>{each.was === undefined && each.now === undefined ? null : <small>{each.what === 'new' ? said(each, each.now) : each.what === 'gone' ? said(each, each.was) : <>{said(each, each.was)} → {said(each, each.now)}</>}</small>}</span> },
  ]
  return (
    <section className="ws-sup-news" aria-label={t.changes}>
      <h3 className="ws-sup-h">{t.changes}</h3>
      {there.length > 1 || what ? <div className="ws-sup-slide"><SegmentedControl label={t.change} value={what} onValueChange={(to) => setWhat(to as SupplyChange['what'] | '')} options={[{ value: '', label: t.cAll }, ...there.map((value) => ({ value, label: `${words[value]} ${formatNumber(all.filter((each) => each.what === value).length)}` }))]} /></div> : null}
      <Fold title={t.days} says={[from || until ? '' : t.last30, rows.length === 1 ? t.oneChange : fill(t.nChanges, { n: formatNumber(rows.length) })].filter(Boolean).join(' · ')}><div className="grid grid-cols-2 gap-3"><DateField label={t.from} value={day(from)} onChange={(to) => setFrom(to ? toDateKey(to) : '')} /><DateField label={t.until} value={day(until)} onChange={(to) => setUntil(to ? toDateKey(to) : '')} /></div></Fold>
      {rows.length ? <DataTable<Seen> label={t.changes} columns={columns} rows={rows} rowKey={(each) => each.key} columnFilters={false} maxHeight="none" state="ready" /> : <p className="ws-sup-none">{t.noChanges}</p>}
    </section>
  )
}
/** New on their list since so long. */
const FRESH = 14 * 86_400_000
export function SourceSheet({ one, work, now, may, toCodes }: { one: Source; work: Work; now: number; may: May; toCodes: ToCodes }) {
  const t = useT(), waits = () => toCodes(one.sure.length ? 'sure' : work.theirs.some((each) => each.seller === one.id && each.heap === 'look') ? 'look' : 'doubt', one.id), part = (id: string, n: number, says: string, tone: Tone, go?: () => void) => ({ id, sum: n, shown: formatNumber(n), says, tone, ...(go ? { go } : {}) })
  const { toast } = useToast(), m = useMakeT(), box = useBox(), [making, setMaking] = useState<readonly Their[] | null>(null), fresh = useMemo(() => { const news = new Set(one.lists.flatMap((list) => (list.off ? [] : list.changes.filter((each) => each.what === 'new' && each.at > now - FRESH).map((each) => each.code)))); return work.theirs.filter((each) => each.seller === one.id && each.heap === 'none' && each.here !== false && news.has(each.code)) }, [one, work, now])
  if (making) return <MakePage picked={making} work={work} onCancel={() => setMaking(null)} onDone={(made) => { setMaking(null); toast({ type: 'success', title: made.length === 1 ? fill(t.madeOne, { name: rowName(box, made[0]!) }) : fill(t.madeN, { n: made.length }), action: { label: t.undoIt, onClick: () => { box.undo() } } }) }} />
  return (
    <div className="ws-sup-source">
      <Top figure={formatNumber(one.codes)} says={fill(t.codesHere, { n: formatNumber(one.here) })} parts={[part('held', one.held, t.matched.toLowerCase(), 'ok'), part('waits', one.waits, t.sureWait.toLowerCase(), 'warn', waits), part('apart', one.apart, t.unmatchedIn.toLowerCase(), 'neutral', () => toCodes('none', one.id))]} />
      {may.write && fresh.length ? <p className="ws-sup-fresh"><span><b>{fresh.length === 1 ? m.freshOne : fill(m.fresh, { n: formatNumber(fresh.length) })}</b> {m.freshWhy}</span><Button variant={one.lists.some((each) => each.held) ? 'outline' : 'default'} onClick={() => setMaking(fresh)}>{m.toProducts}</Button></p> : null}
      <div>{one.lists.map((each) => <One work={work} key={each.id} one={each} now={now} may={may} />)}</div>
      {may.write ? <p className="m-0"><Button size="sm" variant="outline" onClick={() => go('supply', 'sources', 'new', one.id)}><Plus aria-hidden="true" />{t.addSource}</Button></p> : null}
      <BankCard seller={one.id} />
      <Hatches on={{ of: 'row', id: one.id }} name={one.name} />
      <Changes one={one} work={work} may={may} now={now} />
      <div><Fold title={t.reads}><Reads lists={one.lists} now={now} /></Fold><Fold title={t.counted}><p className="text-sm text-muted-foreground">{t.countedWhy}</p></Fold></div>
    </div>
  )
}
