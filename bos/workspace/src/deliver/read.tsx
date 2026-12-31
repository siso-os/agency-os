// origin: a partner's screen, drawn in our own hand. A file is read: whose it is, what each line of it would do, and what belongs to nothing of ours, by name. Nothing
// is written before somebody saves it, and the same file is never written twice.
import { useMemo, useState } from 'react'
import { FileSpreadsheet, Upload } from 'lucide-react'
import { Button, DateBox, Field, Input, SegmentedControl, StateNotice, useToast } from '@siso-blocks/bos/ui'
import { ActionFoot, Chips, Fold, Switch } from '@siso-blocks/bos/desk'
import { useBox, useHouse } from '../base/box.ts'
import { Top } from '../base/list.tsx'
import type { ReportLine } from '../base/model.ts'
import { to } from '../base/words.ts'
import type { Sheet } from '../sheets-in/study.ts'
import { dayKey } from '../fields/values.ts'
import { exact, numbered } from '../till/said.ts'
import { LARGEST, markOf, MOST_ROWS, readSheets } from './cells.ts'
import { LineRow } from './lines.tsx'
import { plan, readOrders, saveOrders } from './market.ts'
import { MARKET_NAMES, MARKETS, type Market } from './market-words.ts'
import { hold, readPayout, savePayout } from './payout.ts'
import { carrierOf, carriersOf } from './parcel.ts'
import { tally } from './report.ts'
import { canPost, roleOf } from './review.ts'
import { day, fill, form, useReview, useT } from './say.ts'
import { settle, wasRead } from './settle.ts'
import { readFile, study } from './statement.ts'
import { useMoney } from './use.ts'

type What = 'carrier' | 'orders' | 'payout'
interface Taken { name: string; mark: string; sheets: Sheet[] }
/** What a file would do, whoever sent it. */
interface Preview { paid?: string; lines: ReportLine[]; notes?: string[]; pays?: boolean; save: () => { id: string } | undefined }
export function ReadForm({ onDone }: { onDone: (report?: string) => void }) {
  const box = useBox(), r = useReview(), role = roleOf(box, box.one('person', box.me)), t = useT(), house = useHouse(), { currency } = house, money = useMoney(), { toast } = useToast(), today = dayKey(Date.now()), carriers = carriersOf(house).filter((one) => one.by !== 'own' && !one.off)
  const [date, setDate] = useState(''), [stale, setStale] = useState(false)
  const [what, setWhat] = useState<What>('carrier'), [carrier, setCarrier] = useState(carriers[0]?.id ?? ''), [market, setMarket] = useState<Market>('shopee'), [file, setFile] = useState<Taken>(), [wrong, setWrong] = useState<'big' | 'cannot'>(), [over, setOver] = useState(false), [column, setColumn] = useState(''), [pays, setPays] = useState<boolean>()
  const take = async (one?: File) => {
    if (!one) return
    setDate(''); setStale(false); setWrong(undefined); setColumn(''); setPays(undefined); setFile(undefined); if (one.size > (what === 'carrier' ? 2_000_000 : LARGEST)) { setWrong('big'); return }
    try { const [sheets, mark] = await Promise.all([readSheets(one), markOf(one)]); if (sheets.reduce((n, sheet) => n + sheet.cells.length, 0) > MOST_ROWS) { setWrong('big'); return } setFile({ name: one.name, mark, sheets }) } catch { setWrong('cannot') }
  }
  const had = file && wasRead(box, file.mark), got = useMemo((): Preview | { why: string; headings?: string[] } | undefined => {
    if (!file || had) return undefined
    const { sheets, name, mark } = file
    if (what === 'orders') {
      const read = readOrders(sheets, currency, today)
      if ('why' in read) return read.why === 'headings' ? { why: read.market ? fill(t.lacks, { who: MARKET_NAMES[read.market], what: read.lacks.join(', ') }) : t.cannotOrders, headings: read.headings } : { why: read.why === 'mixed' ? t.mixed : t.sheets }
      const plans = plan(box, read), strange = plans.filter((one) => one.does === 'new').reduce((n, one) => n + one.strange.length, 0), back = plans.filter((one) => one.back).length
      const lines: ReportLine[] = [...plans.map(({ sale, does, had: order }): ReportLine => ({ row: sale.row, name: sale.id, is: does === 'new' ? 'right' : does === 'on' ? 'moved' : 'known', ...(does === 'new' || does === 'on' ? {} : { why: does }), ...(order ? { order: order.id } : {}), cents: sale.lines.reduce((n, one) => n + one.count * (one.price ?? 0), 0) - (sale.off ?? 0) })), ...read.refused.map(({ row, name: id, why, word }): ReportLine => ({ row, name: id || `${row}`, is: 'refused', why: word ? `word:${word}` : why }))]
      return { lines, notes: [MARKET_NAMES[read.market], read.from && read.until ? `${day(read.from)} – ${day(read.until)}` : '', back ? fill(t.back_, { n: back }) : '', strange ? fill(t.strange, { n: strange }) : ''].filter(Boolean), save: () => saveOrders(box, read, { file: name, mark }) }
    }
    if (what === 'payout') { const read = readPayout(sheets, currency, today); return 'headings' in read ? { why: t.heads, headings: read.headings } : { lines: hold(box, read.rows, today), save: () => savePayout(box, market, read, { file: name, mark, words: t.feeMarket }) } }
    const read = readFile(sheets, currency, today, column ? { code: column } : {}); if ('headings' in read) return { why: t.heads, headings: read.headings }
    const on = pays ?? read.pays, paid = date || read.paid, steps = study(box, carrier, { ...read, paid }, today, on)
    return { paid: paid ?? today, lines: steps.map((one) => one.line), ...(read.rows.some((one) => one.cod) ? { pays: on } : {}), save: () => settle(box, { carrier, from: carrierOf(house, carrier).name, file: name, mark, words: t.feeOf, steps, ...(read.bill ? { bill: read.bill } : {}), ...(paid ? { paid } : {}) }) }
  }, [file, had, what, currency, today, carrier, column, pays, date, market, box, house, t])
  const shown = got && 'lines' in got ? got : undefined, sum = shown ? tally(shown.lines) : undefined, works = sum ? sum.right + sum.moved : 0, asks = shown?.lines.filter((one) => one.is === 'differs' || one.is === 'unknown' || one.is === 'refused') ?? [], fine = shown?.lines.filter((one) => !asks.includes(one)) ?? []
  const save = () => { const done = shown?.save(); if (done) { toast({ type: 'success', title: t.saved }); onDone(done.id) } else setStale(true) }
  return (
    <div className="ws-dlv-form">
      <SegmentedControl label={t.what} value={what} onValueChange={(next) => setWhat(next as What)} options={[{ value: 'carrier', label: t.carrierFile }, { value: 'orders', label: t.orderFile }, { value: 'payout', label: t.payoutShort }]} />
      {what === 'carrier' ? (carriers.length ? <Chips label={t.whose} value={carrier} onValueChange={(next) => { if (next) setCarrier(next) }} options={carriers.map((one) => ({ value: one.id, label: one.name }))} /> : <StateNotice kind="empty" title={t.noCarrier} action={<Button variant="outline" nativeButton={false} render={<a href={to('deliver', 'carriers')} />}>{t.add}</Button>} />) : what === 'payout' ? <Chips label={t.which} value={market} onValueChange={(next) => { if (next) setMarket(next as Market) }} options={MARKETS.map((value) => ({ value, label: MARKET_NAMES[value] }))} /> : null}
      <label className="ws-dlv-drop" data-over={over || undefined} data-has={file ? '' : undefined} onDragOver={(event) => { event.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={(event) => { event.preventDefault(); setOver(false); void take(event.dataTransfer.files[0]) }}>
        <FileSpreadsheet aria-hidden="true" /><span><b>{file ? file.name : t.drop}</b>{file ? null : <small>{t.dropLine}</small>}</span><i><Upload aria-hidden="true" />{t.pick}</i>
        <input type="file" accept=".xlsx,.csv,.tsv,.txt,text/csv" className="sr-only" onChange={(event) => { void take(event.target.files?.[0]); event.target.value = '' }} />
      </label>
      {wrong ? <StateNotice kind="error" title={t[wrong]} /> : null}
      {had ? <StateNotice kind="stale" title={fill(t.known, { d: day(dayKey(had.at)) })} action={<Button variant="outline" onClick={() => onDone(had.id)}>{t.openIt}</Button>} /> : null}
      {got && 'why' in got ? <section className="ws-dlv-ask"><p role="alert">{got.why}</p>{got.headings?.length ? (what === 'carrier' ? <><p className="ws-dlv-soft">{t.column}</p><Chips label={t.column} value={column} onValueChange={setColumn} options={got.headings.map((value) => ({ value, label: value }))} /></> : <p className="ws-dlv-soft">{got.headings.join(', ')}</p>) : null}</section> : null}
      {shown && sum ? <>
        {what === 'orders' ? <Top figure={`${sum.right}`} says={t.newMany} line={[sum.moved ? fill(t.moveMany, { n: sum.moved }) : '', ...(shown.notes ?? [])].filter(Boolean).join(' · ')} /> : shown.pays === false ? <Top figure={numbered(sum.moved)} says={form(sum.moved, t.movedOn)} /> : <Top figure={exact(sum.came, currency)} says={t.came} {...(sum.fees ? { line: what === 'carrier' ? `${fill(t.kept, { v: money(sum.fees) })}, ${fill(t.bank, { v: money(sum.came - sum.fees) })}` : fill(t.kept, { v: money(sum.fees) }) } : {})} />}
        {shown.pays === undefined ? null : <label className="ws-dlv-turn"><span>{t.pays}<small>{shown.pays ? '' : t.paysWhy}</small></span><Switch checked={shown.pays} onCheckedChange={setPays} label={t.pays} /></label>}
        {what === 'carrier' && shown.pays ? <Field label={r.date}>{props => <DateBox {...props} max={today} value={shown.paid} onChange={event => setDate(event.target.value)} />}</Field> : null}
        {asks.length ? <section aria-label={t.open}><h3 className="ws-dlv-h">{fill(t.openOne, { n: asks.length })}</h3><ul className="ws-dlv-lines">{asks.map((one) => <LineRow key={`${one.row}-${one.name}`} line={one} currency={currency} />)}</ul></section> : null}
        {fine.length ? <Fold title={fill(form(fine.length, t.linesMany), { n: fine.length })} open={!asks.length}><ul className="ws-dlv-lines">{fine.map((one) => <LineRow key={`${one.row}-${one.name}`} line={one} currency={currency} />)}</ul></Fold> : null}
        {stale ? <p role="alert">{r.stale}</p> : null}
        {what === 'carrier' ? <small className="ws-dlv-soft">{r.warning} {canPost(role) ? '' : r.waitPost}</small> : null}
        <ActionFoot stick {...(works ? {} : { note: t.nothingNew })}><Button variant="ghost" onClick={() => onDone()}>{t.cancel}</Button><Button disabled={(what === 'carrier' && !role) || !shown.lines.length || (!works && !asks.length)} onClick={save}>{t.keep}</Button></ActionFoot>
      </> : null}
    </div>
  )
}
