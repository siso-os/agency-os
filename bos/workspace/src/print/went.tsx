// origin: siso build. What became of a paper, in one quiet line: made, sent, opened, signed, paid. Loud only when its last day went by.
import { useAll, useBox } from '../base/box.ts'
import type { Letter } from '../base/model.ts'
import { words } from '../base/words.ts'
import { dayKey, dayWords } from '../fields/values.ts'
import { lettersOf, wentHow, type Step } from './letters.ts'
import './print.css'

const useT = words({ made: 'Made', sent: 'Sent', to: 'to {who}', opened: 'Opened', times: 'opened {n} times, last', signed: 'Signed', by: 'by {who}', paid: 'Paid', off: 'Link shut', over: 'Its last day went by', label: 'What became of it' }, { made: 'Tạo', sent: 'Đã gửi', to: 'cho {who}', opened: 'Đã mở', times: 'đã mở {n} lần, lần cuối', signed: 'Đã ký', by: 'bởi {who}', paid: 'Đã trả', off: 'Đã đóng liên kết', over: 'Đã quá hạn', label: 'Tình trạng' })
export function Went({ of, id, letter, all, href }: { of: Letter['on']['of']; id: string; letter?: Letter; /** Also when nothing but making it has happened. */ all?: boolean; /** Where to read what was sent. */ href?: string }) {
  const box = useBox(), t = useT(); useAll('letter'); useAll('payment')
  const steps = wentHow(box, of, id, Date.now(), letter ?? lettersOf(box, of, id)[0])
  if (!all && !steps.some((one) => one.is === 'opened' || one.is === 'signed' || one.is === 'off' || one.is === 'over' || (one.is === 'sent' && one.who))) return null
  const say = (one: Step) => { const day = one.at ? dayWords(dayKey(one.at)) : ''; return one.is === 'opened' && (one.many ?? 1) > 1 ? `${t.times.replace('{n}', String(one.many)).replace(/^./, (first) => first.toUpperCase())} ${day}` : [t[one.is], one.who ? (one.is === 'signed' ? t.by : t.to).replace('{who}', one.who) : '', day].filter(Boolean).join(' ') }
  const line = <ol className="ws-print-went" aria-label={t.label}>{steps.map((one) => <li key={one.is} data-is={one.is}>{say(one)}</li>)}</ol>
  return href ? <a className="ws-print-went-to" data-of={of} href={href}>{line}</a> : line
}
