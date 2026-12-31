// origin: siso build. One-step handoff from a signed quote or agreed bespoke price to a retainer,
// a repeating bill, the first draft invoice and the onboarding checklist, with links to all of them and a safe way back.
import { useState } from 'react'
import { FileText, Handshake, ListChecks, Repeat, Undo2 } from 'lucide-react'
import { Button, SegmentedControl, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { go, to, words } from '../base/words.ts'
import { isOn } from '../own/block.ts'
import { minor } from '../money/sums.ts'
import type { MonthlyUnit } from './kinds.ts'
import {
  mayUndoFromSigned, occupied, onboardingOf, readyFromSigned, resolveSigned, startedFor, startFromSigned, undoFromSigned,
  type SignedSource, type StartSignedStop, type UndoSignedStop,
} from './from-signed.ts'
import './retainer.css'

const useT = words(
  {
    heading: 'Ready from signed quotes',
    readyLine: 'Turn a signed price into a retainer, a repeating bill and the first invoice in one step.',
    start: 'Start retainer & billing',
    all: 'See all {n}',
    started: 'Retainer, repeating bill and first invoice created.',
    already: 'Already set up from this signed price.',
    undone: 'Retainer, repeating bill and first invoice taken back.',
    undo: 'Take back',
    deal: 'Retainer',
    repeat: 'Repeating bill',
    bill: 'First bill',
    checklist: 'Onboarding checklist',
    withList: 'The onboarding checklist has started too.',
    open: 'Open it',
    signedBy: 'Signed by {name}',
    unitCare: 'Fixed monthly',
    unitHours: '20 h / month',
    unitLabel: 'Retainer tracking',
    doneTitle: 'Retainer and billing set up',
    locked: 'Take back within one hour, before sending the bill or recording activity.',
    err_gone: 'This quote is no longer available.',
    err_unsigned: 'Wait until the quote is signed first.',
    err_state: 'This price is not agreed yet.',
    err_price: 'Set a price above zero first.',
    err_who: 'Add a client table or client name first.',
    err_lead: 'Only team members can start a retainer.',
    err_day: 'Check the start date.',
    err_many: 'Check the monthly allowance.',
    undo_gone: 'Nothing left to take back.',
    undo_who: 'Only the person who started this can take it back.',
    undo_billed: 'The first bill was already sent or paid.',
    undo_settled: 'This retainer or schedule already has activity.',
  },
  {
    heading: 'Sẵn sàng từ báo giá đã ký',
    readyLine: 'Từ báo giá đã ký, tạo cùng lúc thỏa thuận theo tháng, hoá đơn định kỳ và hoá đơn đầu tiên.',
    start: 'Tạo gói tháng và hoá đơn',
    all: 'Xem cả {n}',
    started: 'Đã tạo thỏa thuận theo tháng, hoá đơn định kỳ và hoá đơn đầu tiên.',
    already: 'Báo giá đã ký này đã được tạo trước đó.',
    undone: 'Đã hoàn tác việc tạo thỏa thuận theo tháng, hoá đơn định kỳ và hoá đơn đầu tiên.',
    undo: 'Hoàn tác',
    deal: 'Việc theo tháng',
    repeat: 'Hoá đơn định kỳ',
    bill: 'Hoá đơn đầu tiên',
    checklist: 'Danh sách tiếp nhận',
    withList: 'Danh sách tiếp nhận khách hàng cũng đã bắt đầu.',
    open: 'Mở danh sách',
    signedBy: 'Đã ký bởi {name}',
    unitCare: 'Trọn gói tháng',
    unitHours: '20 giờ / tháng',
    unitLabel: 'Cách tính gói tháng',
    doneTitle: 'Đã thiết lập gói tháng và hoá đơn',
    locked: 'Có thể hoàn tác trong vòng một giờ nếu chưa gửi hoá đơn và chưa ghi nhận hoạt động.',
    err_gone: 'Không còn tìm thấy báo giá này.',
    err_unsigned: 'Cần khách ký báo giá trước.',
    err_state: 'Mức giá này chưa được chốt.',
    err_price: 'Hãy nhập giá lớn hơn 0 trước.',
    err_who: 'Cần có bảng khách hàng và tên khách trước.',
    err_lead: 'Chỉ thành viên trong nhóm mới tạo được gói tháng.',
    err_day: 'Hãy kiểm tra ngày bắt đầu.',
    err_many: 'Hãy kiểm tra định mức mỗi tháng.',
    undo_gone: 'Không còn mục nào để hoàn tác.',
    undo_who: 'Chỉ người tạo mới hoàn tác được.',
    undo_billed: 'Hoá đơn đầu tiên đã được gửi hoặc đã thu tiền.',
    undo_settled: 'Thỏa thuận hoặc lịch thu này đã có phát sinh.',
  },
)

/** `listed`: one row among others, whose heading says the common line once and whose page has its own main button. */
export function FromSigned({ source, compact, listed }: { source: SignedSource; compact?: boolean; listed?: boolean }) {
  const box = useBox(), t = useT(), { toast } = useToast(), house = useHouse(), { currency } = house
  useAll('deal'); useAll('repeat'); useAll('bill'); useAll('payment'); useAll('letter'); useAll('order'); useAll('commission'); useAll('round')
  const [unit, setUnit] = useState<MonthlyUnit>('care')
  const [error, setError] = useState<string>()

  const me = box.one('person', box.me)
  if (!me || me.agent || me.access === 'guest' || !['retainer', 'money', 'repeats'].every(id => isOn(house, id))) return null
  const existing = startedFor(box, source)
  if (existing) {
    const undoStop = mayUndoFromSigned(box, source), checklist = onboardingOf(box, existing.deal)
    const onUndo = () => {
      const stop = undoFromSigned(box, source)
      if (stop) {
        setError(t[`undo_${stop}` as `undo_${UndoSignedStop}`])
      } else {
        setError(undefined)
        toast({ type: 'success', title: t.undone })
      }
    }
    return (
      <section className="ws-ret-signed" data-done="" aria-label={t.doneTitle}>
        <div className="ws-ret-signed-info">
          <b>{t.doneTitle}</b>
          <div className="ws-ret-signed-links">
            <a className="ws-quiet" href={to('retainer', existing.deal.id)}><Handshake aria-hidden="true" />{t.deal}</a>
            <a className="ws-quiet" href={to('repeats', existing.repeat.id)}><Repeat aria-hidden="true" />{t.repeat}</a>
            {existing.bill ? <a className="ws-quiet" href={to('money', existing.bill.id)}><FileText aria-hidden="true" />{t.bill}</a> : null}
            {checklist ? <a className="ws-quiet" href={to('checks', checklist.list, checklist.key)}><ListChecks aria-hidden="true" />{t.checklist}</a> : null}
          </div>
        </div>
        <div className="ws-ret-signed-acts">
          {undoStop ? <small>{t.locked}</small> : <Button size="sm" variant="ghost" onClick={onUndo}><Undo2 aria-hidden="true" />{t.undo}</Button>}
        </div>
        {error ? <p className="text-crit" role="alert">{error}</p> : null}
      </section>
    )
  }

  const resolved = resolveSigned(box, source)
  if (typeof resolved === 'string' || occupied(box, resolved.order.id)) return null

  const run = () => {
    const out = startFromSigned(box, source, { unit })
    if (typeof out === 'string') {
      setError(t[`err_${out}` as `err_${StartSignedStop}`])
      return
    }
    setError(undefined)
    const checklist = onboardingOf(box, out.deal)
    toast({ type: 'success', title: out.already ? t.already : t.started, ...(checklist ? { description: t.withList, action: { label: t.open, onClick: () => go('checks', checklist.list, checklist.key) } } : {}) })
  }

  return (
    <section className="ws-ret-signed" aria-label={t.start}>
      <div className="ws-ret-signed-info">
        <b>{compact ? resolved.who : `${resolved.who} · ${minor(resolved.worth, resolved.currency, resolved.currency === currency)}`}</b>
        <small>
          {compact ? `${minor(resolved.worth, resolved.currency, resolved.currency === currency)} · ` : ''}
          {resolved.signedBy ? t.signedBy.replace('{name}', resolved.signedBy) : resolved.label}
        </small>
        {listed ? null : <small>{t.locked}</small>}
      </div>
      <div className="ws-ret-signed-acts">
        <SegmentedControl
          label={t.unitLabel}
          value={unit}
          onValueChange={(next) => setUnit(next as MonthlyUnit)}
          options={[
            { value: 'care', label: t.unitCare },
            { value: 'hours', label: t.unitHours },
          ]}
        />
        <Button size="sm" variant={listed ? 'outline' : undefined} onClick={run}><Handshake aria-hidden="true" />{t.start}</Button>
      </div>
      {error ? <p className="text-crit" role="alert">{error}</p> : null}
    </section>
  )
}

const FIRST = 3
/** Lists signed quotes and agreed bespoke prices that can become retainers in one click. Renders nothing when none wait. */
export function ReadySigned() {
  const box = useBox(), t = useT()
  useAll('letter'); useAll('order'); useAll('commission'); useAll('deal'); useAll('repeat')
  const house = useHouse(), [all, setAll] = useState(false)
  if (!isOn(house, 'money') || !isOn(house, 'repeats')) return null
  const items = readyFromSigned(box)
  if (!items.length) return null
  return (
    <section className="ws-ret-ready" aria-label={t.heading}>
      <header>
        <h2>{t.heading}</h2>
        <p>{t.readyLine} {t.locked}</p>
      </header>
      <div className="ws-ret-ready-list">
        {(all ? items : items.slice(0, FIRST)).map((item) => <FromSigned key={item.orderId} source={item.source} listed />)}
      </div>
      {all || items.length <= FIRST ? null : <button type="button" className="ws-quiet" onClick={() => setAll(true)}>{t.all.replace('{n}', String(items.length))}</button>}
    </section>
  )
}
