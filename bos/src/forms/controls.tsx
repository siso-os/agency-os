// uihub: siso:bos-controls
// origin: siso build. The kit's four controls on one small form, as a page would use them: a drop-down with a colour before each row, one long enough to be
// searched and to make what is not there, a day and two times typed as they are said, the "…" menu, and the tips every `title=` gets.
import { useState } from 'react'
import { Copy, Ellipsis, Mail, Trash2 } from 'lucide-react'
import { ActionMenu, Button, DateBox, Field, Select, TimeBox } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import { w, type BosCommon } from '../core/types.ts'

export interface ControlsProps extends BosCommon {
  /** The clients to choose from: over eight and a search stands above them. */
  clients: readonly { id: string; name: string; hint?: string }[]
  client: string
  state: 'hold' | 'sure' | 'done'
  /** YYYY-MM-DD, or '' for none. */
  day: string
  from: string
  until: string
  note?: string
}

const TONES = { hold: 'var(--sys-warn)', sure: 'var(--sys-ok)', done: 'var(--sys-ink-faint)' } as const

export function Controls({ clients, client, state, day, from, until, note, status, why, onRetry, readOnly, className }: ControlsProps) {
  const [who, setWho] = useState(client), [made, setMade] = useState<ControlsProps['clients']>([]), [is, setIs] = useState<string>(state), [on, setOn] = useState(day), [start, setStart] = useState(from), [end, setEnd] = useState(until)
  const states = [
    { value: 'hold', label: w('Đang giữ chỗ', 'On hold'), hint: w('Còn đổi được, chưa báo ai', 'Can still change, nobody is told'), tone: TONES.hold },
    { value: 'sure', label: w('Đã chắc', 'Confirmed'), hint: w('Khách và người làm đều đã biết', 'Client and crew both know'), tone: TONES.sure },
    { value: 'done', label: w('Đã xong', 'Done'), hint: w('Chuyển sang chờ xuất hoá đơn', 'Goes on to be invoiced'), tone: TONES.done },
  ]
  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={w('lịch', 'bookings')} height={320}>{() => (
      <div className={className} style={{ display: 'grid', gap: 14, maxInlineSize: 420 }}>
        <Field label={w('Khách hàng', 'Client')} help={note}>
          {(part) => <Select {...part} disabled={readOnly} value={who} onValueChange={setWho} options={[...made, ...clients].map((one) => ({ value: one.id, label: one.name, ...(one.hint ? { hint: one.hint } : {}) }))}
            makeLabel={w('Khách mới', 'A new client')} onMake={(words) => { const id = `new-${made.length}`; setMade([{ id, name: words || w('Khách mới', 'New client') }, ...made]); setWho(id) }} />}
        </Field>
        <Field label={w('Tình trạng', 'State')}>{(part) => <Select {...part} disabled={readOnly} value={is} onValueChange={setIs} options={states} />}</Field>
        <Field label={w('Ngày', 'Day')}>{(part) => <DateBox {...part} disabled={readOnly} value={on} onValueChange={setOn} />}</Field>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 14 }}>
          <Field label={w('Từ', 'From')}>{(part) => <TimeBox {...part} disabled={readOnly} value={start} onValueChange={setStart} />}</Field>
          <Field label={w('Đến', 'Until')}>{(part) => <TimeBox {...part} disabled={readOnly} value={end} from={start} onValueChange={setEnd} />}</Field>
        </div>
        {readOnly ? null : <div style={{ display: 'flex', gap: 8 }}>
          <Button variant="outline" size="icon" aria-label={w('Gửi cho khách', 'Send to the client')} title={w('Gửi cho khách', 'Send to the client')}><Mail aria-hidden="true" /></Button>
          <ActionMenu label={w('Thêm', 'More')} trigger={<Button variant="outline" size="icon" aria-label={w('Thêm', 'More')} title={w('Thêm', 'More')}><Ellipsis aria-hidden="true" /></Button>} items={[
            { id: 'copy', label: w('Tạo bản sao', 'Make a copy'), hint: w('Cùng khách, tuần sau', 'Same client, next week'), icon: <Copy size={16} aria-hidden="true" /> },
            { id: 'drop', label: w('Huỷ lịch', 'Cancel it'), icon: <Trash2 size={16} aria-hidden="true" />, danger: true, separated: true },
          ]} />
        </div>}
      </div>
    )}</BosFrame>
  )
}
