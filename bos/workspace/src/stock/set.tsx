// origin: siso build. The number on a shelf, pressed: somebody counted it, some more came, or some were taken out.
import { useState, type ReactElement } from 'react'
import { Button, DateBox, Select, Switch, useToast } from '@siso-blocks/bos/ui'
import { cents } from '../money/sums.ts'
import { Many, Small, useAnswer, Which, Words } from './batches.tsx'
import { countBatch, goOut, takeIn, turnBack, whereabouts } from './goods.ts'
import { readCodes } from './pieces.ts'
import { useBox, useHouse } from '../base/box.ts'
import type { Table } from '../base/model.ts'
import { Pop } from '../base/pop.tsx'
import { setValue } from '../fields/values.ts'
import { addUp, came, costOf, type Item } from './shelf.ts'
import { batchName, many, shortDay, unitOf, useStockWords, type StockWords } from './stock-words.ts'
import { foundIt, tripsOf } from './stock.ts'
import './stock.css'

const WAYS = ['counted', 'arrived', 'took'] as const
type Way = (typeof WAYS)[number]
/** What a count says about the number that stood there. */
export const versus = (t: StockWords, n: number, was: number | undefined, unit = '', got?: number) => (was === undefined ? t.first : got ? `${t.cameToo}: ${many(got, unit)}` : n === was ? t.right : `${many(Math.abs(Math.round((n - was) * 1000) / 1000), unit)} ${n < was ? t.fewer : t.more}`)

export function SetNumber({ table, item, start = 'counted', children }: { table: Table; item: Item; start?: Way; children: ReactElement }) {
  const t = useStockWords()
  return <Pop label={`${t.change}: ${item.name}`} align="end" className={item.lots ? 'ws-stock-set ws-lot-set' : 'ws-stock-set'} trigger={children}>{(close) => item.lots ? <ByBatch table={table} item={item} start={start} onDone={close} /> : <Form table={table} item={item} start={start} onDone={close} />}</Pop>
}
function Form({ table, item, start, onDone }: { table: Table; item: Item; start: Way; onDone: () => void }) {
  const box = useBox(), t = useStockWords(), { lang } = useHouse(), { toast } = useToast(), due = item.row.coming?.n
  const [way, setWay] = useState<Way>(start), [typed, setTyped] = useState(start === 'arrived' && due ? String(due) : ''), [why, setWhy] = useState(''), [rest, setRest] = useState(true)
  const n = addUp(typed), short = way === 'arrived' && due !== undefined && n !== undefined && n < due, title = way === 'counted' ? t.howMany : way === 'arrived' ? t.howCame : t.howTook
  const keep = () => {
    if (n === undefined || (way !== 'counted' && !n)) return
    if (way === 'counted') { setValue(box, item.row, table.stock!.field, n); toast({ type: 'success', title: item.name, description: versus(t, n, item.level, item.unit, foundIt(n, item.level, due)) }) } else came(box, table, item.row, way === 'arrived' ? n : -n, { ...(why.trim() ? { why: why.trim() } : {}), rest: short && rest })
    onDone()
  }
  return (
    <form onSubmit={(event) => { event.preventDefault(); keep() }}>
      <div role="radiogroup" aria-label={t.change}>{WAYS.map((one) => <button key={one} type="button" role="radio" aria-checked={way === one} onClick={() => { setWay(one); setTyped(one === 'arrived' && due ? String(due) : '') }}>{t[one]}</button>)}</div>
      <label><span>{title}</span><span><input key={way} autoFocus inputMode="decimal" autoComplete="off" value={typed} placeholder="0" onFocus={(event) => event.target.select()} onChange={(event) => setTyped(event.target.value)} /><small>{unitOf(n ?? 0, item.unit)}</small></span></label>
      {way === 'counted' ? <p aria-live="polite">{n === undefined ? '' : versus(t, n, item.level, item.unit, foundIt(n, item.level, due))}</p> : null}
      {way === 'took' ? <div role="group" aria-label={t.why}>{t.whys.split('|').map((one) => <button key={one} type="button" aria-pressed={why === one} onClick={() => setWhy(why === one ? '' : one)}>{one}</button>)}</div> : null}
      {short ? <Switch label={`${t.rest} (${many(Math.round((due - n) * 1000) / 1000, item.unit)})`} checked={rest} onCheckedChange={(on: boolean) => setRest(on)} /> : null}
      <footer><Button type="submit" disabled={n === undefined || (way !== 'counted' && !n)}>{t.save}</Button>{item.counted ? <small>{t.counted} {new Intl.DateTimeFormat(lang === 'vi' ? 'vi-VN' : 'en-GB', { day: 'numeric', month: 'short' }).format(item.counted.at)}</small> : null}</footer>
    </form>
  )
}
/** The same three for one that is kept by batch: each batch is counted, what comes is a batch, and what goes leaves the next one unless somebody says which. */
function ByBatch({ table, item, start, onDone }: { table: Table; item: Item; start: Way; onDone: () => void }) {
  const box = useBox(), t = useStockWords(), { lang, currency: own } = useHouse(), answer = useAnswer(), { row, unit } = item, lots = item.lots!, due = row.coming?.n, currency = costOf(table)?.currency ?? own, single = !!row.lots?.pieces, last = lots.lots.map((one) => one.batch).filter((one) => !one.first).sort((a, z) => z.at - a.at)[0]
  const [way, setWay] = useState<Way>(start === 'counted' && !lots.cells.length ? 'arrived' : start), [typed, setTyped] = useState(start === 'arrived' && due ? String(due) : ''), [found, setFound] = useState<Record<string, string>>({}), [why, setWhy] = useState(''), [batch, setBatch] = useState(''), [chosen, setChosen] = useState<string[]>([]), [rest, setRest] = useState(true)
  const [code, setCode] = useState(''), [until, setUntil] = useState(''), [cost, setCost] = useState(''), [from, setFrom] = useState(last?.from ?? item.from), [place, setPlace] = useState(''), [serials, setSerials] = useState('')
  const codes = readCodes(serials), here = single ? whereabouts(box, row).filter((one) => one.here && (!batch || one.piece.batch === batch)) : [], picks = way === 'took' && here.length > 0, n = picks ? chosen.length : way === 'arrived' && codes.length ? codes.length : addUp(typed), short = way === 'arrived' && due !== undefined && n !== undefined && n < due, counts = lots.cells.flatMap((cell) => { const said = addUp(found[`${cell.batch.id} ${cell.place}`] ?? ''); return said === undefined ? [] : [{ cell, said }] }), next = lots.lots.find((one) => one.free > 0)
  const keep = () => {
    if (way === 'counted') { const off = counts.filter(({ cell, said }) => said !== cell.left).length; box.together(() => { for (const { cell, said } of counts) answer(countBatch(box, row.id, cell.batch.id, cell.place, said), batchName(cell.batch, t, lang), versus(t, said, cell.left, unit)) }); if (counts.length || off) onDone(); return }
    if (!n) return
    if (way === 'arrived') { const paid = cost.trim() ? (/^[0.,\s]+$/.test(cost) ? 0 : cents(cost, currency)) : undefined; if (answer(takeIn(box, row.id, { n, code, from, place: place.trim(), codes, rest: short && rest, ...(until ? { until } : {}), ...(paid === undefined ? {} : { cents: paid }) }), item.name, `+${many(n, unit)}`)) onDone(); return }
    const said = goOut(box, row.id, n, { any: true, ...(why ? { why } : {}), ...(batch ? { batch } : {}), pieces: chosen }), ids = tripsOf(box, box.one('row', row.id)!).filter((one) => one.do === 'out' && !one.read).slice(-(said.ok ? said.parts.length : 0)).map((one) => one.id)
    if (answer(said, item.name, said.ok ? said.parts.map((one) => `−${many(one.n, unit)}, ${batchName(one.batch!, t, lang)}`).join(' · ') : '', () => { for (const one of ids) turnBack(box, one) })) onDone()
  }
  return (
    <form onSubmit={(event) => { event.preventDefault(); keep() }}>
      <div role="radiogroup" aria-label={t.change}>{WAYS.map((one) => <button key={one} type="button" role="radio" aria-checked={way === one} onClick={() => { setWay(one); setTyped(one === 'arrived' && due ? String(due) : '') }}>{t[one]}</button>)}</div>
      {way === 'counted' ? <fieldset className="ws-lot-counts"><legend>{t.countEach}</legend>{lots.cells.map((cell, at) => { const key = `${cell.batch.id} ${cell.place}`; return <label key={key}><span><b>{batchName(cell.batch, t, lang)}</b><small>{[cell.place || (lots.cells.some((one) => one.batch.id === cell.batch.id && one.place) ? t.usual : ''), cell.batch.until ? `${t.best} ${shortDay(cell.batch.until, lang)}` : ''].filter(Boolean).join(' · ')}</small></span><input autoFocus={!at} inputMode="decimal" autoComplete="off" value={found[key] ?? ''} placeholder="?" onChange={(event) => setFound({ ...found, [key]: event.target.value })} /></label> })}</fieldset>
        : picks ? <div className="ws-lot-field"><span>{t.which}</span><Which label={t.which} all={here} chosen={chosen} onPick={setChosen} /></div> : <Many key={way} title={way === 'arrived' ? t.howCame : t.howTook} value={way === 'arrived' && codes.length ? String(codes.length) : typed} unit={unit} onType={setTyped} />}
      {way === 'arrived' ? <div className="ws-lot-more">
        <Small label={t.batchNo}><input aria-label={t.batchNo} value={code} maxLength={60} autoComplete="off" onChange={(event) => setCode(event.target.value)} /></Small>
        <Small label={t.bestBy}><DateBox aria-label={t.bestBy} value={until} onChange={(event) => setUntil(event.target.value)} /></Small>
        <Small label={`${t.oneCost} (${currency})`}><input aria-label={`${t.oneCost} (${currency})`} inputMode="decimal" autoComplete="off" value={cost} onChange={(event) => setCost(event.target.value)} /></Small>
        <Small label={t.from}><input aria-label={t.from} value={from} maxLength={80} autoComplete="off" onChange={(event) => setFrom(event.target.value)} /></Small>
        <Small label={t.where_}><input aria-label={t.where_} value={place} maxLength={60} placeholder={item.place || t.usual} autoComplete="off" onChange={(event) => setPlace(event.target.value)} /></Small>
        {single ? <Small label={t.serials}><textarea rows={3} value={serials} placeholder={t.serialsHow} onChange={(event) => setSerials(event.target.value)} /></Small> : null}
      </div> : null}
      {way === 'took' ? <>
        {lots.cells.length > 1 ? <Small label={t.whichB}><Select value={batch} onChange={(event) => { setBatch(event.target.value); setChosen([]) }}><option value="">{t.itself}{next ? `: ${batchName(next.batch, t, lang)}` : ''}</option>{lots.lots.filter((one) => one.left).map((one) => <option key={one.batch.id} value={one.batch.id}>{batchName(one.batch, t, lang)} ({many(one.left, unit)})</option>)}</Select></Small> : null}
        <Words label={t.why} words={t.whys.split('|')} value={why} onPick={setWhy} />
      </> : null}
      {short ? <Switch label={`${t.rest} (${many(Math.round((due - n) * 1000) / 1000, unit)})`} checked={rest} onCheckedChange={(on: boolean) => setRest(on)} /> : null}
      <footer><Button type="submit" disabled={way === 'counted' ? !counts.length : !n}>{t.save}</Button></footer>
    </form>
  )
}
