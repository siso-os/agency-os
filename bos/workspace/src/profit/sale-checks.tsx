// origin: a partner's screen, set on the box and drawn in our hand. Checking sales in steps
// (accountant [or auto-reconciled bank/COD] -> optional chief accountant -> owner) with a fair random sample for the owner.
import { useMemo, useState } from 'react'
import { Check, CircleCheck, ChevronRight, Clock, RotateCcw, SlidersHorizontal, Sparkles, TriangleAlert } from 'lucide-react'
import { Button, Field, Input, useToast } from '@siso-blocks/bos/ui'
import { ActionFoot, Drawer, SearchSelect } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import type { SaleCheckStep } from '../base/model.ts'
import { Nothing } from '../base/nothing.tsx'
import { to, words } from '../base/words.ts'
import { SalesViews } from '../books/views.tsx'
import { dayKey } from '../fields/values.ts'
import { Pick, Under } from './parts.tsx'
import {
  DEFAULT_OVERDUE_DAYS,
  DEFAULT_SAMPLE_SIZE,
  mayTickStep,
  SALE_CHECK_STEPS,
  saleChecksOf,
  setSaleCheckSettings,
  tickSaleCheck,
  undoSaleCheck,
  type SaleCheckError,
  type SaleCheckRow,
  type StepState,
} from './sale-checks.ts'
import { channelSays, daySays, fill, useSum, useT } from './say.ts'
import { useMore } from './say-more.ts'
import { usePeriod } from './use.ts'

const useW = words(
  {
    title: 'Check sales',
    settings: 'Check settings',
    all: 'All',
    sample: 'Owner sample',
    mine: 'Needs my check',
    overdue: 'Overdue',
    stale: 'Changed since',
    done: 'Checked',
    totalSales: 'Sales',
    waitingStep: 'Waiting check',
    overdueSales: 'Overdue',
    sampleProgress: 'Owner sample',
    sampleLine: '{done} of {all} checked ({pct}%) · {n} picked now',
    waitingChiefLine: '{n} waiting for chief accountant first',
    s_accountant: 'Accountant',
    s_chief: 'Chief accountant',
    s_owner: 'Owner',
    st_done: 'Done',
    st_stale: 'Changed — re-check',
    st_waiting: 'Waiting',
    st_skipped: 'Skipped',
    src_bank: 'Bank',
    src_cod: 'COD',
    src_manual: 'Checked',
    sampleTag: 'Sample',
    overdueTag: 'Overdue',
    cancelledTag: 'Cancelled',
    staleWarn: 'This sale changed after it was checked. Earlier ticks no longer count until re-checked.',
    tickBtn: 'Check ({step})',
    undoBtn: 'Undo check',
    undoWhy: 'Why are you taking this check back?',
    undoPlaceholder: 'State the reason',
    timeline: 'Check history',
    ev_tick: 'Checked',
    ev_undo: 'Undone',
    openSale: 'Open sale',
    empty: 'No sales in this period',
    emptyFilter: 'No sales match this filter',
    chiefLabel: 'Chief accountant (optional step 2)',
    chiefNone: 'None — skip step 2',
    sampleLabel: 'Owner random sample size',
    overdueLabel: 'Overdue after (days)',
    e_gone: 'Sale not found.',
    e_cancelled: 'Cancelled sales do not need checking.',
    e_role: 'Your role cannot check or undo this step.',
    e_reconciled: 'Already reconciled from bank or COD.',
    e_no_chief: 'No chief accountant is named.',
    e_order: 'Finish the step before this one first.',
    e_done: 'This step is already checked.',
    e_not_ticked: 'No active check on this step to undo.',
    e_undo_order: 'Undo the later step first.',
    e_why: 'Write a reason for taking the check back.',
    ticked: 'Sale checked',
    undone: 'Check undone',
    paidOf: 'Paid {paid} of {due}',
  },
  {
    title: 'Kiểm đơn bán',
    settings: 'Cài đặt kiểm đơn',
    all: 'Tất cả',
    sample: 'Mẫu của chủ',
    mine: 'Chờ tôi kiểm',
    overdue: 'Quá hạn',
    stale: 'Đã đổi số liệu',
    done: 'Đã xong',
    totalSales: 'Đơn bán',
    waitingStep: 'Đang chờ kiểm',
    overdueSales: 'Quá hạn',
    sampleProgress: 'Mẫu của chủ',
    sampleLine: 'Đã kiểm {done}/{all} ({pct}%) · đang chọn {n} đơn',
    waitingChiefLine: '{n} đơn chờ kế toán trưởng trước',
    s_accountant: 'Kế toán',
    s_chief: 'Kế toán trưởng',
    s_owner: 'Chủ doanh nghiệp',
    st_done: 'Xong',
    st_stale: 'Đã đổi — cần kiểm lại',
    st_waiting: 'Chờ',
    st_skipped: 'Bỏ qua',
    src_bank: 'Ngân hàng',
    src_cod: 'COD',
    src_manual: 'Đã kiểm',
    sampleTag: 'Mẫu',
    overdueTag: 'Quá hạn',
    cancelledTag: 'Đã huỷ',
    staleWarn: 'Đơn này đã thay đổi sau khi kiểm. Dấu kiểm cũ không còn hiệu lực cho tới khi kiểm lại.',
    tickBtn: 'Kiểm ({step})',
    undoBtn: 'Bỏ dấu kiểm',
    undoWhy: 'Vì sao bỏ dấu kiểm này?',
    undoPlaceholder: 'Ghi lý do',
    timeline: 'Lịch sử kiểm',
    ev_tick: 'Đã kiểm',
    ev_undo: 'Bỏ kiểm',
    openSale: 'Mở đơn',
    empty: 'Chưa có đơn bán trong kỳ này',
    emptyFilter: 'Không có đơn nào trong mục lọc này',
    chiefLabel: 'Kế toán trưởng (bước 2, không bắt buộc)',
    chiefNone: 'Không có — bỏ qua bước 2',
    sampleLabel: 'Số đơn trong mẫu ngẫu nhiên của chủ',
    overdueLabel: 'Báo quá hạn sau (ngày)',
    e_gone: 'Không tìm thấy đơn.',
    e_cancelled: 'Đơn đã huỷ không cần kiểm.',
    e_role: 'Vai trò của bạn không kiểm hoặc bỏ bước này được.',
    e_reconciled: 'Đã đối soát tự động qua ngân hàng hoặc COD.',
    e_no_chief: 'Chưa chỉ định kế toán trưởng.',
    e_order: 'Hãy kiểm bước trước xong đã.',
    e_done: 'Bước này đã kiểm rồi.',
    e_not_ticked: 'Bước này chưa có dấu kiểm để bỏ.',
    e_undo_order: 'Hãy bỏ dấu kiểm của bước sau trước.',
    e_why: 'Hãy ghi lý do bỏ dấu kiểm.',
    ticked: 'Đã kiểm đơn',
    undone: 'Đã bỏ dấu kiểm',
    paidOf: 'Đã thu {paid} trên {due}',
  },
)

type Filter = 'all' | 'sample' | 'mine' | 'overdue' | 'stale' | 'done'

export function SaleChecksView() {
  const t = useT(), m = useMore(), w = useW(), sum = useSum(), box = useBox(), house = useHouse(), { toast } = useToast()
  const when = usePeriod(), owner = isOwner(box.one('person', box.me))
  const orders = useAll('order'), bills = useAll('bill'), payments = useAll('payment'), entries = useAll('entry'), transits = useAll('transit'), checks = useAll('saleCheck')

  const data = useMemo(
    () => saleChecksOf(box, when.one.id, { from: when.one.from, until: when.one.until }, when.today),
    [box, when.one, when.today, orders, bills, payments, entries, transits, checks, house.saleChecks],
  )
  const [filter, setFilter] = useState<Filter>('all')
  const [openId, setOpenId] = useState<string | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)

  const canDo = (row: SaleCheckRow) => Boolean(row.chain.next && mayTickStep(box, box.me, row.chain.next))
  const shown = useMemo(() => data.rows.filter((r) => {
    if (filter === 'sample') return r.inSample
    if (filter === 'mine') return canDo(r)
    if (filter === 'overdue') return r.overdue
    if (filter === 'stale') return r.chain.stale
    if (filter === 'done') return r.chain.done
    return true
  }), [data.rows, filter, box.me])

  const openRow = data.rows.find((r) => r.sale.id === openId)
  const waitingTotal = data.waitingByStep.accountant + data.waitingByStep.chief + data.waitingByStep.owner
  const samplePct = Math.round(data.sample.share * 100)

  const quickTick = (row: SaleCheckRow) => {
    if (!row.chain.next) return
    const res = tickSaleCheck(box, row.sale.of, row.sale.sale, row.chain.next, row.inSample && row.chain.next === 'owner')
    if (typeof res === 'string') toast({ type: 'error', title: w[`e_${res as SaleCheckError}`] })
    else toast({ type: 'success', title: w.ticked })
  }

  return <>
    <Pick when={when}>
      <SalesViews at="checks" />
      {owner ? <Button size="sm" variant="outline" onClick={() => setSettingsOpen(true)}><SlidersHorizontal aria-hidden="true" />{w.settings}</Button> : null}
    </Pick>

    {data.rows.length === 0 ? <Nothing under scene="reading-room" title={w.empty} /> : <>
      <Under all={[
        { id: 'all', name: w.totalSales, value: String(data.rows.length) },
        { id: 'wait', name: w.waitingStep, value: String(waitingTotal), line: data.sample.waitingChief ? fill(w.waitingChiefLine, { n: data.sample.waitingChief }) : undefined },
        { id: 'over', name: w.overdueSales, value: String(data.overdueCount) },
        { id: 'sample', name: w.sampleProgress, value: `${data.sample.doneCount} / ${data.sample.eligibleCount}`, line: fill(w.sampleLine, { done: data.sample.doneCount, all: data.sample.eligibleCount, pct: samplePct, n: data.sample.sampleIds.length }) },
      ]} />

      <div className="ws-profit-tools">
        <div className="ws-layers" role="group" aria-label={w.title}>
          {(['all', 'sample', 'mine', 'overdue', 'stale', 'done'] as Filter[]).map((f) => (
            <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}>{w[f]}</button>
          ))}
        </div>
      </div>

      {shown.length === 0 ? <Nothing under scene="finding-nothing" title={w.emptyFilter} /> : (
        <section className="ws-profit-checks" aria-label={w.title}>
          <ul>{shown.map((row) => (
            <li key={row.sale.id} data-stale={row.chain.stale || undefined} data-cancelled={row.chain.cancelled || undefined}>
              <button type="button" className="ws-profit-check-row" onClick={() => setOpenId(row.sale.id)}>
                <span className="ws-profit-name">
                  <b>
                    {row.sale.number || row.sale.sale}
                    {row.sale.who ? ` · ${row.sale.who}` : ''}
                    {row.inSample ? <em className="ws-profit-tag" data-sample=""><Sparkles aria-hidden="true" />{w.sampleTag}</em> : null}
                    {row.overdue ? <em className="ws-profit-tag" data-crit=""><Clock aria-hidden="true" />{w.overdueTag}</em> : null}
                    {row.chain.cancelled ? <em className="ws-profit-tag">{w.cancelledTag}</em> : null}
                  </b>
                  <small>{[daySays(row.sale.day), channelSays(t, row.sale.channel), fill(w.paidOf, { paid: sum(row.sale.paid), due: sum(row.sale.due) })].join(' · ')}</small>
                </span>
                <span className="ws-profit-chain" aria-label={w.title}>
                  {row.chain.steps.map((s) => <StepDot key={s.step} step={s} />)}
                </span>
                <strong>{sum(row.sale.due)}</strong>
                <ChevronRight aria-hidden="true" />
              </button>
              {canDo(row) ? (
                <div className="ws-profit-check-act">
                  <Button size="sm" variant="outline" onClick={() => quickTick(row)}>
                    <Check aria-hidden="true" />{fill(w.tickBtn, { step: w[`s_${row.chain.next!}`] })}
                  </Button>
                </div>
              ) : null}
            </li>
          ))}</ul>
        </section>
      )}
    </>}

    <Drawer open={!!openRow} onClose={() => setOpenId(null)} title={openRow ? `${openRow.sale.number} · ${openRow.sale.who}` : ''} closeLabel={m.close}>
      {openRow ? <SaleCheckDrawer key={`${openRow.sale.id}:${openRow.events.length}`} row={openRow} /> : null}
    </Drawer>

    <Drawer open={settingsOpen} onClose={() => setSettingsOpen(false)} title={w.settings} closeLabel={m.close}>
      <CheckSettingsDrawer key={settingsOpen ? 'open' : 'shut'} onClose={() => setSettingsOpen(false)} />
    </Drawer>
  </>
}

function StepDot({ step }: { step: StepState }) {
  const w = useW()
  const title = `${w[`s_${step.step}`]}: ${w[`st_${step.status}`]}${step.source === 'bank' ? ` (${w.src_bank})` : step.source === 'cod' ? ` (${w.src_cod})` : ''}`
  return <span className="ws-profit-dot" data-st={step.status} title={title}>{w[`s_${step.step}`].slice(0, 1)}</span>
}

function SaleCheckDrawer({ row }: { row: SaleCheckRow }) {
  const m = useMore(), w = useW(), sum = useSum(), box = useBox(), people = usePeople(), { toast } = useToast()
  const owner = isOwner(box.one('person', box.me))
  const [undoStep, setUndoStep] = useState<SaleCheckStep | null>(null)
  const [reason, setReason] = useState('')

  const tick = (step: SaleCheckStep) => {
    const res = tickSaleCheck(box, row.sale.of, row.sale.sale, step, row.inSample && step === 'owner')
    if (typeof res === 'string') toast({ type: 'error', title: w[`e_${res}`] })
    else toast({ type: 'success', title: w.ticked })
  }

  const undo = (step: SaleCheckStep) => {
    const res = undoSaleCheck(box, row.sale.of, row.sale.sale, step, reason)
    if (typeof res === 'string') { toast({ type: 'error', title: w[`e_${res}`] }); return }
    toast({ type: 'success', title: w.undone })
    setUndoStep(null)
    setReason('')
  }

  // Last manual tick step that can be undone (last step first)
  const lastManualStep = [...SALE_CHECK_STEPS].reverse().find((step) => {
    const ev = [...row.events].reverse().find((e) => e.step === step)
    return ev?.action === 'tick' && (ev.by === box.me || owner)
  })

  return <div className="ws-profit-form">
    {row.chain.stale ? <section className="ws-profit-warn" role="status">
      <TriangleAlert aria-hidden="true" />
      <div><b>{w.st_stale}</b><p>{w.staleWarn}</p></div>
    </section> : null}

    <p className="ws-profit-note">{[daySays(row.sale.day), fill(w.paidOf, { paid: sum(row.sale.paid), due: sum(row.sale.due) })].join(' · ')}</p>
    <a className="ws-profit-link" href={to(row.sale.of === 'order' ? 'orders' : 'money', row.sale.sale)}>{w.openSale}<ChevronRight aria-hidden="true" /></a>

    <section className="ws-profit-steps">
      <ul>{row.chain.steps.map((s) => {
        const canTick = row.chain.next === s.step && mayTickStep(box, box.me, s.step)
        const canUndo = lastManualStep === s.step && s.source === 'manual'
        return <li key={s.step}>
          <b>{w[`s_${s.step}`]} · {w[`st_${s.status}`]}</b>
          <small>{[s.source ? w[`src_${s.source}`] : '', s.by ? people.get(s.by)?.name : '', s.at ? daySays(dayKey(s.at)) : '', s.inSample ? w.sampleTag : ''].filter(Boolean).join(' · ')}</small>
          <div className="ws-profit-do">
            {canTick ? <Button size="sm" onClick={() => tick(s.step)}><CircleCheck aria-hidden="true" />{fill(w.tickBtn, { step: w[`s_${s.step}`] })}</Button> : null}
            {canUndo ? <Button size="sm" variant="outline" onClick={() => setUndoStep(undoStep === s.step ? null : s.step)}><RotateCcw aria-hidden="true" />{w.undoBtn}</Button> : null}
          </div>
          {undoStep === s.step ? <form className="ws-profit-why" onSubmit={(e) => { e.preventDefault(); undo(s.step) }}>
            <Input aria-label={w.undoWhy} placeholder={w.undoPlaceholder} value={reason} onChange={(e) => setReason(e.target.value)} />
            <Button type="submit" size="sm" disabled={!reason.trim()}>{m.send}</Button>
          </form> : null}
        </li>
      })}</ul>
    </section>

    {row.events.length ? <section className="ws-profit-steps">
      <h3>{w.timeline}</h3>
      <ul>{[...row.events].reverse().map((ev) => (
        <li key={ev.id}>
          <b>{w[`ev_${ev.action}`]} · {w[`s_${ev.step}`]}</b>
          <small>{[people.get(ev.by)?.name, daySays(dayKey(ev.at)), ev.inSample ? w.sampleTag : '', ev.reason ?? ''].filter(Boolean).join(' · ')}</small>
        </li>
      ))}</ul>
    </section> : null}
  </div>
}

function CheckSettingsDrawer({ onClose }: { onClose: () => void }) {
  const m = useMore(), w = useW(), box = useBox(), house = useHouse(), { toast } = useToast()
  const staff = useAll('person').filter((p) => !p.left && !p.off && !p.agent)
  const cfg = house.saleChecks ?? {}
  const [chief, setChief] = useState<string | null>(cfg.chief ?? null)
  const [sampleSize, setSampleSize] = useState(String(cfg.sampleSize ?? DEFAULT_SAMPLE_SIZE))
  const [overdueDays, setOverdueDays] = useState(String(cfg.overdueDays ?? DEFAULT_OVERDUE_DAYS))

  const save = () => {
    const res = setSaleCheckSettings(box, {
      chief,
      sampleSize: Number(sampleSize) || DEFAULT_SAMPLE_SIZE,
      overdueDays: Number(overdueDays) || DEFAULT_OVERDUE_DAYS,
    })
    if (typeof res === 'string') { toast({ type: 'error', title: m.wrongAmount }); return }
    toast({ type: 'success', title: m.saved })
    onClose()
  }

  return <form className="ws-profit-form" onSubmit={(e) => { e.preventDefault(); save() }}>
    <SearchSelect
      label={w.chiefLabel}
      placeholder={w.chiefNone}
      emptyMessage={w.chiefNone}
      options={staff.map((p) => ({ value: p.id, label: p.name }))}
      value={chief}
      onValueChange={setChief}
    />
    <Field label={w.sampleLabel}>
      {(props) => <Input {...props} inputMode="numeric" value={sampleSize} onChange={(e) => setSampleSize(e.target.value.replace(/\D/g, ''))} />}
    </Field>
    <Field label={w.overdueLabel}>
      {(props) => <Input {...props} inputMode="numeric" value={overdueDays} onChange={(e) => setOverdueDays(e.target.value.replace(/\D/g, ''))} />}
    </Field>
    <ActionFoot stick><Button type="submit">{m.save}</Button></ActionFoot>
  </form>
}
