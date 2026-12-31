// origin: siso build. The batches of one thing on its own page: what is left of each, until when it is good and what it cost. One press counts it,
// takes some out, moves it or holds it back. Under them, where each has a number of its own, every single piece and whom it went to.
import { useState, type FormEvent, type ReactNode } from 'react'
import { SlidersHorizontal } from 'lucide-react'
import { Button, DateBox, formatNumber, Switch, useToast } from '@siso-blocks/bos/ui'
import { useBox, useHouse } from '../base/box.ts'
import { hrefOf, rowName } from '../base/links.ts'
import type { Row, Table } from '../base/model.ts'
import { Pop } from '../base/pop.tsx'
import { cents, major, minor } from '../money/sums.ts'
import { knownSays } from '../proof/known.ts'
import { upFirst } from '../calendar/say.ts'
import { costAfterAll, countBatch, freeBatch, goOut, moveTo, nameThem, numberThem, onlyCount, reached, setRule, stopBatch, turnBack, whereabouts, type Done, type Refused } from './goods.ts'
import { SOON, runsOut, type Lot, type Shelf } from './lots.ts'
import { readCodes, unnamed, type Whereabouts } from './pieces.ts'
import { addUp, costOf, type Item } from './shelf.ts'
import { to } from '../base/words.ts'
import { batchName, many, refusal, shortDay, unitOf, useStockWords } from './stock-words.ts'
import { tripsOf } from './stock.ts'
import './stock.css'

const useCurrency = (table: Table) => { const house = useHouse(); return costOf(table)?.currency ?? house.currency }
export function Batches({ table, row, item, today }: { table: Table; row: Row; item: Item; today: string }) {
  const t = useStockWords(), { lang } = useHouse(), currency = useCurrency(table), [old, setOld] = useState(false), shelf = item.lots!, soon = new Set(runsOut(shelf, today, SOON)), full = shelf.lots.filter((one) => one.left > 0), blank = full.reduce((n, one) => (one.cents === undefined ? n + one.left : n), 0), empty = shelf.lots.filter((one) => !one.left && (one.batch.code || one.spent))
  const line = (lot: Lot) => {
    const { batch } = lot, places = lot.cells.length > 1 || lot.cells.some((one) => one.place) ? lot.cells.map((one) => `${formatNumber(one.left)} ${one.place || t.usual.toLowerCase()}`).join(', ') : ''
    const loud = lot.stopped ? [t.stopped, lot.stopped.why].filter(Boolean).join(': ') : lot.left && lot.past ? `${upFirst(t.past)} ${t.overOn} ${shortDay(batch.until!, lang)}` : '', day = batch.until && !lot.past ? `${t.best} ${shortDay(batch.until, lang)}` : ''
    return (
      <li key={batch.id} data-out={!lot.left || undefined}>
        <Pop label={`${t.batches}: ${batchName(batch, t, lang)}`} align="end" className="ws-stock-set ws-lot-set" trigger={<button type="button"><span><b>{upFirst(batchName(batch, t, lang))}</b>{loud ? <em>{loud}</em> : day ? <small data-soon={soon.has(lot) || undefined}>{upFirst(day)}</small> : null}<small>{[batch.first ? '' : batch.code ? `${t.cameOn} ${shortDay(batch.came, lang)}` : '', batch.from, lot.cents === undefined ? '' : `${minor(lot.cents, currency)} ${t.each1}`, places, lot.kept ? `${formatNumber(lot.kept)} ${t.keptFor}` : ''].filter(Boolean).join(' · ')}</small></span><strong>{formatNumber(lot.left)}</strong></button>}>{(close) => <LotForm table={table} row={row} item={item} lot={lot} onDone={close} />}</Pop>
      </li>
    )
  }
  return (
    <section className="ws-lots">
      <header><h2>{t.batches}</h2>{shelf.value || blank ? <small>{shelf.value ? `${t.worthNow} ${knownSays({ cents: shelf.value, missing: blank }, currency, lang).text}` : ''}{blank ? <em>{shelf.value ? ' · ' : ''}{formatNumber(blank)} {t.unsaid}</em> : null}</small> : null}<Pop label={t.setup} align="end" className="ws-stock-set" trigger={<button type="button" className="ws-tool" aria-label={t.setup}><SlidersHorizontal aria-hidden="true" /></button>}>{(close) => <Rule row={row} onDone={close} />}</Pop></header>
      {full.length ? <ol>{full.map(line)}</ol> : <p>{t.allGone}</p>}
      {empty.length ? <><button type="button" className="ws-quiet" aria-expanded={old} onClick={() => setOld(!old)}>{t.olds} ({empty.length})</button>{old ? <ol>{empty.slice(-30).reverse().map(line)}</ol> : null}</> : null}
      {row.lots?.pieces ? <Pieces row={row} shelf={shelf} /> : null}
    </section>
  )
}
/** Buttons that turn a word on, one of them at a time. */
export const Words = ({ label, words, value, onPick }: { label: string; words: string[]; value: string; onPick: (word: string) => void }) => <div role="group" aria-label={label}>{words.map((one) => <button key={one} type="button" aria-pressed={value === one} onClick={() => onPick(value === one ? '' : one)}>{one}</button>)}</div>
/** The numbers of single pieces, to press the ones that are meant. */
export const Which = ({ label, all, chosen, onPick }: { label: string; all: Whereabouts[]; chosen: string[]; onPick: (ids: string[]) => void }) => <div role="group" aria-label={label} data-codes="">{all.slice(0, 200).map(({ piece }) => <button key={piece.id} type="button" aria-pressed={chosen.includes(piece.id)} onClick={() => onPick(chosen.includes(piece.id) ? chosen.filter((one) => one !== piece.id) : [...chosen, piece.id])}>{piece.code}</button>)}</div>
export const Small = ({ label, children }: { label: string; children: ReactNode }) => <div className="ws-lot-field"><label><span>{label}</span>{children}</label></div>
export const Many = ({ title, value, unit, onType, focus = true }: { title: string; value: string; unit: string; onType: (typed: string) => void; focus?: boolean }) => <label><span>{title}</span><span><input autoFocus={focus} inputMode="decimal" autoComplete="off" value={value} placeholder="0" onFocus={(event) => event.target.select()} onChange={(event) => onType(event.target.value)} /><small>{unitOf(addUp(value) ?? 0, unit)}</small></span></label>
/** Says why it was not done, or that it was. */
export function useAnswer() { const t = useStockWords(), { toast } = useToast(); return (said: Done | Refused | { left: number; gone: number }, title: string, done: string, undo?: () => void): boolean => { if ('ok' in said && !said.ok) { toast({ type: 'error', title: refusal(said.why, t, said.free) }); return false } toast({ type: 'success', title, description: done, ...(undo ? { action: { label: t.undo, onClick: undo } } : {}) }); return true } }

const DOES = ['counted', 'took', 'move', 'more1'] as const
function LotForm({ table, row, item, lot, onDone }: { table: Table; row: Row; item: Item; lot: Lot; onDone: () => void }) {
  const box = useBox(), t = useStockWords(), { lang } = useHouse(), currency = useCurrency(table), answer = useAnswer(), { batch, cells } = lot, own = !!row.lots?.pieces
  const [does, setDoes] = useState<(typeof DOES)[number]>(lot.left ? 'counted' : 'more1'), [place, setPlace] = useState(cells[0]?.place ?? ''), [typed, setTyped] = useState(''), [why, setWhy] = useState(''), [to, setTo] = useState(''), [chosen, setChosen] = useState<string[]>([]), [code, setCode] = useState(batch.code), [until, setUntil] = useState(batch.until ?? ''), [cost, setCost] = useState(lot.cents === undefined ? '' : major(lot.cents, currency)), [stop, setStop] = useState('')
  const here = own ? whereabouts(box, row).filter((one) => one.here && one.piece.batch === batch.id && one.place === place) : [], picks = here.length > 0 && (does === 'took' || does === 'move'), n = picks ? chosen.length : addUp(typed), left = cells.find((one) => one.place === place)?.left ?? 0, name = upFirst(batchName(batch, t, lang)), places = [...new Set(item.lots!.cells.map((one) => one.place))].filter((one) => one !== place)
  const keep = (event: FormEvent) => {
    event.preventDefault()
    if (does === 'more1') {
      const now = cost.trim() ? (/^[0.,\s]+$/.test(cost) ? 0 : cents(cost, currency)) : undefined
      box.together(() => {
        if (code.trim() !== batch.code || until !== (batch.until ?? '')) box.patch('batch', batch.id, { code: code.trim(), until: until || undefined })
        if (now !== undefined && now !== lot.cents) { const said = costAfterAll(box, row.id, batch.id, now); if ('left' in said) answer(said, `${name}: ${minor(now, currency)}`, said.gone ? `${t.goneToo} ${said.gone > 0 ? '+' : '−'}${minor(Math.abs(said.gone), currency)}` : '') }
        if (stop) { stopBatch(box, row.id, batch.id, stop) }
      })
      onDone(); return
    }
    if (n === undefined) return
    if (does === 'counted') { if (answer(countBatch(box, row.id, batch.id, place, n), name, n === left ? t.right : `${many(Math.abs(Math.round((n - left) * 1000) / 1000), item.unit)} ${n < left ? t.fewer : t.more}`)) onDone(); return }
    if (does === 'move') { if (answer(moveTo(box, row.id, batch.id, n, place, to, chosen), name, `${many(n, item.unit)} → ${to.trim() || t.usual}`)) onDone(); return }
    if (answer(goOut(box, row.id, n, { batch: batch.id, place, any: true, why: why || undefined, pieces: chosen }), name, `−${many(n, item.unit)}`, () => { const last = tripsOf(box, box.one('row', row.id)!).filter((one) => one.do === 'out' && one.batch === batch.id && one.by === box.me).at(-1); if (last) turnBack(box, last.id) })) onDone()
  }
  const got = does === 'more1' ? reached(item.lots!, batch.id) : []
  return (
    <form onSubmit={keep}>
      <h3>{name}</h3>
      {lot.left ? <div role="radiogroup" aria-label={name}>{DOES.map((one) => <button key={one} type="button" role="radio" aria-checked={does === one} onClick={() => { setDoes(one); setTyped(''); setChosen([]) }}>{t[one === 'counted' ? 'count1' : one]}</button>)}</div> : null}
      {does !== 'more1' && cells.length > 1 ? <Words label={t.where_} words={cells.map((one) => one.place || t.usual)} value={place || t.usual} onPick={(word) => { if (word) { setPlace(word === t.usual ? '' : word); setChosen([]) } }} /> : null}
      {does === 'more1' ? <>
        <Small label={t.batchNo}><input aria-label={t.batchNo} value={code} maxLength={60} autoComplete="off" onChange={(event) => setCode(event.target.value)} /></Small>
        <Small label={t.bestBy}><DateBox aria-label={t.bestBy} value={until} onChange={(event) => setUntil(event.target.value)} /></Small>
        <Small label={t.oneCost}><input aria-label={t.oneCost} inputMode="decimal" autoComplete="off" value={cost} onChange={(event) => setCost(event.target.value)} /></Small>
        {lot.stopped ? <button type="button" className="ws-quiet" onClick={() => { freeBatch(box, row.id, batch.id); onDone() }}>{t.let}</button> : lot.left ? <div className="ws-lot-field"><span>{t.stopWhy}</span><Words label={t.stopWhy} words={t.stopWhys.split('|')} value={stop} onPick={setStop} /></div> : null}
        {lot.stopped || stop ? <div className="ws-lot-got"><span>{t.got}</span>{got.length ? <ul>{got.slice(-12).reverse().map((one) => <li key={one.id}>{one.order && box.one('row', one.order) ? <a href={hrefOf(box, { of: 'row', id: one.order })}>{rowName(box, one.order)}</a> : <span>{one.trip?.who ?? one.trip?.why ?? t.took}</span>}<b>{many(-one.n, item.unit)}</b></li>)}</ul> : <p>{t.nobodyGot}</p>}</div> : null}
      </> : picks ? <div className="ws-lot-field"><span>{t.which}</span><Which label={t.which} all={here} chosen={chosen} onPick={setChosen} /></div> : <Many title={does === 'counted' ? t.howMany : t.howTook} value={typed} unit={item.unit} onType={setTyped} />}
      {does === 'took' ? <Words label={t.why} words={t.whys.split('|')} value={why} onPick={setWhy} /> : null}
      {does === 'move' ? <Small label={t.where1}><input aria-label={t.where1} list="ws-lot-places" value={to} maxLength={60} placeholder={place ? t.usual : ''} onChange={(event) => setTo(event.target.value)} /><datalist id="ws-lot-places">{places.filter(Boolean).map((one) => <option key={one} value={one} />)}</datalist></Small> : null}
      <footer><Button type="submit" disabled={does !== 'more1' && (n === undefined || (does !== 'counted' && !n) || (does === 'move' && to.trim() === place))}>{t.save}</Button>{does === 'counted' ? null : does === 'more1' ? <small>{lot.value ? `${t.worthNow} ${minor(lot.value, currency)}` : ''}</small> : <small>{many(left, item.unit)} {t.here}</small>}</footer>
    </form>
  )
}
function Rule({ row, onDone }: { row: Row; onDone: () => void }) {
  const box = useBox(), t = useStockWords(), lots = row.lots!, [months, setMonths] = useState(lots.months ? String(lots.months) : '')
  return (
    <form onSubmit={(event) => { event.preventDefault(); const n = Math.round(Number(months)); setRule(box, row.id, { months: n > 0 && n <= 600 ? n : undefined }); onDone() }}>
      <div className="ws-lot-field"><span>{t.rule}</span><Words label={t.rule} words={[t.ruleSoon, t.ruleFirst]} value={lots.by === 'soon' ? t.ruleSoon : t.ruleFirst} onPick={(word) => { if (word) setRule(box, row.id, { by: word === t.ruleFirst ? 'first' : 'soon' }) }} /></div>
      <Switch label={t.eachNo} checked={!!lots.pieces} onCheckedChange={(on: boolean) => setRule(box, row.id, { pieces: on || undefined })} />
      {lots.pieces ? <Small label={t.coverFor}><input aria-label={t.coverFor} inputMode="numeric" value={months} onChange={(event) => setMonths(event.target.value.replace(/\D/g, ''))} /></Small> : null}
      <footer><Button type="submit">{t.kept}</Button><button type="button" className="ws-quiet" onClick={() => { onlyCount(box, row.id); onDone() }}>{t.justCount}</button></footer>
    </form>
  )
}
const FEW = 6
function Pieces({ row, shelf }: { row: Row; shelf: Shelf }) {
  const box = useBox(), t = useStockWords(), { lang } = useHouse(), [open, setOpen] = useState(false), all = whereabouts(box, row), here = all.filter((one) => one.here), gone = all.filter((one) => one.on).sort((a, z) => (z.trip?.at ?? 0) - (a.trip?.at ?? 0)), lost = unnamed(tripsOf(box, row)), bare = shelf.cells.map((cell) => ({ cell, n: Math.round(cell.left - here.filter((one) => one.piece.batch === cell.batch.id && one.place === cell.place).length) })).filter((one) => one.n > 0), shown = open ? [...here, ...gone] : [...here, ...gone].slice(0, FEW)
  const whom = (one: Whereabouts) => one.who ?? (one.order ? rowName(box, one.order) : '') ?? ''
  return (
    <div className="ws-pieces">
      <h2>{t.pieces}</h2>
      {lost.map(({ trip, n }) => { const can = here.filter((one) => one.piece.batch === trip.batch); return <p key={trip.id} data-loud="">{formatNumber(n)} {t.lost}{can.length ? <Pop label={t.say} align="end" className="ws-stock-set" trigger={<button type="button" className="ws-quiet">{t.say}</button>}>{(close) => <Name all={can} most={n} onSay={(ids) => { nameThem(box, trip.id, ids); close() }} />}</Pop> : null}</p> })}
      {bare.map(({ cell, n }) => <p key={`${cell.batch.id} ${cell.place}`}>{formatNumber(n)} {t.noNumber}<Pop label={t.giveNo} align="end" className="ws-stock-set" trigger={<button type="button" className="ws-quiet">{t.giveNo}</button>}>{(close) => <Give onGive={(codes) => numberThem(box, row.id, cell.batch.id, cell.place, codes)} onDone={close} />}</Pop></p>)}
      <ul>{shown.map((one) => <li key={one.piece.id} data-here={one.here || undefined}><b><a href={to('after', 'piece', one.piece.id)}>{one.piece.code}</a></b><span>{one.here ? one.place || t.isHere : [whom(one) ? `${t.went1} ${whom(one)}` : one.why ?? t.took, one.on ? shortDay(one.on, lang) : ''].filter(Boolean).join(', ')}{one.until ? <small>{t.warranty} {new Intl.DateTimeFormat(lang === 'vi' ? 'vi-VN' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(Date.parse(`${one.until}T12:00:00`))}</small> : null}</span></li>)}</ul>
      {all.length > FEW ? <button type="button" className="ws-quiet" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? t.fewer1 : `${t.all} (${all.length})`}</button> : null}
    </div>
  )
}
function Name({ all, most, onSay }: { all: Whereabouts[]; most: number; onSay: (ids: string[]) => void }) { const t = useStockWords(), [chosen, setChosen] = useState<string[]>([]); return <form onSubmit={(event) => { event.preventDefault(); onSay(chosen) }}><div className="ws-lot-field"><span>{t.which}</span><Which label={t.which} all={all} chosen={chosen} onPick={(ids) => setChosen(ids.slice(-most))} /></div><footer><Button type="submit" disabled={!chosen.length}>{t.save}</Button></footer></form> }
function Give({ onGive, onDone }: { onGive: (codes: string[]) => Done | Refused; onDone: () => void }) { const t = useStockWords(), answer = useAnswer(), [typed, setTyped] = useState(''), codes = readCodes(typed); return <form onSubmit={(event) => { event.preventDefault(); if (answer(onGive(codes), t.serials, String(codes.length))) onDone() }}><Small label={t.serials}><textarea autoFocus rows={4} value={typed} placeholder={t.serialsHow} onChange={(event) => setTyped(event.target.value)} /></Small><footer><Button type="submit" disabled={!codes.length}>{t.save}</Button></footer></form> }
