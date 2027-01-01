// origin: a partner's screen, taken over as code and set on the box.
// The slips of one kind, the newest first, under one figure for all of them: what is on it by its pictures, what it is, its number, day and reason. One that is done says nothing about it; a draft,
// one on its way and one called off do. A press opens it; whoever may move goods makes one and takes the next step from its row.
import { useMemo, useState } from 'react'
import { Check, PackageCheck, PencilLine, Truck } from 'lucide-react'
import { Button, Field, Input, useDrawerItem, useToast, formatNumber } from '@siso-blocks/bos/ui'
import { ConfirmDialog, DataTable, Drawer, MoreMenu, Sums, type DeskColumn } from '@siso-blocks/bos/desk'
import { useAll, useBox } from '../base/box.ts'
import type { StoreLine, StoreSlip } from '../base/model.ts'
import { Top, type Part } from '../base/list.tsx'
import { count, go, when } from '../base/words.ts'
import { Opened } from '../base/opened.tsx'
import { ThingFoot } from '../base/thing-foot.tsx'
import { CountReview } from '../stock/count-review.tsx'
import { costNow } from '../stock/goods.ts'
import { round3, worth } from '../stock/lots.ts'
import { plainCodeOf } from '../goods/table.tsx'
import { Picture } from '../base/picture.tsx'
import { StateOf, Sum, Two, kindSays, many, pictureOf, signed, timeOf, wrongSays } from './bits.tsx'
import { SlipForm } from './form.tsx'
import { scanId } from './against.ts'
import { ScanIt } from './scan-it.tsx'
import { approve, callOff, canCallOff, goOn, isHanded, lastStep, offIn, sendBack } from './slips.ts'
import { storeAt } from './stores.ts'
import { carriedIn, countedIn, goneIn } from './tell.ts'
import type { Stock } from './use.ts'
import { fill, useT, type Said } from './words.ts'

const nameOf = (stock: Stock, id: string | undefined) => storeAt(stock.stores, id).name
/** The step a slip waits for, said as a button. */
function Next({ slip, t, small }: { slip: StoreSlip; t: Said; small?: boolean }) {
  const box = useBox(), { toast } = useToast(), sends = slip.do === 'carry' && slip.state === 'draft'; if (slip.do === 'count' || slip.state !== 'draft' && slip.state !== 'sent') return null
  const run = () => { const wrong = goOn(box, slip.id); toast(wrong ? { type: 'error', title: wrongSays(t, wrong) } : { type: 'success', title: fill(sends ? t.saidSent : t.saidDone, { n: slip.number }) }) }
  return <Button {...(small ? { size: 'sm' as const, variant: 'outline' as const } : {})} onClick={run}>{sends ? <Truck aria-hidden="true" /> : slip.state === 'sent' ? <PackageCheck aria-hidden="true" /> : <Check aria-hidden="true" />}{sends ? t.send : slip.state === 'sent' ? t.arrive : t.finish}</Button>
}
function columnsFor(what: StoreSlip['do'], stock: Stock, t: Said): DeskColumn<StoreSlip>[] {
  const split = stock.stores.length > 1
  return [
    { id: 'slip', header: t.slip, value: (slip) => slip.number, cell: (slip) => {
      const day = when(lastStep(slip)?.at ?? slip.at), store = split && what !== 'carry' ? nameOf(stock, slip.store) : '', top = what === 'out' ? kindSays(t, slip) : what === 'carry' ? fill(t.route, { a: nameOf(stock, slip.store), b: nameOf(stock, slip.to) }) : slip.number
      return <span className="ws-faced"><Picture src={slip.lines[0] ? pictureOf(stock, slip.lines[0].row) : ''} /><Two top={top} under={[top === slip.number ? '' : slip.number, day, store, slip.who, slip.note].filter(Boolean).join(' · ')} /></span>
    } },
    { id: 'lines', header: t.lines, priority: 2, value: (slip) => slip.lines.length, cell: (slip) => <span className="so-goods-of" title={slip.lines.map((line) => `${line.words} × ${formatNumber(line.n)}`).join('\n')}>{slip.lines.length > 1 ? fill(t.andMore, { a: slip.lines[0]!.words, n: formatNumber(slip.lines.length - 1) }) : slip.lines[0]?.words}</span> },
    ...(what === 'count' ? [{ id: 'off', header: t.result, sortable: true, phone: 'sub' as const, value: (slip: StoreSlip) => offIn(slip).length, cell: (slip: StoreSlip) => { const n = offIn(slip).length; return n ? <span className="text-warn">{many(n, t.off1)}</span> : <span className="text-muted-foreground">{t.same}</span> } }]
      : [{ id: 'pieces', header: t.howMuch, numeric: true, sortable: true, phone: 'sub' as const, value: (slip: StoreSlip) => slip.lines.reduce((n, line) => n + line.n, 0), cell: (slip: StoreSlip) => <><span className="so-phone">{t.howMuch} </span>{formatNumber(round3(slip.lines.reduce((n, line) => n + line.n, 0)))}</> }]),
    { id: 'state', header: t.state, phone: 'end', value: (slip) => slip.state, cell: (slip) => <span className="so-next"><StateOf slip={slip} t={t} />{stock.may && (slip.state === 'draft' || slip.state === 'sent') ? <Next slip={slip} t={t} small /> : null}</span> },
  ]
}
/** Each kind of slip in one figure. */
function Told({ what, slips, stock }: { what: StoreSlip['do']; slips: StoreSlip[]; stock: Stock }) {
  const t = useT(), part = (id: string, tone: Part['tone'], sum: number, says: string): Part => ({ id, tone, sum, shown: formatNumber(sum), says }), TONES = ['action', 'info', 'ok', 'neutral'] as const
  if (what === 'out') { const { pieces, by, since } = goneIn(slips); return since === undefined ? null : <Top figure={formatNumber(pieces)} says={fill(t.goneSays, { d: when(since) })} parts={[part('back', 'info', by.back, t.supplier), part('own', 'neutral', by.own, t.own), part('waste', 'crit', by.waste, t.waste)]} /> }
  if (what === 'count') { const { lines, right, more, less, since } = countedIn(slips); return since === undefined || !lines ? null : <Top figure={`${formatNumber(Math.floor((right / lines) * 1000) / 10)}%`} says={fill(t.rightSays, { d: when(since) })} parts={[part('right', 'action', right, t.lineRight), part('more', 'warn', more, t.lineMore), part('less', 'crit', less, t.lineLess)]} /> }
  const { way, loads, pieces, into, since } = carriedIn(slips); if (since === undefined && !way) return null
  return <Top figure={formatNumber(pieces || way)} says={since === undefined ? t.wayNow : fill(t.carriedSays, { d: when(since), n: count(loads, t.loads) })} parts={[...into.slice(0, 4).map(({ store, n }, k) => part(store || 'main', TONES[k]!, n, fill(t.intoStore, { p: nameOf(stock, store) }))), ...(since === undefined ? [] : [part('way', 'warn', way, t.wayNow)])]} />
}
const NONE = { out: ['noOut', 'noOutWhy'], count: ['noCount', 'noCountWhy'], carry: ['noCarry', 'noCarryWhy'] } as const, SLIP = { out: 'slipOut', count: 'slipCount', carry: 'slipCarry' } as const
export function Papers({ what, stock, id, making, onMade }: { what: StoreSlip['do']; stock: Stock; id?: string; /** A new one is being written; the number is new each time. */ making: number; onMade: () => void }) {
  const t = useT(), slips = useAll('slip'), rows = useMemo(() => slips.filter((one) => one.do === what).sort((a, z) => z.at - a.at), [slips, what]), shown = useDrawerItem(id ?? null), slip = slips.find((one) => one.id === shown), [edits, setEdits] = useState(''), had = slips.find((one) => one.id === edits)
  return (
    <section className="so-view">
      <Told what={what} slips={rows} stock={stock} />
      <div className="so-papers"><DataTable label={t[what]} rows={rows} columns={columnsFor(what, stock, t)} rowKey={(one) => one.id} columnFilters={false} memoryKey={`store ${what}`} onOpen={(one) => go('stock', 'slip', one.id)} activeKey={id ?? null} maxHeight="none" pageSize={50} empty={{ title: t[NONE[what][0]], why: what === 'carry' && stock.stores.length < 2 ? t.oneStore : t[NONE[what][1]] }} /></div>
      <Drawer open={making > 0 || !!had} onClose={() => { setEdits(''); onMade() }} title={had ? had.number : t[SLIP[what]]} closeLabel={t.close}>{making > 0 || had ? <SlipForm key={had?.id ?? making} what={what} stock={stock} had={had} onDone={(made) => { setEdits(''); onMade(); if (made.state === 'sent') go('stock', what) }} /> : null}</Drawer>
      <Opened open={!!id && !!slip && !had} onClose={() => go('stock', what)} title={slip ? `${what === 'out' ? kindSays(t, slip) : t[SLIP[what]]} ${slip.number}` : ''}
        description={slip ? [what === 'carry' ? fill(t.route, { a: nameOf(stock, slip.store), b: nameOf(stock, slip.to) }) : stock.stores.length > 1 ? nameOf(stock, slip.store) : '', slip.who].filter(Boolean).join(' · ') || undefined : undefined}>{slip ? <Read key={slip.id} slip={slip} stock={stock} t={t} onEdit={() => setEdits(slip.id)} /> : null}</Opened>
    </section>
  )
}
/** One slip read back: what went out or was counted against what should have been there, who wrote it and when. */
function Read({ slip, stock, t, onEdit }: { slip: StoreSlip; stock: Stock; t: Said; onEdit: () => void }) {
  const box = useBox(), people = useAll('person'), { toast } = useToast(), [asks, setAsks] = useState(false), [no, setNo] = useState(false), [why, setWhy] = useState(''), yes = stock.rights && stock.may && isHanded(slip), who = (id: string) => people.find((one) => one.id === id)?.name ?? '', counts = slip.do === 'count', off = canCallOff(slip, stock.rights) && stock.may
  const cost = (line: StoreLine) => { if (line.lossCost !== undefined) return line.lossCost ?? undefined; if (line.n > (line.was ?? line.n)) return; const one = stock.byId.get(line.row), lots = one?.thing.item?.lots; return !one ? undefined : lots ? lots.lots.filter((lot) => lot.cents !== undefined).at(-1)?.cents : costNow(box, one.thing.table, one.thing.row) }
  const wrong = offIn(slip), priced = wrong.map((line) => [line, cost(line)] as const).filter((each): each is [StoreLine, number] => each[1] !== undefined), lost = priced.reduce((n, [line, cents]) => n + Math.sign(line.n - line.was!) * worth(Math.abs(line.n - line.was!), cents), 0)
  const code = (line: StoreLine) => { const one = stock.byId.get(line.row); return one ? plainCodeOf(one) : '' }
  const goods: DeskColumn<StoreLine> = { id: 'row', header: t.product, sortable: false, cell: (line) => <Two picture={pictureOf(stock, line.row)} top={line.words} under={code(line)} /> }
  const columns: DeskColumn<StoreLine>[] = counts ? [goods,
    { id: 'was', header: t.system, numeric: true, sortable: false, priority: 2, cell: (line) => <span className="text-muted-foreground">{line.was === undefined ? '—' : formatNumber(line.was)}</span> },
    { id: 'n', header: t.real, numeric: true, sortable: false, phone: 'end', cell: (line) => <span className="so-left"><b>{line.uncounted ? '—' : formatNumber(line.n)}</b>{line.uncounted || line.was === undefined || line.was === line.n ? null : <small className="so-phone text-warn">{signed(round3(line.n - line.was))}</small>}</span> },
    { id: 'off', header: t.diff, numeric: true, sortable: false, priority: 2, cell: (line) => { if (line.uncounted) return '—'; const n = round3(line.n - (line.was ?? line.n)); return n ? <span className="text-warn">{signed(n)}</span> : <span className="text-muted-foreground">0</span> } },
  ] : [goods, { id: 'n', header: t.howMuch, numeric: true, sortable: false, phone: 'end', cell: (line) => formatNumber(line.n) }]
  const says = { draft: t.made, sent: t.wentOff, done: slip.do === 'carry' ? t.arrivedAt : t.finished, off: t.off }
  const back = slip.handed?.back, went: { label: string; by: string; at: number }[] = [...slip.steps.map((one) => ({ ...one, label: says[one.to] })), ...(slip.handed ? [{ ...slip.handed, label: t.handedAt }] : []), ...(back ? [{ ...back, label: t.backAt }] : [])]
  const answered = (bad: ReturnType<typeof approve>, said: string) => { toast(bad ? { type: 'error', title: wrongSays(t, bad) } : { type: 'success', title: fill(said, { n: slip.number }) }) }
  const calls = () => { setAsks(false); const bad = callOff(box, slip.id); toast(bad ? { type: 'error', title: wrongSays(t, bad) } : { type: 'success', title: fill(t.saidOff, { n: slip.number }) }) }
  return (
    <div className="so-form">
      {slip.state !== 'done' || counts ? <p className="so-said"><StateOf slip={slip} t={t} />{counts ? <span className={wrong.length ? 'text-warn' : 'text-muted-foreground'}>{wrong.length ? many(wrong.length, t.off1) : t.same}</span> : null}</p> : null}
      {back?.why ? <p>{back.why}</p> : null}
      {counts ? <CountReview lines={slip.lines.filter(line => line.draftWas !== undefined)} /> : null}
      <div className="so-read"><DataTable label={t.lines} rows={slip.lines} columns={columns} rowKey={(line) => line.row} columnFilters={false} memoryKey={false} maxHeight="none" pageSize={50} /></div>
      <Sums rows={[
        counts && wrong.length > 0 && stock.costs && priced.length > 0 && { id: 'worth', label: t.worth, value: <><span aria-hidden={!lost}>{lost < 0 ? '−' : lost > 0 ? '+' : ''}</span><Sum cents={Math.abs(lost)} /></> },
        ...went.sort((a, z) => a.at - z.at).map((one, n) => ({ id: `${n}`, label: one.label, value: [who(one.by), timeOf(one.at)].filter(Boolean).join(' · ') })), !!slip.note && { id: 'note', label: slip.do === 'out' ? t.reason : t.note, value: slip.note },
      ]} />
      {yes && no ? <Field label={t.whyBack}>{(own) => <Input {...own} autoFocus value={why} maxLength={300} onChange={(event) => setWhy(event.target.value)} />}</Field> : null}
      {yes && no ? <ThingFoot>
        <Button variant="ghost" onClick={() => setNo(false)}>{t.keepIt}</Button>
        <Button disabled={!why.trim()} onClick={() => { answered(sendBack(box, slip.id, why), t.saidBack); setNo(false); setWhy('') }}>{t.sendBack}</Button>
      </ThingFoot> : stock.may && (off || slip.state === 'draft' || slip.state === 'sent') ? <ThingFoot>
        {off ? <MoreMenu items={[...(yes ? [{ id: 'back', label: t.sendBack, onSelect: () => setNo(true) }] : []), { id: 'off', label: t.callOff, onSelect: () => setAsks(true) }]} /> : null}
        {slip.state === 'draft' ? <Button variant="outline" onClick={onEdit}><PencilLine aria-hidden="true" />{t.edit}</Button> : null}
        {counts || (slip.state !== 'draft' && slip.state !== 'sent') ? null : <ScanIt id={scanId('slip', slip)} />}
        {yes ? <Button onClick={() => answered(approve(box, slip.id), t.saidDone)}><Check aria-hidden="true" />{t.approve}</Button> : null}
        <Next slip={slip} t={t} />
      </ThingFoot> : null}
      <ConfirmDialog open={asks} onOpenChange={setAsks} variant="danger" title={fill(t.askOff, { n: slip.number })} description={slip.state === 'draft' ? t.askDraft : slip.state === 'sent' ? t.askSent : t.askDone} confirmLabel={t.callOff} onConfirm={calls} />
    </div>
  )
}
