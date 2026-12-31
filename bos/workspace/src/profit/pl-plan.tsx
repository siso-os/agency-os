// origin: a partner's screen, set on the box and drawn in our hand. Full P&L plan against actual for a month, quarter or year:
// revenue + COGS % + expense budgets, prorated to date, with exact variance parts and written gap reasons.
import { useMemo, useState } from 'react'
import { TriangleAlert, ChevronRight, Target } from 'lucide-react'
import { Button, Field, Input, useToast } from '@siso-blocks/bos/ui'
import { ActionFoot, Drawer } from '@siso-blocks/bos/desk'
import { Who } from '../agents/face.tsx'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import { MoneyBox, typedOf } from '../base/money-box.tsx'
import { typedCents } from '../base/money-say.ts'
import { Nothing } from '../base/nothing.tsx'
import { words } from '../base/words.ts'
import { BudgetViews } from '../books/views.tsx'
import { dayKey } from '../fields/values.ts'
import { closedUntil } from './closed.ts'
import { Pick } from './parts.tsx'
import { answerPlPlan, draftPlFromPriorYear, plPlanId, plPlanOf, setPlPlan, writePlanReason, type PlPendingAsk, type PlPlanLine, type PlPlanPart } from './pl-plan.ts'
import { channelSays, daySays, fill, periodSays, useSum, useT } from './say.ts'
import { useMore } from './say-more.ts'
import { usePeriod, usePieces } from './use.ts'

const useW = words(
  {
    title: 'Profit and loss plan',
    line: 'Line',
    plan: 'Plan',
    toDate: 'To date',
    actual: 'Actual',
    diff: 'Gap',
    reason: 'Reason',
    l_sold: 'Sales',
    l_back: 'Returns',
    l_net: 'Net sales',
    l_cost: 'Cost of goods',
    l_gross: 'Gross profit',
    l_spend: 'Spending',
    l_other: 'Wear, disposals & other',
    l_profit: 'Profit',
    l_blind: 'Sold, cost not known yet',
    revOff: 'Net sales off plan',
    rateOff: 'Cost share off plan ({a}% vs {p}%)',
    noPlan: 'No profit and loss plan for this period yet',
    noPlanWhy: 'Set planned sales and cost share for a month, and approved expense budgets join them automatically.',
    setPlan: 'Set plan',
    draftPrior: 'Draft from last year',
    drafted: 'Drafted {n} months for approval',
    nonePrior: 'No sales in the same period last year to draft from.',
    revenueLabel: 'Planned sales (without tax)',
    cogsLabel: 'Planned cost of goods (%)',
    reasonLabel: 'Why was there a gap?',
    reasonPlaceholder: 'Write why actual differed from plan',
    reasonSaved: 'Reason saved',
    reasonHistory: 'Past reasons',
    varianceTitle: 'What makes up the gap',
    unknownTitle: 'Cost not known on {n} lines ({v})',
    unknownBody: 'Excluded from gross profit and cost share so unknown cost is never counted as zero or full profit.',
    pendingTitle: 'Waiting for approval',
    askedRev: '{w} proposes {v} for {m}',
    askedBoth: '{w} proposes {v} and {b}% cost for {m}',
    askedBps: '{w} proposes {b}% cost share for {m}',
    closedPlan: 'That month is closed. You can still write a reason for the gap.',
    exactNote: 'Every gap is broken into parts in whole units that add up to the exact difference.',
    onTrack: '{v} ahead of plan to date',
    behind: '{v} behind plan to date',
    exact: 'Right on plan',
  },
  {
    title: 'Kế hoạch lãi lỗ',
    line: 'Mục',
    plan: 'Kế hoạch',
    toDate: 'Đến hôm nay',
    actual: 'Thực tế',
    diff: 'Chênh lệch',
    reason: 'Lý do',
    l_sold: 'Doanh thu',
    l_back: 'Hàng trả lại',
    l_net: 'Doanh thu thuần',
    l_cost: 'Giá vốn',
    l_gross: 'Lãi gộp',
    l_spend: 'Chi phí',
    l_other: 'Khấu hao, thanh lý & khác',
    l_profit: 'Lãi',
    l_blind: 'Đã bán, chưa rõ giá vốn',
    revOff: 'Doanh thu thuần khác kế hoạch',
    rateOff: 'Tỉ lệ giá vốn khác kế hoạch ({a}% so với {p}%)',
    noPlan: 'Chưa có kế hoạch lãi lỗ cho kỳ này',
    noPlanWhy: 'Đặt doanh thu dự kiến và tỉ lệ giá vốn theo tháng; ngân sách chi phí đã duyệt sẽ tự ghép vào.',
    setPlan: 'Đặt kế hoạch',
    draftPrior: 'Lập nháp từ năm trước',
    drafted: 'Đã lập đề nghị cho {n} tháng',
    nonePrior: 'Cùng kỳ năm trước chưa có doanh thu để lập nháp.',
    revenueLabel: 'Doanh thu dự kiến (chưa thuế)',
    cogsLabel: 'Tỉ lệ giá vốn dự kiến (%)',
    reasonLabel: 'Vì sao chênh lệch?',
    reasonPlaceholder: 'Ghi lý do thực tế khác kế hoạch',
    reasonSaved: 'Đã lưu lý do',
    reasonHistory: 'Lý do đã ghi',
    varianceTitle: 'Các phần tạo nên chênh lệch',
    unknownTitle: 'Chưa rõ giá vốn ở {n} dòng ({v})',
    unknownBody: 'Được tách khỏi lãi gộp và tỉ lệ giá vốn để không tính thành lãi 0 hay lãi 100%.',
    pendingTitle: 'Chờ duyệt',
    askedRev: '{w} đề nghị {v} cho {m}',
    askedBoth: '{w} đề nghị {v} và giá vốn {b}% cho {m}',
    askedBps: '{w} đề nghị tỉ lệ giá vốn {b}% cho {m}',
    closedPlan: 'Tháng đó đã khoá sổ. Bạn vẫn ghi được lý do chênh lệch.',
    exactNote: 'Mọi khoản chênh lệch được tách thành các phần số nguyên cộng lại khớp đúng.',
    onTrack: 'Hơn kế hoạch đến nay {v}',
    behind: 'Kém kế hoạch đến nay {v}',
    exact: 'Đúng kế hoạch',
  },
)

export function PlPlanView() {
  const t = useT(), m = useMore(), w = useW(), sum = useSum(), box = useBox(), people = usePeople(), { toast } = useToast()
  const when = usePeriod(), pieces = usePieces(), plans = useAll('plan'), budgets = useAll('budget')
  const owner = isOwner(box.one('person', box.me))

  const data = useMemo(() => plPlanOf(box, pieces, when.one, when.today), [box, pieces, when.one, when.today, plans, budgets])
  const [openLineId, setOpenLineId] = useState<string | null>(null)
  const [editOpen, setEditOpen] = useState(false)

  const lineName = (line: PlPlanLine) => (line.top ? pieces.costs.name(line.top) : w[`l_${line.id as 'sold'}`])
  const signed = (cents: number) => `${cents > 0 ? '+' : ''}${sum(cents)}`
  const activeLine = data.lines.find((l) => l.id === openLineId)
  const profitLine = data.lines.find((l) => l.id === 'profit')!
  const headline = sum(profitLine.actual)

  const draft = () => {
    const n = draftPlFromPriorYear(box, pieces, when.one)
    toast(n ? { type: 'success', title: fill(w.drafted, { n }) } : { type: 'info', title: w.nonePrior })
  }

  return <>
    <Pick when={when}><BudgetViews at="plan" /></Pick>

    {data.pending.length ? <section className="ws-profit-asks" aria-label={w.pendingTitle}>
      <h3>{w.pendingTitle} <small>{data.pending.length}</small></h3>
      <ul>{data.pending.map((ask) => <PendingRow key={ask.id} ask={ask} owner={owner} who={people.get(ask.by)} />)}</ul>
    </section> : null}

    {!data.hasPlan ? <Nothing under scene="road-map" title={w.noPlan} line={w.noPlanWhy}>
      <div className="ws-profit-do">
        {when.one.is === 'month' ? <Button onClick={() => setEditOpen(true)}><Target aria-hidden="true" />{w.setPlan}</Button> : null}
        <Button variant="outline" onClick={draft}>{w.draftPrior}</Button>
      </div>
    </Nothing> : <>
      <section className="ws-profit-big" aria-label={w.title}>
        <header>
          <h2>{profitLine.plan !== null ? `${w.l_profit} · ${w.plan} ${sum(profitLine.plan)}` : w.title}</h2>
          <strong data-less={profitLine.actual < 0 || undefined} style={{ '--n': headline.length } as Record<string, number>}>{headline}</strong>
          {profitLine.diff !== null ? <p>
            <span data-down={profitLine.good === false || undefined} data-plain={profitLine.diff === 0 ? '' : undefined}>
              {profitLine.diff === 0 ? w.exact : fill(profitLine.good ? w.onTrack : w.behind, { v: sum(Math.abs(profitLine.diff)) })}
            </span>
          </p> : null}
        </header>
        {when.one.is === 'month' ? <div className="ws-profit-do"><Button variant="outline" onClick={() => setEditOpen(true)}>{w.setPlan}</Button></div> : null}
      </section>

      {data.unknown.count > 0 ? <section className="ws-profit-warn" role="status" aria-label={fill(w.unknownTitle, { n: data.unknown.count, v: sum(data.unknown.cents) })}>
        <TriangleAlert aria-hidden="true" />
        <div>
          <b>{fill(w.unknownTitle, { n: data.unknown.count, v: sum(data.unknown.cents) })}</b>
          <p>{w.unknownBody}</p>
        </div>
      </section> : null}

      <section className="ws-profit-lines" data-plplan="" aria-label={w.title}>
        <div data-head="" aria-hidden="true">
          <span>{w.line}</span>
          <span>{w.plan}</span>
          <span>{w.actual}</span>
          <span>{w.diff}</span>
          <span />
        </div>
        <ul>{data.lines.map((line) => (
          <li key={line.id} data-sum={line.isTotal || undefined}>
            <button type="button" onClick={() => setOpenLineId(line.id)}>
              <span className="ws-profit-name">
                <b>{lineName(line)}</b>
                {line.reason ? <small>{line.reason.body}</small> : line.planToDate !== null && line.planToDate !== line.plan ? <small>{w.toDate}: {sum(line.planToDate)}</small> : null}
              </span>
              <small>{line.plan === null ? '–' : sum(line.plan)}</small>
              <strong>{sum(line.actual)}</strong>
              <strong data-less={line.good === false || undefined} data-up={line.good === true && line.diff !== 0 ? '' : undefined}>{line.diff === null ? '–' : signed(line.diff)}</strong>
              <ChevronRight aria-hidden="true" />
            </button>
          </li>
        ))}</ul>
        <p className="ws-profit-note">{w.exactNote}</p>
      </section>
    </>}

    <Drawer open={!!activeLine} onClose={() => setOpenLineId(null)} title={activeLine ? lineName(activeLine) : ''} closeLabel={m.close}>
      {activeLine ? <LineDrawer key={`${when.one.id}:${activeLine.id}`} periodId={when.one.id} line={activeLine} onClose={() => setOpenLineId(null)} /> : null}
    </Drawer>

    <Drawer open={editOpen} onClose={() => setEditOpen(false)} title={`${w.setPlan} · ${periodSays(when.one)}`} closeLabel={m.close}>
      {when.one.is === 'month' ? <EditMonthPlan key={`${when.one.id}:${editOpen ? 1 : 0}`} month={when.one.id} onClose={() => setEditOpen(false)} /> : null}
    </Drawer>
  </>
}

function PendingRow({ ask, owner, who }: { ask: PlPendingAsk; owner: boolean; who: ReturnType<ReturnType<typeof usePeople>['get']> }) {
  const m = useMore(), w = useW(), sum = useSum(), box = useBox(), { toast } = useToast()
  const [rejecting, setRejecting] = useState(false), [why, setWhy] = useState('')
  const mine = ask.by === box.me
  const bpsPct = ask.cogsBps !== undefined ? String(ask.cogsBps / 100) : ''
  const label = ask.cents !== undefined && ask.cogsBps !== undefined
    ? fill(w.askedBoth, { w: who?.name ?? '…', v: sum(ask.cents), b: bpsPct, m: ask.month })
    : ask.cents !== undefined
      ? fill(w.askedRev, { w: who?.name ?? '…', v: sum(ask.cents), m: ask.month })
      : fill(w.askedBps, { w: who?.name ?? '…', b: bpsPct, m: ask.month })
  const decide = (yes: boolean) => {
    const res = answerPlPlan(box, ask.id, yes, why)
    toast(typeof res === 'string' ? { type: 'error', title: res === 'own' ? m.own : m.backWhy } : { type: 'success', title: m.saved })
  }
  return <li>
    <div className="ws-profit-ask">
      <Who person={who} size={40} />
      <p><b>{ask.month}</b><small>{[label, ask.why].filter(Boolean).join(' · ')}</small></p>
      {mine ? <small>{m.own}</small> : owner ? <span>
        <Button size="sm" variant="outline" onClick={() => setRejecting(!rejecting)}>{m.back}</Button>
        <Button size="sm" variant="outline" onClick={() => decide(true)}>{m.agree}</Button>
      </span> : null}
    </div>
    {rejecting ? <form className="ws-profit-why" onSubmit={(e) => { e.preventDefault(); decide(false) }}>
      <Input aria-label={m.why} placeholder={m.backWhy} value={why} onChange={(e) => setWhy(e.target.value)} />
      <Button type="submit" size="sm" disabled={!why.trim()}>{m.send}</Button>
    </form> : null}
  </li>
}

function LineDrawer({ periodId, line, onClose }: { periodId: string; line: PlPlanLine; onClose: () => void }) {
  const t = useT(), m = useMore(), w = useW(), sum = useSum(), box = useBox(), people = usePeople(), { toast } = useToast()
  const pieces = usePieces()
  const [body, setBody] = useState(line.reason?.body ?? '')
  const signed = (cents: number) => `${cents > 0 ? '+' : ''}${sum(cents)}`

  const partLabel = (p: PlPlanPart) => {
    if (p.kind === 'channel') return channelSays(t, p.ref!)
    if (p.kind === 'cogs_rev') return w.revOff
    if (p.kind === 'cogs_rate') return fill(w.rateOff, { a: ((p.bps?.actual ?? 0) / 100).toFixed(1), p: ((p.bps?.plan ?? 0) / 100).toFixed(1) })
    if (p.kind === 'cost') return pieces.costs.name(p.ref!)
    const ref = p.ref ?? ''
    return ref.startsWith('spend:') ? pieces.costs.name(ref.slice(6)) : w[`l_${ref as 'sold'}`] ?? ref
  }

  return <form className="ws-profit-form" onSubmit={(e) => { e.preventDefault(); writePlanReason(box, periodId, line.id, body); toast({ type: 'success', title: w.reasonSaved }); onClose() }}>
    {line.why.length ? <section className="ws-profit-steps">
      <h3>{w.varianceTitle}</h3>
      <ul>{line.why.map((p) => (
        <li key={p.key}>
          <b>{partLabel(p)}</b>
          <small>{signed(p.delta)}</small>
        </li>
      ))}</ul>
    </section> : null}

    <Field label={w.reasonLabel}>
      {(props) => <Input {...props} placeholder={w.reasonPlaceholder} value={body} onChange={(e) => setBody(e.target.value)} />}
    </Field>

    {line.reasonHistory.length ? <section className="ws-profit-steps">
      <h3>{w.reasonHistory}</h3>
      <ul>{[...line.reasonHistory].reverse().map((r, i) => (
        <li key={`${r.at}-${i}`}>
          <b>{r.body || '—'}</b>
          <small>{[people.get(r.by)?.name, daySays(dayKey(r.at))].filter(Boolean).join(' · ')}</small>
        </li>
      ))}</ul>
    </section> : null}

    <ActionFoot stick><Button type="submit">{m.save}</Button></ActionFoot>
  </form>
}

function EditMonthPlan({ month, onClose }: { month: string; onClose: () => void }) {
  const m = useMore(), w = useW(), box = useBox(), { currency } = useHouse(), { toast } = useToast()
  const owner = isOwner(box.one('person', box.me))
  const had = box.one('plan', plPlanId(month, undefined))
  const until = closedUntil(box), shut = !!until && `${month}-01` <= until
  const [typed, setTyped] = useState(typedOf(had?.cents || undefined, currency))
  const [cogs, setCogs] = useState(had?.cogsBps !== undefined ? String(had.cogsBps / 100) : '')
  const [why, setWhy] = useState('')

  const save = () => {
    const cents = typed.trim() ? typedCents(typed, currency) : undefined
    const bps = cogs.trim() ? Math.round(Number(cogs) * 100) : undefined
    const res = setPlPlan(box, month, { ...(cents !== undefined ? { cents } : {}), ...(bps !== undefined ? { cogsBps: bps } : {}), why })
    if (typeof res === 'string') { toast({ type: 'error', title: m.wrongAmount }); return }
    toast({ type: 'success', title: res.asks ? m.sent : m.saved })
    onClose()
  }

  return <form className="ws-profit-form" onSubmit={(e) => { e.preventDefault(); save() }}>
    {shut ? <p className="ws-profit-note">{w.closedPlan}</p> : <>
      <MoneyBox label={w.revenueLabel} value={typed} onValueChange={setTyped} currency={currency} />
      <Field label={w.cogsLabel}>
        {(props) => <Input {...props} inputMode="decimal" placeholder="60" value={cogs} onChange={(e) => setCogs(e.target.value.replace(/[^0-9.]/g, ''))} />}
      </Field>
      {owner ? null : <Field label={m.why}>{(props) => <Input {...props} value={why} onChange={(e) => setWhy(e.target.value)} />}</Field>}
    </>}
    <ActionFoot stick><Button type="submit" disabled={shut}>{owner ? m.save : m.ask}</Button></ActionFoot>
  </form>
}
