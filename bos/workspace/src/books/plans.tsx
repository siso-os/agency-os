// origin: a partner's screen, set on the box and drawn in our hand. What we mean to sell in a month, way by way, beside what came; and when the month is over, what
// made the difference: how many, where, or what each brought.
import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Target } from 'lucide-react'
import { Button, Field, Input, useToast } from '@siso-blocks/bos/ui'
import { ActionFoot, Drawer } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Nothing } from '../base/nothing.tsx'
import { go } from '../base/words.ts'
import { MoneyBox, typedOf } from '../base/money-box.tsx'
import { typedCents } from '../base/money-say.ts'
import { CHANNELS, type Channel } from '../order-rules/sales.ts'
import { closedUntil } from '../profit/closed.ts'
import { Under } from '../profit/parts.tsx'
import { monthOn, periodOf } from '../profit/period.ts'
import { channelSays, fill, periodSays, useSum, useT } from '../profit/say.ts'
import { useEarned, useToday } from '../profit/use.ts'
import { planLike, planOf, setPlan, type PlanMonth, type PlanRow } from './plan.ts'
import { useB } from './say.ts'
import { BudgetViews } from './views.tsx'

export function Plans({ month: said }: { month: string | undefined }) {
  const t = useT(), b = useB(), sum = useSum(), box = useBox(), today = useToday(), { toast } = useToast(), { facts } = useEarned(), kept = useAll('plan'), month = said && periodOf(said)?.is === 'month' ? said : today.slice(0, 7), one = periodOf(month)!, plan = useMemo(() => planOf(box, facts, month, today), [box, facts, month, today, kept]), { all, rows, split, is } = plan
  const [open, setOpen] = useState(false), [shown, setShown] = useState<Channel | undefined>(), show = (channel: Channel | undefined) => { setShown(channel); setOpen(true) }, set = rows.filter((row) => row.plan !== undefined), rest = CHANNELS.filter((channel) => !set.some((row) => row.channel === channel)), before = useMemo(() => planLike(facts, month), [facts, month]), much = sum(all.cents), some = all.plan !== undefined, diff = all.diff ?? 0
  const like = () => { box.together(() => { for (const each of before) setPlan(box, month, each.channel, each) }); toast({ type: 'success', title: fill(b.plannedN, { n: before.length }) }) }, says = diff === 0 ? b.planEven : fill(is === 'runs' ? (diff > 0 ? b.planOverNow : b.planUnderNow) : diff > 0 ? b.planOver : b.planUnder, { v: sum(Math.abs(diff)) }), signed = (cents: number) => `${cents > 0 ? '+' : ''}${sum(cents)}`
  const its = shown ? rows.find((row) => row.channel === shown) ?? { channel: shown, cents: 0, many: 0 } : all.added ? { ...all, plan: undefined } : all
  return <>
    <div className="ws-profit-when"><div className="ws-profit-step"><button type="button" aria-label={t.before} title={t.before} onClick={() => go('profit', 'budget', 'sales', monthOn(month, -1))}><ChevronLeft aria-hidden="true" /></button><b aria-live="polite">{periodSays(one)}</b><button type="button" aria-label={t.next} title={t.next} disabled={month > monthOn(today.slice(0, 7), 11)} onClick={() => go('profit', 'budget', 'sales', monthOn(month, 1))}><ChevronRight aria-hidden="true" /></button></div><BudgetViews at="sales" /></div>
    {some ? <>
      <section className="ws-profit-big" aria-label={b.sales}><header><h2>{fill(b.soldOf, { v: sum(all.plan!) })}</h2><strong style={{ '--n': much.length } as Record<string, number>}>{much}</strong>{is === 'ahead' ? null : <p><span data-plain={diff === 0 ? '' : undefined} data-down={diff < 0 || undefined}>{says}</span></p>}</header></section>
      {split ? <Under all={[{ id: 'number', name: b.p_number, value: signed(split.number), line: fill(b.p_numberWhy, { a: all.many, b: all.n ?? 0 }) }, ...(split.mix ? [{ id: 'mix', name: b.p_mix, value: signed(split.mix), line: b.p_mixWhy }] : []), { id: 'price', name: b.p_price, value: signed(split.price), line: b.p_priceWhy }]} /> : is === 'past' ? <p className="ws-profit-note">{b.noSplit}</p> : null}
    </> : <Nothing under scene="road-map" title={b.noPlan} line={b.noPlanWhy}>{before.length ? <Button onClick={like}><Target aria-hidden="true" />{b.planFrom}</Button> : null}</Nothing>}
    {set.length ? <section className="ws-profit-budgets" aria-label={b.sales}><ul>{set.map((row) => <Bar key={row.channel} row={row} is={is} name={channelSays(t, row.channel!)} onOpen={() => show(row.channel)} />)}</ul></section> : null}
    <section className="ws-profit-budgets" aria-label={b.without}><h3>{b.without}</h3><ul>{rest.map((channel) => <Bar key={channel} row={rows.find((row) => row.channel === channel) ?? { channel, cents: 0, many: 0 }} is={is} name={channelSays(t, channel)} onOpen={() => show(channel)} />)}{all.added || !some ? <Bar row={{ ...all, plan: undefined, n: undefined }} is={is} name={b.p_all} onOpen={() => show(undefined)} /> : <Bar row={all} is={is} name={b.p_all} onOpen={() => show(undefined)} />}</ul></section>
    <Drawer open={open} onClose={() => setOpen(false)} title={shown ? channelSays(t, shown) : b.p_all} closeLabel={b.close}><Set key={`${shown} ${month} ${open ? 1 : 0}`} row={its} month={month} is={is} onClose={() => setOpen(false)} /></Drawer>
  </>
}
function Bar({ row, is, name, onOpen }: { row: Omit<PlanRow, 'plan' | 'n'> & { plan?: number | undefined; n?: number | undefined }; is: PlanMonth['is']; name: string; onOpen: () => void }) {
  const b = useB(), sum = useSum(), { plan, cents, diff = 0, due, kept } = row, full = Math.max(plan ?? 0, cents, 1), line = plan === undefined ? (row.many ? fill(b.pieces, { a: row.many }) : '') : [is === 'ahead' ? '' : diff === 0 ? b.planEven : fill(diff > 0 ? b.planOver : b.planUnder, { v: sum(Math.abs(diff)) }), row.n && is !== 'ahead' ? fill(b.piecesOf, { a: row.many, b: row.n }) : '', kept?.why].filter(Boolean).join(' · ')
  return <li><button type="button" onClick={onOpen} data-is={plan === undefined ? 'none' : undefined}>
    <span className="ws-profit-name"><b>{name}</b>{line ? <small>{line}</small> : null}{plan === undefined ? null : <i aria-hidden="true"><i style={{ inlineSize: `${Math.max(0, Math.min(100, (cents / full) * 100))}%` }} />{is === 'runs' && due !== undefined && due < full ? <u style={{ insetInlineStart: `${(due / full) * 100}%` }} /> : null}</i>}</span>
    <span><strong>{sum(cents)}</strong>{plan === undefined ? null : <small>/ {sum(plan)}</small>}</span>
  </button></li>
}
function Set({ row, month, is, onClose }: { row: Omit<PlanRow, 'plan'> & { plan?: number | undefined }; month: string; is: PlanMonth['is']; onClose: () => void }) {
  const b = useB(), box = useBox(), { currency } = useHouse(), { toast } = useToast(), { kept } = row, [typed, setTyped] = useState(typedOf(kept?.cents, currency)), [many, setMany] = useState(kept?.n ? String(kept.n) : ''), [why, setWhy] = useState(kept?.why ?? ''), until = closedUntil(box), shut = !!until && `${month}-01` <= until, cents = typed.trim() ? typedCents(typed, currency) : 0
  return <form className="ws-profit-form" onSubmit={(event) => { event.preventDefault(); if (cents === undefined) return; setPlan(box, month, row.channel, shut ? { why: why.trim() } : { cents, n: Number(many) || 0, why: why.trim() }); toast({ type: 'success', title: b.saved }); onClose() }}>
    {shut ? <p className="ws-profit-note">{b.planClosed}</p> : <><MoneyBox label={`${b.p_amount}, ${periodSays(periodOf(month)!)}`} value={typed} onValueChange={setTyped} currency={currency} />
      <Field label={b.p_many}>{(props) => <Input {...props} inputMode="numeric" value={many} onChange={(event) => setMany(event.target.value.replace(/\D/g, ''))} />}</Field><p className="ws-profit-note">{b.p_gone}</p></>}
    {is === 'ahead' || !kept ? null : <Field label={b.p_why}>{(props) => <Input {...props} value={why} onChange={(event) => setWhy(event.target.value)} />}</Field>}
    <ActionFoot stick><Button type="submit" disabled={cents === undefined || (shut && !kept)}>{b.save}</Button></ActionFoot>
  </form>
}
