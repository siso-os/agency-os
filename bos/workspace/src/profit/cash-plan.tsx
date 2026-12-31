// origin: a partner's screen, set on the box and drawn in our hand. Monthly cash-flow plan against actual,
// using how fast customers really pay, with a warning before projected cash falls below the owner's floor.
import { useMemo, useState } from 'react'
import { TriangleAlert, ChevronRight, SlidersHorizontal } from 'lucide-react'
import { Button, Field, Input, useToast } from '@siso-blocks/bos/ui'
import { ActionFoot, Drawer } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import { MoneyBox, typedOf } from '../base/money-box.tsx'
import { typedCents } from '../base/money-say.ts'
import { Nothing } from '../base/nothing.tsx'
import { words } from '../base/words.ts'
import { AheadViews } from '../books/views.tsx'
import { dayKey } from '../fields/values.ts'
import { cashPlanOf, setCashPlanSettings, type CashPlanLine, type CashPlanPart } from './cash-plan.ts'
import { CourseY, Pick } from './parts.tsx'
import { periodOf } from './period.ts'
import { writePlanReason } from './pl-plan.ts'
import { daySays, fill, monthShort, periodSays, useSum } from './say.ts'
import { useMore } from './say-more.ts'
import { usePeriod, usePieces } from './use.ts'

const useW = words(
  {
    title: 'Cash plan',
    lowest: 'Lowest projected cash',
    inMonth: 'in {m}',
    belowFloor: 'Warning: projected cash falls {v} below your {f} floor in {m}',
    belowFloorShort: 'Under floor by {v}',
    aboveFloor: 'Stays above your {f} floor',
    noFloor: 'No minimum cash floor set yet',
    settings: 'Cash settings',
    floorLabel: 'Minimum cash floor',
    collectLabel: 'Collected in same month (%) — leave empty to learn',
    supplierLabel: 'Paid to suppliers in same month (%)',
    learned: 'Customers paid {p}% in the same month across {n} sales in the last 3 months.',
    learnedDays: 'Customers paid {p}% in the same month (median {d} days after the bill).',
    settingUsed: 'Using your setting: {p}% collected in the same month.',
    defaultUsed: 'Not enough past sales yet: assuming {p}% collected in the same month.',
    line: 'Cash line',
    plan: 'Plan',
    actual: 'Actual',
    diff: 'Gap',
    'cf:in': 'Money in from sales',
    'cf:goods': 'Money out for goods',
    'cf:spend': 'Money out for spending',
    'cf:other': 'Other money in and out',
    'cf:net': 'Net cash flow',
    p_revenue: 'Sales differed from plan',
    p_timing: 'Customers paid sooner or later than usual',
    projection: 'Closing cash by month',
    month: 'Month',
    open: 'Opens',
    flow: 'Planned flow',
    close: 'Closes',
    k_actual: 'Actual',
    k_running: 'Running',
    k_projected: 'Projected',
    varianceTitle: 'What makes up the gap',
    reasonLabel: 'Why was there a gap?',
    reasonPlaceholder: 'Write why cash differed from plan',
    reasonHistory: 'Past reasons',
    reasonSaved: 'Reason saved',
    chartLabel: 'Projected closing cash',
    floorLine: 'Cash floor',
    nowLine: 'Now',
    exactNote: 'Sales cash-in variance splits exactly into revenue and payment timing.',
    badPct: 'Enter a whole percentage from 0 to 100.',
  },
  {
    title: 'Kế hoạch tiền',
    lowest: 'Tiền dự kiến thấp nhất',
    inMonth: 'vào {m}',
    belowFloor: 'Cảnh báo: tiền dự kiến thấp hơn ngưỡng tối thiểu {f} là {v} vào {m}',
    belowFloorShort: 'Dưới ngưỡng {v}',
    aboveFloor: 'Giữ trên ngưỡng tối thiểu {f}',
    noFloor: 'Chưa đặt ngưỡng tiền tối thiểu',
    settings: 'Cài đặt dòng tiền',
    floorLabel: 'Ngưỡng tiền tối thiểu',
    collectLabel: 'Thu trong cùng tháng (%) — để trống để tự học',
    supplierLabel: 'Trả nhà cung cấp trong cùng tháng (%)',
    learned: 'Khách đã trả {p}% ngay trong tháng bán qua {n} đơn trong 3 tháng gần nhất.',
    learnedDays: 'Khách đã trả {p}% ngay trong tháng bán (trung vị {d} ngày sau hoá đơn).',
    settingUsed: 'Đang dùng mức đã đặt: thu {p}% trong tháng bán.',
    defaultUsed: 'Chưa đủ dữ liệu bán cũ: tạm tính thu {p}% trong tháng bán.',
    line: 'Dòng tiền',
    plan: 'Kế hoạch',
    actual: 'Thực tế',
    diff: 'Chênh lệch',
    'cf:in': 'Thu từ bán hàng',
    'cf:goods': 'Chi trả tiền hàng',
    'cf:spend': 'Chi phí hoạt động',
    'cf:other': 'Thu chi khác',
    'cf:net': 'Dòng tiền thuần',
    p_revenue: 'Doanh thu khác kế hoạch',
    p_timing: 'Tiền về sớm hay muộn hơn thường lệ',
    projection: 'Số dư tiền cuối tháng',
    month: 'Tháng',
    open: 'Đầu tháng',
    flow: 'Dòng tiền KH',
    close: 'Cuối tháng',
    k_actual: 'Thực tế',
    k_running: 'Đang chạy',
    k_projected: 'Dự kiến',
    varianceTitle: 'Các phần tạo nên chênh lệch',
    reasonLabel: 'Vì sao chênh lệch?',
    reasonPlaceholder: 'Ghi lý do tiền thực tế khác kế hoạch',
    reasonHistory: 'Lý do đã ghi',
    reasonSaved: 'Đã lưu lý do',
    chartLabel: 'Tiền cuối tháng dự kiến',
    floorLine: 'Ngưỡng tối thiểu',
    nowLine: 'Hiện tại',
    exactNote: 'Chênh lệch tiền thu bán hàng được tách khớp đúng giữa doanh thu và thời điểm thanh toán.',
    badPct: 'Nhập số phần trăm nguyên từ 0 đến 100.',
  },
)

export function CashPlanView() {
  const m = useMore(), w = useW(), sum = useSum(), box = useBox(), house = useHouse()
  const when = usePeriod(), pieces = usePieces(), plans = useAll('plan'), budgets = useAll('budget')
  const owner = isOwner(box.one('person', box.me))

  const data = useMemo(() => cashPlanOf(box, pieces, when.one, when.today), [box, pieces, when.one, when.today, plans, budgets, house.cashPlan])
  const [openLineId, setOpenLineId] = useState<CashPlanLine['id'] | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)

  if (data.cashNow === null) {
    return <>
      <div className="ws-profit-when"><AheadViews at="plan" /></div>
      <Nothing under scene="road-map" title={m.noOpening} line={m.noOpeningWhy} />
    </>
  }

  const signed = (cents: number) => `${cents > 0 ? '+' : ''}${sum(cents)}`
  const activeLine = data.lines.find((l) => l.id === openLineId)
  const low = data.lowest
  const lowText = low ? sum(low.close) : sum(data.cashNow)
  const collectPct = Math.round(data.collect.bps / 100)
  const collectNote = data.collect.source === 'setting'
    ? fill(w.settingUsed, { p: collectPct })
    : data.collect.source === 'learned'
      ? data.collect.medianDays !== undefined
        ? fill(w.learnedDays, { p: collectPct, d: data.collect.medianDays })
        : fill(w.learned, { p: collectPct, n: data.collect.saleCount })
      : fill(w.defaultUsed, { p: collectPct })

  const chartRef = data.floor ?? data.cashNow
  const chartPoints = data.projection.map((p) => ({ at: `${p.month}-01`, now: p.close, before: chartRef }))

  return <>
    <Pick when={when}>
      <AheadViews at="plan" />
      {owner ? <Button size="sm" variant="outline" onClick={() => setSettingsOpen(true)}><SlidersHorizontal aria-hidden="true" />{w.settings}</Button> : null}
    </Pick>

    {data.firstBelowFloor && data.floor !== null ? <section className="ws-profit-warn" data-crit="" role="alert">
      <TriangleAlert aria-hidden="true" />
      <div>
        <b>{fill(w.belowFloor, { v: sum(Math.abs(data.firstBelowFloor.floorGap ?? 0)), f: sum(data.floor), m: periodSays(periodOf(data.firstBelowFloor.month)!) })}</b>
        <p>{collectNote}</p>
      </div>
    </section> : null}

    <section className="ws-profit-big" aria-label={w.title}>
      <header>
        <h2>{w.lowest}</h2>
        <strong data-less={(low?.belowFloor || (low ? low.close < 0 : false)) || undefined} style={{ '--n': lowText.length } as Record<string, number>}>{lowText}</strong>
        <p>
          {low ? <span data-down={low.belowFloor || low.close < 0 || undefined} data-plain={!low.belowFloor && low.close >= 0 ? '' : undefined}>
            {low.belowFloor && low.floorGap !== null
              ? fill(w.belowFloorShort, { v: sum(Math.abs(low.floorGap)) })
              : data.floor !== null
                ? fill(w.aboveFloor, { f: sum(data.floor) })
                : fill(w.inMonth, { m: periodSays(periodOf(low.month)!) })}
          </span> : null}
          <small>{m.now} {sum(data.cashNow)} · {collectNote}</small>
        </p>
      </header>
      <CourseY
        points={chartPoints}
        label={w.chartLabel}
        names={{ now: w.close, before: data.floor !== null ? w.floorLine : w.nowLine }}
        format={sum}
        sayAt={(day) => monthShort(day)}
        ticks={(day) => monthShort(day)}
      />
    </section>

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
              <b>{w[line.id]}</b>
              {line.reason ? <small>{line.reason.body}</small> : null}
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

    <section className="ws-profit-lines" data-weeks="" aria-label={w.projection}>
      <h3>{w.projection}</h3>
      <div data-head="" aria-hidden="true">
        <span>{w.month}</span>
        <span>{w.open}</span>
        <span>{w.flow}</span>
        <span>{w.close}</span>
        <span />
      </div>
      <ul>{data.projection.map((row) => (
        <li key={row.month}>
          <div>
            <b>
              {periodSays(periodOf(row.month)!)}
              <em data-crit={row.belowFloor || undefined}>
                {row.belowFloor && row.floorGap !== null ? fill(w.belowFloorShort, { v: sum(Math.abs(row.floorGap)) }) : w[`k_${row.kind}`]}
              </em>
            </b>
            <small>{sum(row.open)}</small>
            <small>{row.planNet === null ? '–' : signed(row.planNet)}</small>
            <strong data-less={row.belowFloor || row.close < 0 || undefined}>{sum(row.close)}</strong>
            <span />
          </div>
        </li>
      ))}</ul>
    </section>

    <Drawer open={!!activeLine} onClose={() => setOpenLineId(null)} title={activeLine ? w[activeLine.id] : ''} closeLabel={m.close}>
      {activeLine ? <CashLineDrawer key={`${when.one.id}:${activeLine.id}`} periodId={when.one.id} line={activeLine} onClose={() => setOpenLineId(null)} /> : null}
    </Drawer>

    <Drawer open={settingsOpen} onClose={() => setSettingsOpen(false)} title={w.settings} closeLabel={m.close}>
      <CashSettingsDrawer key={settingsOpen ? 'open' : 'shut'} onClose={() => setSettingsOpen(false)} />
    </Drawer>
  </>
}

function CashLineDrawer({ periodId, line, onClose }: { periodId: string; line: CashPlanLine; onClose: () => void }) {
  const m = useMore(), w = useW(), sum = useSum(), box = useBox(), people = usePeople(), { toast } = useToast()
  const pieces = usePieces()
  const [body, setBody] = useState(line.reason?.body ?? '')
  const signed = (cents: number) => `${cents > 0 ? '+' : ''}${sum(cents)}`

  const labelOf = (p: CashPlanPart) => {
    if (p.kind === 'revenue') return w.p_revenue
    if (p.kind === 'timing') return w.p_timing
    if (p.kind === 'cost') return pieces.costs.name(p.ref!)
    return w[p.ref as CashPlanLine['id']] ?? p.ref ?? ''
  }

  return <form className="ws-profit-form" onSubmit={(e) => { e.preventDefault(); writePlanReason(box, periodId, line.id, body); toast({ type: 'success', title: w.reasonSaved }); onClose() }}>
    {line.why.length ? <section className="ws-profit-steps">
      <h3>{w.varianceTitle}</h3>
      <ul>{line.why.map((p) => (
        <li key={p.key}>
          <b>{labelOf(p)}</b>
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

function CashSettingsDrawer({ onClose }: { onClose: () => void }) {
  const m = useMore(), w = useW(), box = useBox(), house = useHouse(), { toast } = useToast()
  const cfg = house.cashPlan ?? {}
  const [floorText, setFloorText] = useState(typedOf(cfg.floor, house.currency))
  const [collectText, setCollectText] = useState(cfg.collectPct !== undefined ? String(cfg.collectPct) : '')
  const [supplierText, setSupplierText] = useState(cfg.paySupplierPct !== undefined ? String(cfg.paySupplierPct) : '100')

  const save = () => {
    const floor = floorText.trim() ? (typedCents(floorText, house.currency) ?? -1) : null
    const collectPct = collectText.trim() ? Number(collectText) : null
    const paySupplierPct = supplierText.trim() ? Number(supplierText) : null
    const res = setCashPlanSettings(box, { floor, collectPct, paySupplierPct })
    if (typeof res === 'string') {
      toast({ type: 'error', title: res === 'pct' ? w.badPct : m.wrongAmount })
      return
    }
    toast({ type: 'success', title: m.saved })
    onClose()
  }

  return <form className="ws-profit-form" onSubmit={(e) => { e.preventDefault(); save() }}>
    <MoneyBox label={w.floorLabel} value={floorText} onValueChange={setFloorText} currency={house.currency} />
    <Field label={w.collectLabel}>
      {(props) => <Input {...props} inputMode="numeric" placeholder="auto" value={collectText} onChange={(e) => setCollectText(e.target.value.replace(/\D/g, ''))} />}
    </Field>
    <Field label={w.supplierLabel}>
      {(props) => <Input {...props} inputMode="numeric" placeholder="100" value={supplierText} onChange={(e) => setSupplierText(e.target.value.replace(/\D/g, ''))} />}
    </Field>
    <ActionFoot stick><Button type="submit">{m.save}</Button></ActionFoot>
  </form>
}
