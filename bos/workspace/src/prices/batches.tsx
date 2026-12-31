import { useState } from 'react'
import { Button, Input, SegmentedControl, Textarea } from '@siso-blocks/bos/ui'
import { minorDigits } from '@siso-blocks/bos'
import { PickOne } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Bar } from '../base/page-bar.tsx'
import { readNumber } from '../base/number.ts'
import { useBatchWords } from './batch-link.tsx'
import { useLeft, useMayChange, useThings } from '../goods/use.ts'
import { sift } from '../goods/list.ts'
import { askEach, readPaste } from '../goods-prices/reprice.ts'
import { applyRun, conflict, preview, reverse, type Preview, type PriceRun } from './batch.ts'
import { costFor } from './guard.ts'
import { Impact, usePriceWords } from './editor.tsx'
import './prices.css'

export default function Batches() {
  const box = useBox(), all = useThings(), runs = useAll('priceRun'), house = useHouse(), may = useMayChange()
  const t = useBatchWords(), labels = { ...usePriceWords(), ...t }, left = useLeft()
  const [how, mode] = useState('paste'), [channel, choose] = useState('price'), [input, type] = useState(''), [reason, explain] = useState('')
  const [large, allow] = useState(false), [plan, show] = useState<Preview>(), [message, say] = useState('')
  const subset = left.ticked.size ? all.filter(one => left.ticked.has(one.id)) : sift(all, 'all', left.words, left.picks)
  const places = new Map(subset.flatMap(one => one.prices.map(p => [p.id, p.name] as const)))
  const byRow = new Map(all.map(one => [one.id, one]))
  const n = readNumber(input), pasted = how === 'paste' ? readPaste(input, house.currency) : undefined
  const invalid = !input.trim() || !reason.trim() || (pasted ? !!pasted.unread.length : !Number.isFinite(n) || !n)
  const clear = () => { show(undefined); say('') }
  const look = () => {
    const asked = pasted?.asked ?? subset.flatMap(one => askEach([one], channel, how === 'amount' ? { amount: Math.round(n * 10 ** minorDigits(one.currency)) } : { percent: n }))
    show(preview(box, subset, channel, asked, reason, large, may))
  }
  const save = (run: PriceRun) => {
    clear()
    if (applyRun(box, run)) { say(run.undo ? t.conflict : t.moved); return }
    type(''); explain(''); allow(false)
  }
  const stale = plan?.run.lines.length ? conflict(box, plan.run) : undefined
  const entries = runs.filter(r => !r.undo).sort((a,b) => b.at - a.at).slice(0, 50)
  return <div className="ws-sheet gd-page">
    <Bar title={t.title} say={t.title} back={{ at: ['goods'], label: t.goods }} />
    <div className="pr-batches">
      <section className="pr-edit">
        <span>{t.selected} · {subset.length}</span>
        {places.size > 1 ? <PickOne label={t.channel} showLabel plain value={channel} onChange={v => { choose(v); clear() }} options={[...places].map(([value,label]) => ({ value, label }))} /> : null}
        <SegmentedControl label={t.how} options={(['paste', 'percent', 'amount'] as const).map(value => ({ value, label: t[value] }))} value={how} onValueChange={v => { mode(v); type(''); clear() }} />
        {pasted ? <label>{t.lines} ({house.currency})<Textarea rows={5} value={input} onChange={e => { type(e.target.value); clear() }} /></label>
          : <label>{how === 'percent' ? t.percent : t.amount}<Input value={input} onChange={e => { type(e.target.value); clear() }} /></label>}
        {pasted?.unread.length ? <span role="alert">{t.unread} · {pasted.unread.map(l => l.at).join(', ')}</span> : null}
        <label>{t.why}<Input maxLength={250} value={reason} onChange={e => { explain(e.target.value); clear() }} /></label>
        <label><input type="checkbox" checked={large} onChange={e => { allow(e.target.checked); clear() }} /> {t.allow}</label>
        <Button variant="outline" disabled={invalid} onClick={look}>{t.look}</Button>
        {message || stale ? <span role="alert">{message || t.moved}</span> : null}
        {plan ? <>
          {plan.same ? <span>{t.same} · {plan.same}</span> : null}
          {plan.held.length ? <div role="alert"><b>{t.held} · {plan.held.length}</b>{plan.held.map((l,i) => <div key={i}>{l.code} · {labels[l.why]}</div>)}</div> : null}
          {plan.run.lines.map(line => {
            const one = byRow.get(line.row)
            return one ? <div className="pr-row" key={one.id}><b>{one.name}</b><Impact old={line.before ?? undefined} next={line.next!} currency={line.currency} cost={costFor(box, one.table, one.row)} /></div> : null
          })}
          <div className="pr-apply"><Button disabled={!plan.run.lines.length || !!stale} onClick={() => save(plan.run)}>{t.apply} ({plan.run.lines.length})</Button></div>
        </> : null}
      </section>
      {entries.length ? <section className="pr-edit"><b>{t.history}</b>{entries.map(run => {
        const undo = reverse(run, box.me), back = box.one('priceRun', undo.id)
        const allowed = run.lines.every(line => {
          const one = byRow.get(line.row)
          return one && may(one.table, one.row, line.field)
        })
        return <div key={run.id} className="pr-row">
          <strong>{run.reason} · {run.lines.length}</strong>
          <small>{run.id} · {new Date(run.at).toLocaleDateString(house.lang)}</small>
          {back ? <span>{t.back}</span> : !allowed || conflict(box, undo) ? <span>{t.conflict}</span> : <Button size="sm" variant="outline" onClick={() => save(undo)}>{t.undo}</Button>}
        </div>
      })}</section> : null}
    </div>
  </div>
}
