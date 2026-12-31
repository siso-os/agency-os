// origin: siso build. Our own selling price, changed beside what the suppliers have: one from its drawer, or all that are ticked in one go. What a line would
// become is said under it before anything is written, and what may not be done says why.
import { useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { Button, Field, Input, SegmentedControl, formatNumber } from '@siso-blocks/bos/ui'
import { ActionFoot } from '@siso-blocks/bos/desk'
import { Two } from '../base/list.tsx'
import { sum } from '../base/money-say.ts'
import type { PriceRun } from '../prices/door.ts'
import { Impact, usePriceWords } from '../prices/editor.tsx'
import { fill } from './say.ts'
import { useOurPrice, usePriceForm, usePriceRuns, usePricesT, usePricesTold, useStands, type PriceLineShown } from './use-our-prices.ts'
import type { May } from './use.ts'
import type { Good } from './work.ts'

export function OurPrices({ goods, may, onDone, onCancel }: { goods: readonly Good[]; may: May; onDone: (run: PriceRun) => void; onCancel: () => void }) {
  const form = usePriceForm(goods, may, onDone), { t, plan, known, single, large, said, n } = form, rules = usePriceWords()
  const why = ({ why: no }: PriceLineShown) => (!no ? '' : no === 'cost' || no === 'floor' ? (may.money ? rules[no] : t.under) : no === 'large' || no === 'reason' || no === 'owner' ? rules[no] : no === 'may' || no === 'many' || no === 'none' ? t[no] : t.unread)
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {single ? null : <div className="ws-price-all">
        <SegmentedControl label={t.by} value={form.how} onValueChange={form.turn} options={[{ value: 'percent', label: t.percent }, { value: 'amount', label: t.amount }]} />
        <Input aria-label={t.by} inputMode="text" placeholder={t.byHint} value={form.by} onChange={(event) => form.setBy(event.target.value)} />
        <Button variant="outline" disabled={!form.canFill} onClick={form.fillAll}>{t.fill}</Button>
      </div>}
      {known.length ? <div className="grid justify-items-start gap-1"><Button size="sm" variant="outline" onClick={form.takeTheirs}>{single ? fill(t.theirsOne, { v: sum(known[0]!.cents, known[0]!.one.currency, true) }) : fill(t.theirs, { n: formatNumber(known.length) })}</Button>{form.left ? <small className="text-muted-foreground">{fill(t.apart, { n: formatNumber(form.left) })}</small> : null}</div> : null}
      <ul className="ws-price-list">{form.lines.map((line) => {
        const { one, was, cents } = line, says = single && line.why === 'large' ? '' : why(line)
        return <li key={one.id} data-wrong={says && !(line.why === 'large' && large && said) ? '' : undefined}>
          <div><Two top={one.name} under={`${one.code ? `${one.code} · ` : ''}${was === undefined ? t.noPrice : fill(t.now, { v: sum(was, one.currency, true) })}`} />
            <Input aria-label={fill(t.newOf, { n: one.name })} inputMode="decimal" autoComplete="off" placeholder={line.hint} value={line.typed} onChange={(event) => form.put(one.id, event.target.value)} /></div>
          {line.moves ? <Impact old={was} next={cents!} cost={line.cost} currency={one.currency} /> : null}
          {says ? <small role="alert">{says}</small> : null}
          {line.doubt ? <small className="text-warn">{t.doubt}</small> : null}
        </li>
      })}</ul>
      {form.more > 0 ? <Button size="sm" variant="ghost" onClick={form.showMore}>{fill(t.more, { n: formatNumber(form.more) })}</Button> : null}
      {plan.large ? <label className="ws-sup-tick"><input type="checkbox" checked={large} onChange={(event) => form.setLarge(event.target.checked)} />{single ? rules.large : fill(t.big, { n: formatNumber(plan.large) })}</label> : null}
      {n || plan.large ? <Field label={t.why} optional={!large} {...(large && !said ? { help: t.bigWhy } : {})}>{(part) => <Input {...part} maxLength={250} placeholder={t.whyHint} value={form.reason} onChange={(event) => form.setReason(event.target.value)} />}</Field> : null}
      {plan.stopped && !single ? <p className="text-sm text-crit">{fill(t.stays, { n: formatNumber(plan.stopped) })}</p> : null}
      {form.wrong ? <p role="alert" className="text-sm text-crit">{form.wrong}</p> : null}
      <ActionFoot stick><Button variant="ghost" onClick={onCancel}>{t.cancel}</Button><Button disabled={!n || form.busy} onClick={() => void form.save()}>{single ? t.applyOne : fill(t.apply, { n: formatNumber(n) })}</Button></ActionFoot>
    </div>
  )
}

/** What was changed just now, with its way back, above the list it was changed from. */
export function PricesDone({ run, onBack }: { run: PriceRun; onBack: () => void }) {
  const t = usePricesT(), runs = usePriceRuns(), stands = useStands(run)
  return stands ? <div className="ws-price-done" role="status"><span>{fill(t.done, { n: formatNumber(run.lines.length) })}</span><Button size="sm" variant="outline" onClick={() => { runs.back(run); onBack() }}><RotateCcw className="size-3.5" aria-hidden="true" />{t.undo}</Button></div> : null
}
/** What it sells for, with a way to change it and, for a week, a way back. */
export function OurPrice({ good, may, sells }: { good: Good; may: May; sells: string }) {
  const t = usePricesT(), { able, last, at } = useOurPrice(good.row!), runs = usePriceRuns(), told = usePricesTold(), [open, setOpen] = useState(false), shut = () => setOpen(false)
  return open ? <section className="ws-price-one" aria-label={t.title}><OurPrices key={at} goods={[good]} may={may} onDone={(run) => { shut(); told(run) }} onCancel={shut} /></section>
    : able ? <p className="ws-price-line"><Button size="sm" variant="outline" onClick={() => setOpen(true)} aria-label={`${t.change}: ${sells}`}>{t.change}</Button>{last ? <Button size="sm" variant="ghost" onClick={() => runs.back(last.back)}><RotateCcw className="size-3.5" aria-hidden="true" />{t.undo}</Button> : null}</p> : null
}
