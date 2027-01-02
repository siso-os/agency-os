// origin: a partner's screen, taken over as code and set on the box. The codes somebody has to say something about, on four heaps: the sure ones, taken all at
// once from the head of the page; those to look at; those nothing of ours is like; and those that were matched and no longer look right. One press for
// each answer, on the row or in the drawer that shows both sides, and a tick for many.
import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, Clock, Eye, History, ListChecks, Plus, RotateCcw, Search, Unlink, X } from 'lucide-react'
import { Button, Input, SearchInput, SearchSelect, SegmentedControl, StateNotice, formatNumber } from '@siso-blocks/bos/ui'
import { ConfirmDialog, DataTable, Drawer, FilterGroup, FilterMenu, MoreMenu, PickBar, best, useMedia, type DeskColumn } from '@siso-blocks/bos/desk'
import { useBox } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import { rowName } from '../base/links.ts'
import { go, words } from '../base/words.ts'
import { codeOf, pictureOf } from '../buying/find.ts'
import { Top, Two } from '../base/list.tsx'
import { Nothing } from '../base/nothing.tsx'
import { Opened } from '../base/opened.tsx'
import { MakePage, useMakeT } from './making.tsx'
import { productGroupCount } from './make.ts'
import type { Chip, How } from './match/score.ts'
import { colourReadable } from './match/side.ts'
import { NightBand, useNight } from './night-band.tsx'
import { RecentMatches } from './recent.tsx'
import { AskToSell } from './sell-ask.tsx'
import { Same, heapWords, howWords } from './same.tsx'
import { fill, leftWords, useT, type T } from './say.ts'
import { useAnswers, type Answers } from './use-take.tsx'
import type { May } from './use.ts'
import { DOUBTS, doubled, useDoubt, useWhyT } from './why.tsx'
import type { Doubt, Heap, Their, Work } from './work.ts'

const HEAPS = ['sure', 'look', 'none', 'doubt'] as const
const HEAP_TONE = { sure: 'ok', look: 'warn', none: 'neutral', doubt: 'crit' } as const
/** `moved`: matched, and only their price is not what it was. It has a place of its own and is not counted among what waits: whoever may not see prices would read another sum. */
export type Waits = (typeof HEAPS)[number] | 'moved'
/** One heap, or what the last night prepared out of all of them. */
export type View = Waits | 'night'
const VIEWS: readonly Waits[] = [...HEAPS, 'moved']
export const heapOf = (at: string | undefined): View => (at === 'night' ? at : VIEWS.find((one) => one === at) ?? 'sure')
/** What waits for somebody: a line nothing of ours is like only while the supplier has it. */
export const waitsIn = (work: Work, heap: Waits, out = false) => work.theirs.filter((one) => (heap === 'moved' ? one.heap === 'held' && !!one.doubts : one.heap === heap) && (heap !== 'none' || out || one.here !== false))
export const waiting = (work: Work) => HEAPS.reduce((sum, heap) => sum + waitsIn(work, heap).length, 0)
const rowOf = (one: Their) => (one.held && !one.gone ? one.held.row : one.found?.row)
/** Why it is offered, or what is wrong with it, in two or three words. */
function whyOf(t: T, one: Their, doubt: (one: Doubt) => string): string {
  if (one.doubts) return one.doubts.map(doubt).join(' · ')
  return !one.found ? '' : one.found.how === 'name' ? fill(t.likeN, { n: one.found.score }) : howWords(t, one.found.how)
}
/** Two codes on one thing stand under each other, first of all: one look settles both. */
function sideBySide(all: readonly Their[]): Their[] {
  const twins = new Map<string, Their[]>(); for (const one of all) if (doubled(one)) { const key = `${one.seller} ${one.held!.row}`; twins.set(key, [...twins.get(key) ?? [], one]) }
  return [...[...twins.values()].flat(), ...all.filter((one) => !doubled(one))]
}
interface Mine { name: string; code: string; picture: string }
type Open = (one: Their, pick?: boolean) => void
function columnsFor(t: T, bt: ReturnType<typeof useBulkT>, view: View, aside: ((one: Their) => { label: string; does: () => void }) | null, may: May, ours: (row: string) => Mine, answers: Answers, open: Open, doubt: (one: Doubt) => string, w: ReturnType<typeof useWhyT>): DeskColumn<Their>[] {
  const press = (does: () => void) => (event: { stopPropagation: () => void }) => { event.stopPropagation(); does() }
  const mine = (one: Their) => { const row = rowOf(one); return row ? ours(row) : null }
  return [
    { id: 'line', header: t.theirLine, phone: 'sub', value: (one) => one.line.name, cell: (one) => { const raw = one.line.colour?.trim() ?? '', bad = !!raw && !colourReadable(raw, true); return <Two top={one.line.name || one.code} under={<>{one.code} · {one.who}{bad ? <span className="text-crit"> · {fill(bt.badColour, { c: raw })}</span> : null}</>} /> } },
    ...(view === 'none' ? [] : [
    { id: 'ours', header: t.ourLine, phone: 'sub', value: (one) => mine(one)?.name ?? null, cell: (one) => { const at = mine(one); return at ? <Two picture={at.picture} top={at.name} under={<>{at.code}<span className={`ws-work-thin${one.doubts ? ' text-crit' : ''}`}> · {whyOf(t, one, doubt)}</span></>} /> : <span className="text-muted-foreground">{one.heap === 'none' ? t.notOurs : t.goneRow}</span> } },
    { id: 'why', header: t.why, priority: 3, value: (one) => whyOf(t, one, doubt), cell: (one) => <span className={one.doubts ? 'text-crit' : 'text-muted-foreground'}>{whyOf(t, one, doubt)}</span> }] satisfies DeskColumn<Their>[]),
    { id: 'left', header: t.left, numeric: true, priority: 3, phone: 'end', width: '7rem', value: (one) => one.line.left ?? null, cell: (one) => (one.here === false ? <span className="text-muted-foreground">{t.out}</span> : one.old ? <span className="text-warn">{t.askFrom}</span> : leftWords(t, one.line)) },
    ...(may.write ? [{
      id: 'does', header: '', sortable: false, width: view === 'doubt' || view === 'moved' || view === 'night' ? '13rem' : '9.5rem', phone: 'sub', cell: (one) => { const heap = one.doubts ? 'doubt' : one.heap; return (
        <span className="ws-sup-does">
          {heap === 'none' ? <Button size="sm" variant="ghost" className="ws-sup-quiet" onClick={press(() => open(one, true))}>{t.pickFor2}</Button>
            : heap === 'doubt' ? (one.gone ? <Button size="sm" variant="ghost" className="ws-sup-quiet" onClick={press(() => open(one, true))}>{t.other}</Button> : <>
              {doubled(one) ? null : <Button size="sm" variant="ghost" className="ws-sup-quiet" onClick={press(() => answers.right([one]))}>{t.isRight}</Button>}
              <Button size="sm" variant="ghost" className="ws-sup-quiet" onClick={press(() => answers.part([one]))}>{w.part}</Button>
            </>)
              : <Button size="sm" variant="ghost" className="ws-sup-quiet" onClick={press(() => answers.yes([one]))}>{t.take}</Button>}
          <span onClick={(event) => event.stopPropagation()} role="presentation"><MoreMenu label={fill(t.moreFor, { n: one.code })} items={[
            heap !== 'none' && !one.gone && { id: 'other', label: t.other, icon: <Search aria-hidden="true" />, onSelect: () => open(one, true) }, heap !== 'doubt' && { id: 'make', label: t.make, icon: <Plus aria-hidden="true" />, onSelect: () => answers.create([one]) },
            heap !== 'none' && !one.gone && (heap === 'doubt' ? { id: 'see', label: t.twoSides, icon: <Eye aria-hidden="true" />, onSelect: () => open(one) } : one.held ? { id: 'no', label: t.undo, icon: <Unlink aria-hidden="true" />, separated: true, onSelect: () => answers.no(one, one.held!.row) } : { id: 'no', label: t.refuse, icon: <X aria-hidden="true" />, separated: true, onSelect: () => answers.no(one, one.found!.row) }),
            aside && { id: 'aside', label: aside(one).label, icon: <Clock aria-hidden="true" />, separated: true, onSelect: aside(one).does },
          ]} /></span>
        </span>
      ) },
    }] satisfies DeskColumn<Their>[] : []),
    // Somebody who does not say what a code is asks for it instead.
    ...(may.ask ? [{ id: 'xin', header: '', sortable: false, width: '7rem', phone: 'sub', cell: (one) => <AskToSell one={one} /> }] satisfies DeskColumn<Their>[] : []),
  ]
}
const useBulkT = words({
  recent: 'Recent matches', refuseN: 'Refuse ({n})', refuseAsk: 'Refuse {n} matches?', reason: 'Reason', reasonHint: 'Why are these not the same product?', undoRun: 'Undo {n} matched', badColour: 'Unclear colour: {c}', groupsLine: '{n} colour lines · {g} product groups',
}, {
  recent: 'Vừa khớp', refuseN: 'Từ chối ({n})', refuseAsk: 'Từ chối {n} gợi ý khớp?', reason: 'Lý do', reasonHint: 'Vì sao không phải cùng sản phẩm?', undoRun: 'Hoàn tác {n} mã vừa khớp', badColour: 'Màu chưa rõ: {c}', groupsLine: '{n} dòng màu · {g} nhóm sản phẩm',
})
export function Codes({ work, may, heap, head, seller, setSeller, open, onOpen, onClose }: { work: Work; /** Whose codes, or everybody's: another tab may have asked for one. */ seller: string; setSeller: (to: string) => void; may: May; heap: View; /** The end of the page's first row: what is done there counts what is shown here. */ head: HTMLElement | null; /** The code whose two sides are shown. */ open?: string; onOpen: (key: string) => void; onClose: () => void }) {
  const box = useBox(), t = useT(), bt = useBulkT(), w = useWhyT(), doubt = useDoubt(), [doubts, setDoubts] = useState<Doubt['of'] | ''>(''), m = useMakeT(), wide = useMedia('(min-width: 768px)'), [asked, setAsked] = useState(''), [how, setHow] = useState<How | ''>(''), [out, setOut] = useState(false), [picked, setPicked] = useState<ReadonlySet<string>>(new Set()), [search, setSearch] = useState(false), [sure, setSure] = useState<'take' | 'refuse' | 'part' | null>(null), [refuseNote, setRefuseNote] = useState(''), [refuseChips, setRefuseChips] = useState<Chip[]>([]), [recentOpen, setRecentOpen] = useState(false), [making, setMaking] = useState<readonly Their[] | null>(null)
  const answers = useAnswers(work), nt = useNight(work), night = heap === 'night', ours = useMemo(() => { const had = new Map<string, Mine>(); return (row: string) => { let one = had.get(row); if (!one) had.set(row, one = { name: rowName(box, row), code: codeOf(box, row), picture: pictureOf(box, row) }); return one } }, [box, work])
  const q = asked.trim(), narrow = (all: Their[], skip = false) => { const some = all.filter((one) => (!seller || one.seller === seller) && (skip || !how || one.found?.how === how) && (skip || heap !== 'doubt' || !doubts || one.doubts?.some((each) => each.of === doubts))); return q ? best(q, some, (one) => { const row = rowOf(one), at = row ? ours(row) : undefined; return { label: `${one.line.name} ${at?.name ?? ''}`, codes: [one.code, one.line.bars, one.line.model, at?.code] } }) : some }
  const heaps = Object.fromEntries(VIEWS.map((one) => [one, narrow(waitsIn(work, one, out), one !== heap)])) as Record<Waits, Their[]>, rows = heap === 'night' ? narrow(nt.shown) : heap === 'doubt' ? sideBySide(heaps.doubt) : heaps[heap], next = VIEWS.find((one) => one !== heap && heaps[one].length), hows = (['barcode', 'model', 'code', 'name'] as const).map((value) => ({ value, label: howWords(t, value), count: (heap === 'night' ? nt.shown : waitsIn(work, heap)).filter((one) => one.found?.how === value).length })).filter((one) => one.count)
  const ticked = rows.filter((one) => picked.has(one.key)), /** Those somebody can say yes to at once. */ offered = ticked.filter((one) => one.heap === 'sure' || one.heap === 'look'), all = () => setPicked(new Set(rows.map((one) => one.key))), none = () => setPicked(new Set()), show: Open = (one, pick = false) => { setSearch(pick); onOpen(one.key) }, one = open ? work.byKey.get(open) : undefined, [last, setLast] = useState(one)
  if (one && one !== last) setLast(one)
  const named = (view: Waits) => (view === 'moved' ? w.moved : heapWords(t, view)), wrongs = heap === 'doubt' || heap === 'moved'
  const takes = may.write && heap === 'sure' && rows.length ? fill(t.takeAll, { n: formatNumber(rows.length) }) : ''
  const columns = columnsFor(t, bt, heap, night && may.write ? nt.aside : null, may, ours, answers, show, doubt, w), clear = () => { setAsked(''); setSeller(''); setHow(''); setDoubts(''); setOut(false) }, turn = (to: string) => { none(); setHow(''); setDoubts(''); go('supply', 'codes', to) }
  const groupCount = heap === 'none' ? productGroupCount(rows) : rows.length
  const tick: DeskColumn<Their> = { id: 'pick', width: '2.5rem', sortable: false, header: <input type="checkbox" className="size-4 align-middle" aria-label={t.tickAll} disabled={!rows.length} checked={rows.length > 0 && rows.every((each) => picked.has(each.key))} onChange={(event) => (event.target.checked ? all() : none())} />,
    cell: (each) => <label className="ws-sup-pick" onClick={(event) => event.stopPropagation()}><input type="checkbox" className="size-5 md:size-4" aria-label={fill(t.tickOf, { n: each.code })} checked={picked.has(each.key)} onChange={(event) => { const to = new Set(picked); if (event.target.checked) to.add(each.key); else to.delete(each.key); setPicked(to) }} /></label> }
  const parts = HEAPS.map((id) => { const n = waitsIn(work, id).length; return { id, sum: n, shown: formatNumber(n), says: { sure: t.pSure, look: t.pLook, none: t.pNone, doubt: t.pDoubt }[id], tone: HEAP_TONE[id], go: () => { clear(); turn(id) } } }), left = parts.reduce((n, one) => n + one.sum, 0), narrowed = !!(q || seller || how || doubts), kinds = heap !== 'doubt' ? [] : DOUBTS.map((value) => ({ value, label: { waiting: w.isWaiting, double: w.isDouble, differs: w.isDifferent, price: w.isPrice, gone: w.isGone }[value], count: waitsIn(work, 'doubt').filter((one) => one.doubts?.some((each) => each.of === value)).length })).filter((one) => one.count)
  const whose = <SearchSelect label={t.supplier} value={seller || null} placeholder={t.allSellers} onValueChange={(to) => setSeller(to ?? '')} options={work.sellers.map((each) => ({ value: each.id, label: each.name, meta: formatNumber((heap === 'night' ? nt.shown : waitsIn(work, heap, out)).filter((it) => it.seller === each.id).length) }))} />
  return (
    <section className="ws-sup-view ws-work-ticks">
      {head && takes && wide ? createPortal(<Do icon={<ListChecks aria-hidden="true" />} label={takes} onClick={() => answers.yes(rows)} />, head) : null}
      {head && may.write && wide && heap === 'none' && rows.length && !ticked.length ? createPortal(<Do icon={<Plus aria-hidden="true" />} label={fill(t.newN, { n: formatNumber(rows.length) })} onClick={() => setMaking(rows)} />, head) : null}
      {left ? <Top figure={formatNumber(left)} says={left === 1 ? t.codesWaitOne : t.codesWait} parts={parts} /> : null}
      <NightBand night={nt} open={night} may={may.write} onOpen={() => { clear(); turn('night') }} onUndo={answers.undoBatch} />
      <div className="dk-tools ws-work-line" role="group" aria-label={t.find}>
        <SearchInput value={asked} onValueChange={setAsked} label={t.searchCodes} placeholder={t.searchCodes} />
        <span className="ws-work-slide ws-work-long"><SegmentedControl label={t.heap} value={heap} onValueChange={turn} options={[...(night || nt.open.length ? [{ value: 'night', label: `${nt.t.tab} ${formatNumber(nt.open.length)}` }] : []), ...VIEWS.filter((value) => value === heap || value === 'sure' || heaps[value].length).map((value) => ({ value, label: `${named(value)} ${formatNumber(heaps[value].length)}` }))]} /></span>
        <FilterMenu count={Number(!!how) + Number(!!doubts) + Number(out) + Number(!!seller)} onClear={() => { setHow(''); setDoubts(''); setOut(false); setSeller('') }}>
          <div className="grid gap-3">{whose}{kinds.length ? <FilterGroup name={w.kinds} options={kinds} value={doubts} onValueChange={(to) => setDoubts(to as Doubt['of'] | '')} /> : null}{hows.length && !wrongs ? <FilterGroup name={t.why} options={hows} value={how} onValueChange={(to) => setHow(to as How | '')} /> : null}{night && nt.put.length ? <label className="ws-sup-tick"><input type="checkbox" checked={nt.later} onChange={(event) => { none(); nt.setLater(event.target.checked) }} />{fill(nt.t.asideN, { n: formatNumber(nt.put.length) })}</label> : null}<label className="ws-sup-tick"><input type="checkbox" checked={out} onChange={(event) => setOut(event.target.checked)} />{t.withOut}</label></div>
        </FilterMenu>
        {may.write ? <Button size="sm" variant="outline" onClick={() => setRecentOpen(true)}><History aria-hidden="true" />{bt.recent}</Button> : null}
      </div>
      {answers.lastBatch ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--sys-line)] px-3 py-2 text-sm">
          <span>{fill(t.matchedN, { n: formatNumber(answers.lastBatch.count) })}</span>
          <Button size="sm" variant="outline" onClick={() => answers.undoBatch(answers.lastBatch!.id)}><RotateCcw className="size-3.5" aria-hidden="true" />{fill(bt.undoRun, { n: formatNumber(answers.lastBatch.count) })}</Button>
        </div>
      ) : null}
      {heap === 'none' && rows.length > 0 && groupCount !== rows.length ? <p className="m-0 text-sm text-muted-foreground">{fill(bt.groupsLine, { n: formatNumber(rows.length), g: formatNumber(groupCount) })}</p> : null}
      {rows.length ? <DataTable<Their> label={night ? nt.t.tab : named(heap)} columns={may.write ? [tick, ...columns] : columns} openIn="line" rows={rows} rowKey={(each) => each.key} columnFilters={false} maxHeight="none" pageSize={50} state="ready" onOpen={(each) => show(each)} activeKey={open ?? null} />
        : night && !narrowed ? <Nothing under scene="all-done" title={nt.t.none} line={nt.t.noneWhy} />
        : narrowed ? <StateNotice kind="no-results" title={t.noMatch} action={<Button variant="outline" size="sm" onClick={clear}>{t.clear}</Button>} />
          : <Nothing under scene="all-done" title={heap === 'sure' ? t.heapSure : t.allDone} {...(!next ? { line: t.allDoneWhy } : heap === 'sure' ? { line: t.heapSureWhy } : {})}>{next ? <Button variant="outline" size="sm" onClick={() => turn(next)}>{fill(t.toHeap, { name: named(next) })} {formatNumber(heaps[next].length)}<ArrowRight aria-hidden="true" /></Button> : null}</Nothing>}
      {takes && !wide && !ticked.length ? <div className="ws-sup-all"><Button onClick={() => answers.yes(rows)}>{takes}</Button></div> : null}
      <PickBar count={ticked.length} says={fill(t.tickedN, { n: formatNumber(ticked.length) })} total={rows.length} onAll={all} onNone={none} className="ws-sup-picked">
        {night ? <>
            <Button variant="outline" onClick={() => { nt.move(ticked); none() }}>{fill(nt.later ? nt.t.backN : nt.t.laterN, { n: formatNumber(ticked.length) })}</Button>
            {offered.length ? <Button onClick={() => { if (offered.some((each) => each.heap === 'look')) return setSure('take'); answers.yes(offered); none() }}>{fill(t.takeN, { n: formatNumber(offered.length) })}</Button> : null}
          </>
          : heap === 'none' ? <Button onClick={() => setMaking(ticked)}>{fill(t.newN, { n: formatNumber(ticked.length) })}</Button> : wrongs ? <>
            <Button variant="outline" onClick={() => setSure('part')}>{fill(w.partN, { n: formatNumber(ticked.length) })}</Button>
            <Button onClick={() => { answers.right(ticked); none() }}>{fill(t.rightN, { n: formatNumber(ticked.length) })}</Button>
          </>
          : <>
            <Button variant="outline" onClick={() => { setRefuseNote(''); setRefuseChips([]); setSure('refuse') }}>{fill(bt.refuseN, { n: formatNumber(ticked.length) })}</Button>
            <Button onClick={() => { if (heap === 'look') return setSure('take'); answers.yes(ticked); none() }}>{fill(t.takeN, { n: formatNumber(ticked.length) })}</Button>
          </>}
      </PickBar>
      <ConfirmDialog open={sure === 'take'} onOpenChange={(to) => { if (!to) setSure(null) }} title={fill(t.lookAsk, { n: formatNumber(offered.length) })} description={t.lookWhy} cancelLabel={t.cancel} confirmLabel={t.take} onConfirm={() => { answers.yes(offered, undefined, true); setSure(null); none() }} />
      <ConfirmDialog open={sure === 'part'} onOpenChange={(to) => { if (!to) setSure(null) }} title={fill(w.partAsk, { n: formatNumber(ticked.length) })} description={w.partWhy} cancelLabel={t.cancel} confirmLabel={w.part} onConfirm={() => { answers.part(ticked); setSure(null); none() }} />
      <ConfirmDialog open={sure === 'refuse'} onOpenChange={(to) => { if (!to) setSure(null) }} title={fill(bt.refuseAsk, { n: formatNumber(ticked.length) })} description={t.wrongHint} cancelLabel={t.cancel} confirmLabel={t.refuseDo} onConfirm={() => { if (!refuseChips.length && !refuseNote.trim()) return; answers.noMany(ticked, refuseChips, refuseNote.trim()); setSure(null); none() }}>
        <div className="grid gap-3 pt-2">
          <div className="flex flex-wrap gap-2">
            {([['colour', t.chipColour], ['size', t.chipSize], ['kind', t.chipKind], ['model', t.chipModel], ['brand', t.chipBrand]] as const).map(([chip, label]) => (
              <Button key={chip} size="sm" variant={refuseChips.includes(chip) ? 'default' : 'outline'} onClick={() => setRefuseChips(refuseChips.includes(chip) ? refuseChips.filter((c) => c !== chip) : [...refuseChips, chip])}>{label}</Button>
            ))}
          </div>
          <Input aria-label={bt.reason} placeholder={bt.reasonHint} value={refuseNote} onChange={(e) => setRefuseNote(e.target.value)} />
        </div>
      </ConfirmDialog>
      <Drawer open={recentOpen} onClose={() => setRecentOpen(false)} title={bt.recent} closeLabel={t.close}>{recentOpen ? <RecentMatches /> : null}</Drawer>
      {answers.asks}
      <Opened open={!!making} onClose={() => setMaking(null)} title={m.title}>{making ? <MakePage picked={making} work={work} onCancel={() => setMaking(null)} onDone={(made, matched) => { answers.did(made, matched); setMaking(null); none() }} /> : null}</Opened>
      <Drawer open={!!one} onClose={onClose} title={t.same} description={last ? `${last.code} · ${last.who}` : undefined} closeLabel={t.close}>{last ? <Same key={`${last.key} ${search}`} one={last} work={work} may={may} onDone={onClose} picking={search} /> : null}</Drawer>
    </section>
  )
}
