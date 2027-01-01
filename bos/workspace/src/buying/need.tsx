// origin: a partner's screen, taken over as code and set on the box. One thing to order, in the drawer: how many, how it sold day by day, and every number the
// answer is made of, in words. How long the goods take and how they are sold are said here, once for this supplier or this thing.
import { useState } from 'react'
import { Button, Field, Input, QuantityStepper, formatCount, formatNumber, useToast } from '@siso-blocks/bos/ui'
import { ActionFoot, Paper, Sums } from '@siso-blocks/bos/desk'
import { useBox, useHouse } from '../base/box.ts'
import { to } from '../base/words.ts'
import { readNumber } from '../base/number.ts'
import { Picture } from '../base/picture.tsx'
import { inBoxes, useBoxT } from '../stock/box-say.ts'
import { loadOf, takesOf } from '../stock/load.ts'
import { ENOUGH } from '../stock/need.ts'
import { USUALLY, asSold, sayLead, sayTerm, type Plan } from '../stock/plan.ts'
import { lastCost, pictureOf } from './find.ts'
import { useL } from './load-say.ts'
import { useO, type O } from './order-say.ts'
import { day, fill, sum, typedCount } from './say.ts'
import type { May } from './use.ts'

const some = (n: number) => formatNumber(Math.round(n * 10) / 10), whole = (n: number) => formatNumber(Math.ceil(n - 1e-9))
/** What stands under the name, when there is something to say before the number. */
function says(t: O, one: Plan): string {
  if (one.stage === 'slow') return fill(t.slowWhy, { n: formatNumber(one.idle!), k: formatNumber(one.level) })
  if (one.rate === undefined) return one.stage === 'order' ? (one.line === undefined ? fill(t.soldFirst, { n: some(-one.level) }) : fill(t.atLine, { n: some(one.line) })) : one.days < ENOUGH.days ? fill(t.shortDays, { n: one.days, k: ENOUGH.days }) : fill(t.shortSold, { n: one.sales, k: ENOUGH.sold })
  return one.stage === 'fine' ? fill(t.fine, { n: whole(one.line!) }) : ''
}
/** Day by day: how many went, and the days there was none to sell. */
function Days({ one }: { one: Plan }) {
  const t = useO(), most = Math.max(1, ...one.path.map((each) => each.sold)), all = one.path.reduce((n, each) => n + each.sold, 0), dry = one.path.filter((each) => each.left <= 0 && !each.sold).length, said = fill(one.sales === 1 ? t.salesSay1 : t.salesSay, { n: some(all), k: one.sales })
  if (!all) return null
  return (
    <section className="ws-need-sold"><h4>{fill(t.sales, { n: one.path.length })}</h4>
      <div role="img" aria-label={said}>{one.path.map((each) => <i key={each.day} title={`${day(each.day)}: ${some(each.sold)}`} data-dry={each.left <= 0 && !each.sold ? '' : undefined} style={{ blockSize: `${each.sold ? Math.max(8, (each.sold / most) * 100) : 0}%` }} />)}</div>
      <p><span>{said}</span>{dry ? <span data-dry="">{dry === 1 ? t.dryOne : fill(t.dry, { n: dry })}</span> : null}</p>
    </section>
  )
}
/** A number kept as soon as one leaves the box. */
function Kept({ label, hint, value, parts, onKeep }: { label: string; hint?: string; value?: number; /** It need not be whole. */ parts?: boolean; onKeep: (n: number | undefined) => void }) {
  const [typed, setTyped] = useState(value ? parts ? formatCount(value, 4) : formatNumber(value) : ''), keep = () => { const said = typed.trim() ? (parts ? readNumber(typed) : typedCount(typed)) : undefined, n = said && said > 0 ? said : undefined; if (n !== value) onKeep(n) }
  return <Field label={label} {...(hint ? { hint } : {})}>{(control) => <Input {...control} inputMode={parts ? 'decimal' : 'numeric'} value={typed} onChange={(event) => setTyped(event.target.value)} onBlur={keep} onKeyDown={(event) => { if (event.key === 'Enter') keep() }} />}</Field>
}
export function Need({ one, may, picked, onPick }: { one: Plan; may: May; picked?: number; onPick: (n: number) => void }) {
  const box = useBox(), t = useO(), b = useBoxT(), house = useHouse(), { toast } = useToast(), face = pictureOf(box, one.row.id), [set, setMany] = useState<number>(), many = set ?? picked ?? one.n, cost = may.money ? lastCost(box, one.table, one.row) : undefined, why = says(t, one), { pack, least } = one.item, l = useL(), takes = takesOf(one.table, one.row)
  const term = (which: 'pack' | 'least' | 'm3' | 'kg') => (n: number | undefined) => { sayTerm(box, one, which, which === 'm3' ? l.piece : which === 'kg' ? l.kilo : t[which], n); setMany(undefined); toast({ type: 'success', title: t.saved }) }
  const lead = one.lead.days === 1 ? t.day : fill(t.days, { n: one.lead.days }), leadBy = one.lead.by === 'said' ? t.said : one.lead.by === 'took' ? fill(t.took, { n: one.lead.of! }) : one.lead.days === USUALLY ? t.usual : t.usualOwn
  return (
    <Paper>
      <header className="ws-buy-head"><span className="ws-need-face"><Picture {...(face ? { src: face } : {})} /></span><div><h3>{one.item.name}</h3><p>{[one.who || t.noSupplier, one.out && one.level > 0 && one.lasts! <= 365 ? `${t.runs} ${day(one.out)}` : one.level <= 0 ? t.none : ''].filter(Boolean).join(' · ')}</p></div></header>
      {why ? <p className="ws-buy-note">{why}</p> : null}
      {may.write && one.stage !== 'slow' ? <div className="ws-need-many"><QuantityStepper label={t.many} value={many} min={0} max={1e6} step={pack ?? 1} onValueChange={(n) => setMany(n)} /><p>{[inBoxes(b, { count: many, by: pack }), cost && many ? sum(Math.round(cost * many), house.currency, true) : ''].filter(Boolean).join(' · ')}</p></div> : null}
      <Days one={one} />
      <section className="ws-need-why"><h4>{t.why}</h4>
        <Sums rows={[
          one.rate !== undefined && { id: 'rate', label: t.rate, value: one.rate >= 1 ? fill(t.rateDay, { n: some(one.rate) }) : fill(t.rateWeek, { n: some(one.rate * 7) }) },
          { id: 'lead', label: t.takes, value: lead, note: leadBy },
          one.cushion !== undefined && { id: 'back', label: t.back, value: whole(one.cushion) },
          one.stage !== 'slow' && one.line !== undefined && { id: 'line', label: t.line, value: whole(one.line) }, one.stage !== 'slow' && one.upTo !== undefined && { id: 'upTo', label: t.upTo, value: whole(one.upTo) },
          { id: 'here', label: t.here, value: some(one.level) }, one.held > 0 && { id: 'held', label: t.held, value: `−${some(one.held)}` }, one.coming > 0 && { id: 'way', label: t.way, value: `+${some(one.coming)}` },
        ]} />
      </section>
      {may.write ? <section className="ws-need-terms"><h4>{t.terms}</h4><div>{one.from ? <Kept key={`l${one.lead.by === 'said' ? one.lead.days : ''}`} label={t.leadDays} {...(one.lead.by === 'said' ? { value: one.lead.days } : {})} onKeep={(n) => { sayLead(box, one.table, one.from!, n); setMany(undefined); toast({ type: 'success', title: t.saved }) }} /> : null}<Kept key={`p${pack}`} label={t.pack} {...(pack ? { value: pack } : {})} onKeep={term('pack')} /><Kept key={`m${least}`} label={t.least} {...(least ? { value: least } : {})} onKeep={term('least')} />{loadOf(one) ? <><Kept key={`v${takes.m3}`} label={l.piece} parts {...(takes.m3 ? { value: takes.m3 } : {})} onKeep={term('m3')} /><Kept key={`w${takes.kg}`} label={l.kilo} parts {...(takes.kg ? { value: takes.kg } : {})} onKeep={term('kg')} /></> : null}</div></section> : null}
      <ActionFoot><Button variant="outline" render={<a href={to('goods', one.row.id)} />} nativeButton={false}>{t.open}</Button>{may.write && one.stage !== 'slow' ? <Button disabled={!many} onClick={() => onPick(asSold(one, many))}>{fill(t.pick, { n: formatNumber(asSold(one, many)) })}</Button> : null}</ActionFoot>
    </Paper>
  )
}
