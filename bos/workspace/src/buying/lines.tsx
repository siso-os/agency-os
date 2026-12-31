// origin: a partner's screen, taken over as code and set on the box. The lines of a purchase: one search, the phone's camera or a hand scanner puts a
// thing on top, and taking it again adds one more, so a box is counted by scanning it. A row of a table from 1024 px; under it a card, with what comes off
// one press away. Enter goes from how many to the price, then back to the search. Whoever does not see what things cost types only how many.
import { useMemo, useRef, type KeyboardEvent, type ReactNode, type Ref } from 'react'
import { X } from 'lucide-react'
import { Button, Input, SegmentedControl, Textarea, formatNumber, useToast } from '@siso-blocks/bos/ui'
import { ScanMany, SearchPick, best, scanSound, useScanAnywhere, type PickAnswer } from '@siso-blocks/bos/desk'
import { useAll, useBox } from '../base/box.ts'
import { words } from '../base/words.ts'
import { whatIs } from '../base/code.ts'
import { useNotOne } from '../base/code-words.ts'
import { Two } from '../base/list.tsx'
import type { BuyLine } from '../base/model.ts'
import { useBoxT } from '../stock/box-say.ts'
import { eachOf, goBy, pieces } from '../stock/boxes.ts'
import { thingsOf, type Thing } from './find.ts'
import { MoneyBox, typedOf } from '../base/money-box.tsx'
import { useLineFocus } from './use-line-focus.ts'
import { fill, sum, typedCents, typedCount, useT } from './say.ts'
import { hundredths, lineSum } from './sums.ts'

/** A line as it is typed. */
export interface Typed { colour?: string; supplierCode?: string; id: string; stock: string; words: string; count: string; price: string; percent: string; off: string; codes: string; batch?: string; open?: boolean; /** Typed by the box of so many: how many boxes, and what a box costs. */ by?: number }
export const codesIn = (typed: string) => typed.split(/\r?\n/).map((one) => one.trim()).filter(Boolean)
/** As the rules read it; nothing when its percentage is none. */
export function readLine(line: Typed, currency: string): BuyLine | null {
  const percent = hundredths(line.percent), typed = typedCents(line.price, currency), price = typed === undefined ? undefined : eachOf(typed, line.by); if (percent === null || (typed !== undefined && price === undefined)) return null
  const off = typedCents(line.off, currency) || undefined, codes = codesIn(line.codes)
  return { id: line.id, ...(line.colour?.trim() ? { colour: line.colour.trim() } : {}), ...(line.supplierCode ? { supplierCode: line.supplierCode } : {}), stock: line.stock, words: line.words, count: pieces(typedCount(line.count), line.by), ...(line.by ? { by: line.by } : {}), ...(price === undefined ? {} : { price }), ...(percent ? { percent } : {}), ...(off ? { off } : {}), ...(codes.length ? { codes } : {}), ...(line.batch ? { batch: line.batch } : {}) }
}
/** The same line typed another way: by the piece or by the box, at the same price for each. */
export function typedBy(line: Typed, by: number | undefined, currency: string): Typed {
  const cents = typedCents(line.price, currency), one = cents === undefined ? undefined : eachOf(cents, line.by), { count } = goBy({ count: pieces(typedCount(line.count), line.by) }, by), { by: _by, ...rest } = line
  return { ...rest, ...(by ? { by } : {}), count: formatNumber(by ? count / by : count), price: one === undefined ? (by ? line.price : '') : typedOf(one * (by ?? 1), currency) }
}
/** What it comes to, or why it comes to nothing. */
export function comesTo(line: Typed, currency: string): number | 'percent' | 'off' | 'split' | null { const read = readLine(line, currency); if (!read) return hundredths(line.percent) === null ? 'percent' : 'split'; try { return lineSum(read) } catch { return 'off' } }

const useColour = words({ colour: 'Supplier colour' }, { colour: 'Màu của nhà cung cấp' })
export function Lines({ lines, setLines, money, currency, own }: { lines: Typed[]; setLines: (change: (lines: Typed[]) => Typed[]) => void; money: boolean; currency: string; own: boolean }) {
  const box = useBox(), t = useT(), b = useBoxT(), rows = useAll('row'), tables = useAll('table'), search = useRef<HTMLInputElement>(null), list = useRef<HTMLUListElement>(null)
  const colour = useColour().colour, colours = box.one('house', 'house')?.sellingPolicy?.manualBuying
  const things = useMemo(() => thingsOf(box), [box, rows, tables]), byId = new Map(things.map((one) => [one.id, one]))
  const take = (thing: Pick<Thing, 'id' | 'name'>) => setLines((all) => { const had = [...all].reverse().find((one) => one.stock === thing.id && !one.by && !one.supplierCode && !one.colour && !one.batch); return had ? all.map((one) => (one === had ? { ...one, count: formatNumber(typedCount(one.count) + 1) } : one)) : [...all, { id: `${thing.id}#${all.length}#${Date.now().toString(36)}`, stock: thing.id, words: thing.name, count: '1', price: '', percent: '', off: '', codes: '' }] })
  const set = (id: string, part: Partial<Typed>) => setLines((all) => all.map((one) => (one.id === id ? { ...one, ...part } : one)))
  const focus = useLineFocus(list)
  const enter = (event: KeyboardEvent<HTMLLIElement>) => {
    if (event.key !== 'Enter' || !(event.target instanceof HTMLInputElement)) return
    event.preventDefault(); const all = [...event.currentTarget.querySelectorAll<HTMLInputElement>('input')], next = money && event.target === all[0] ? all[1] : search.current; next?.focus(); next?.select()
  }
  return (
    <div className="ws-buy-lines" data-money={money || undefined}>
      <FindThing things={things} label={t.product} inputRef={search} onTake={take} onPick={(one) => { take(one); focus(one.id) }} />
      {lines.length ? <>
        <div className="ws-buy-names" aria-hidden="true"><span>{t.thing}</span><span>{t.many}</span>{money ? <><span>{t.price}</span><span>{t.percent}</span><span>{t.offLine}</span><span>{t.lineSum}</span></> : null}<span /></div>
        <ul ref={list} aria-label={t.lines}>
          {[...lines].reverse().map((line) => { // the last one taken on top, where the eye is
            const thing = byId.get(line.stock), pack = line.by ?? thing?.pack, total = comesTo(line, currency), n = line.words
            return (
              <li key={line.id} data-line={line.stock} data-open={line.open || line.percent || line.off ? '' : undefined} onKeyDown={enter}>
                <Two picture={thing?.picture ?? ''} top={n} under={<span translate="no" className="notranslate">{[thing?.codes[0], line.supplierCode, line.colour, thing?.brand, thing?.level === undefined ? '' : fill(t.stock, { n: formatNumber(thing.level) })].filter(Boolean).join(' · ')}</span>} />
                <Cell label={t.many}><Input aria-label={fill(t.countOf, { n })} value={line.count} inputMode="decimal" autoComplete="off" onChange={(event) => set(line.id, { count: event.target.value.replace(/[^\d.,]/g, '') })} /></Cell>
                {money ? <>
                  <Cell label={line.by ? b.price : t.price}><MoneyBox hideLabel label={line.by ? `${b.price}: ${n}` : fill(t.priceOf, { n })} value={line.price} currency={currency} onValueChange={(price) => set(line.id, { price })} /></Cell>
                  <Cell label={t.percent} less><Input aria-label={fill(t.percentOf, { n })} value={line.percent} inputMode="decimal" autoComplete="off" onChange={(event) => set(line.id, { percent: event.target.value })} /></Cell>
                  <Cell label={t.offLine} less><MoneyBox hideLabel label={fill(t.offOf, { n })} value={line.off} currency={currency} onValueChange={(off) => set(line.id, { off })} /></Cell>
                  <span className="ws-buy-line-sum"><button type="button" onClick={() => set(line.id, { open: true })}>{t.addOff}</button><b className={typeof total === 'string' ? 'text-crit' : undefined}>{total === 'percent' ? t.badShort : total === 'off' ? t.tooMuch : total === 'split' ? '—' : total === null ? '—' : sum(total, currency, own)}</b></span>
                </> : null}
                <Button variant="ghost" size="icon" aria-label={fill(t.remove, { n })} onClick={() => setLines((all) => all.filter((one) => one.id !== line.id))}><X aria-hidden="true" /></Button>
                {colours && !line.supplierCode ? <label className="ws-buy-by-box">{colour}<Input aria-label={colour + ' · ' + n} value={line.colour ?? ''} maxLength={80} onChange={event => set(line.id, { colour: event.target.value })} /></label> : null}
                {thing?.pieces ? <Codes name={n} many={pieces(typedCount(line.count), line.by)} value={line.codes} onChange={(codes) => set(line.id, { codes })} /> : null}
                {pack ? <span className="ws-buy-by-box"><SegmentedControl label={fill(b.how, { n })} value={line.by ? 'box' : 'one'} onValueChange={(to) => setLines((all) => all.map((one) => (one.id === line.id ? typedBy(one, to === 'box' ? pack : undefined, currency) : one)))} options={[{ value: 'one', label: b.piece }, { value: 'box', label: fill(b.of, { k: formatNumber(pack) }) }]} /></span> : null}
                {total === 'split' ? <p className="ws-buy-split" role="alert">{fill(b.split, { k: formatNumber(line.by!) })}</p> : null}
              </li>
            )
          })}
        </ul>
      </> : <p className="ws-buy-none">{t.empty}</p>}
    </div>
  )
}
/** A thing by its name, its code, the phone's camera or a hand scanner. `onPick` when it was chosen by hand, and the hand is on the keys. */
export function FindThing({ things, label, inputRef, onTake, onPick = onTake }: { things: Thing[]; label: string; inputRef?: Ref<HTMLInputElement>; onTake: (thing: Pick<Thing, 'id' | 'name'>) => void; onPick?: (thing: Pick<Thing, 'id' | 'name'>) => void }) {
  const t = useT(), { toast } = useToast(), box = useBox(), notOne = useNotOne()
  const find = (q: string): PickAnswer[] => best(q, things, (one) => ({ label: one.name, codes: one.codes, more: [one.brand] })).slice(0, 20).map((one) => ({ value: one.id, label: one.name, hint: [one.codes[0], one.brand].filter(Boolean).join(' · '), meta: one.level === undefined ? undefined : fill(t.stock, { n: formatNumber(one.level) }), codes: one.codes }))
  const hear = (code: string) => { const heard = whatIs(things, code, box.all('batch')); if (!('one' in heard)) throw new Error(notOne(heard, code)); onTake(heard.one); return heard.one.name }
  useScanAnywhere((code) => { try { hear(code); scanSound(true) } catch (error) { scanSound(false); toast({ type: 'error', title: error instanceof Error ? error.message : String(error) }) } })
  return <div className="ws-buy-find"><SearchPick label={label} hideLabel placeholder={t.productHint} find={find} onPick={(one) => onPick({ id: one.value, name: one.label })} none={() => t.productNone} {...(inputRef ? { inputRef } : {})} /><ScanMany onScan={hear} /></div>
}
/** A cell, its column's name above it on a phone; the head of the table says it from 1024 px. `less`: behind "Take something off" there. */
function Cell({ label, less, children }: { label: string; less?: boolean; children: ReactNode }) { return <span className="ws-buy-field" data-less={less || undefined}><span aria-hidden="true">{label}</span>{children}</span> }
/** The numbers on the pieces, one a line: typed, read by a hand scanner, or with the phone's camera. */
function Codes({ name, many, value, onChange }: { name: string; many: number; value: string; onChange: (value: string) => void }) {
  const t = useT(), here = codesIn(value).length, over = here > many
  return (
    <div className="ws-buy-codes">
      <Textarea data-scan="" aria-label={`${t.codes}: ${name}`} rows={Math.min(here + 1, 6)} value={value} translate="no" className="font-mono notranslate" placeholder={t.codesHint} onChange={(event) => onChange(event.target.value)} />
      <p><span className={over ? 'text-crit' : undefined} role={over ? 'alert' : undefined}>{over ? t.codesMore : fill(t.codesCount, { n: formatNumber(here), sl: formatNumber(many) })}</span><ScanMany onScan={(code) => onChange([value.trim(), code.trim()].filter(Boolean).join('\n'))} /></p>
    </div>
  )
}
