// origin: siso build. What one agent may do, kind by kind: one press sets the step, and the sentence under it says what that means from now on.
// Where its record counts, twenty marks fill up one by one; the next step is offered at the last, and a mistake empties them.
import { CircleSlash, KeyRound, UsersRound, Zap } from 'lucide-react'
import { Button, Switch, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import type { Leash, Person, Reach } from '../base/model.ts'
import { Pop } from '../base/pop.tsx'
import { to, when, words } from '../base/words.ts'
import { perHour } from '../hands/fuse.ts'
import { LEASHES, REACHES, leashOf } from '../hands/may.ts'
import { cents, major, minor } from '../money/sums.ts'
import { Tile } from '../rules/say.tsx'
import { REACH_ICON } from './deed.tsx'
import { CLEAN, clearAgentStep, meansOf, offered, recordOf, setStep } from './trust.ts'

const useT = words(
  { may: 'What it may do', allDefaults: 'All agents’ defaults', custom: 'Custom for this agent', useDefault: 'Use default', alone: 'On its own', asks: 'Whoever leads it says yes', owner: 'Only an owner says yes', never: 'Never', rows: 'Rows in tables', pages: 'Pages and notes', talk: 'Messages and jobs', customers: 'Writing to customers', days: 'The calendar', money: 'Invoices and bills', setup: 'Tables and setup', people: 'People and settings', delete: 'Taking things away', only: 'An owner sets this', counts: 'Its record counts', countsLine: 'After {n} good ones in a row the next step is offered. A mistake takes it one step back.', good: '{n} of {all} good in a row', offer: '{n} good in a row. Give it the next step?', yes: 'Yes, next step', back: 'One step back since {when}, after this was taken back', upTo: 'up to {sum}', any: 'any sum', sum: 'Above this only an owner says yes', keep: 'Keep' },
  { may: 'Được làm gì', allDefaults: 'Quy tắc chung cho mọi trợ lý', custom: 'Đặt riêng cho trợ lý này', useDefault: 'Dùng mặc định', alone: 'Tự làm', asks: 'Người phụ trách duyệt', owner: 'Chỉ chủ duyệt', never: 'Không bao giờ', rows: 'Dòng trong bảng', pages: 'Trang và ghi chú', talk: 'Tin nhắn và giao việc', customers: 'Viết cho khách', days: 'Lịch', money: 'Hoá đơn', setup: 'Bảng và thiết lập', people: 'Con người và cài đặt', delete: 'Bỏ đi thứ gì đó', only: 'Chủ là người đặt mục này', counts: 'Tính thành tích', countsLine: 'Sau {n} việc tốt liên tiếp, bước tiếp theo được gợi ý. Làm sai thì lùi một bước.', good: '{n} trên {all} việc tốt liên tiếp', offer: '{n} việc tốt liên tiếp. Cho lên bước tiếp theo?', yes: 'Cho lên bước', back: 'Lùi một bước từ {when}, sau khi việc này bị rút lại', upTo: 'đến {sum}', any: 'mọi khoản', sum: 'Trên mức này chỉ chủ được duyệt', keep: 'Lưu' },
)
const ICON: Record<Leash, typeof Zap> = { alone: Zap, asks: UsersRound, owner: KeyRound, never: CircleSlash }
/** Work that is worth a sum: there a yes can have a limit. */
const SUMS: Reach[] = ['money', 'customers', 'setup']

const useHourly = words({ hour: 'Most items per hour' }, { hour: 'Số mục tối đa mỗi giờ' })
export function Steps({ agent, owner }: { agent: Person; owner: boolean }) {
  const box = useBox(), t = useT(), { currency, agentMay } = useHouse(), { toast } = useToast(), on = !!agent.trust?.on
  useAll('deed')
  const { hour } = useHourly()
  const pick = (reach: Reach, step: Leash) => { setStep(box, agent, reach, step); toast({ title: meansOf(box, box.one('person', agent.id)!, reach) }) }
  return (
    <section className="ws-trust"><h2 className="ws-trust-head"><span>{t.may}</span>{owner ? <a className="ws-quiet" href={to('agents', 'may')}>{t.allDefaults}</a> : null}</h2>
      <div className="ws-trust-on"><Switch checked={on} disabled={!owner} label={t.counts} onCheckedChange={(next: boolean) => box.patch('person', agent.id, { trust: { ...agent.trust, on: next ? Date.now() : undefined } })} /><small>{t.countsLine.replace('{n}', String(CLEAN))}</small></div>
      <ul>{REACHES.map((reach) => { const now = leashOf(agent, reach, agentMay), ownOverride = agent.may?.[reach] !== undefined, sum = agent.trust?.sums?.[reach], back = agent.trust?.back?.[reach], next = owner ? offered(box, agent, reach) : undefined, clean = on && (now === 'asks' || now === 'owner') && reach !== 'people' ? Math.min(CLEAN, recordOf(box, agent, reach).clean) : 0; return (
        <li key={reach}><Tile of={REACH_ICON[reach]} size={34} /><b>{t[reach]}</b>
          <fieldset disabled={!owner} className="ws-leash" title={owner ? undefined : t.only}><legend className="sr-only">{t[reach]}</legend>{LEASHES.map((one) => { const Icon = ICON[one]; return <label key={one} data-is={one} title={t[one]}><input type="radio" className="sr-only" name={`${agent.id}-${reach}`} checked={now === one} aria-label={t[one]} onChange={() => pick(reach, one)} /><Icon aria-hidden="true" /></label> })}</fieldset>
          <p>{meansOf(box, agent, reach)}{now === 'asks' && SUMS.includes(reach) && owner ? <> <Pop label={t.sum} align="end" trigger={<button type="button" className="ws-trust-sum">{sum ? t.upTo.replace('{sum}', minor(sum, currency, true)) : t.any}</button>}>{(close) => <form className="ws-field-form" onSubmit={(event) => { event.preventDefault(); setStep(box, agent, reach, 'asks', cents(String(new FormData(event.currentTarget).get('sum') ?? ''), currency) || 0); close() }}><label><small>{t.sum}, {currency}</small><input autoFocus name="sum" type="number" min={0} step="any" inputMode="decimal" className="ws-box" defaultValue={sum ? major(sum, currency) : ''} aria-label={t.sum} /></label><footer><Button size="sm" type="submit">{t.keep}</Button></footer></form>}</Pop></> : null}{ownOverride && owner ? <> <button type="button" className="ws-trust-sum" onClick={() => clearAgentStep(box, agent, reach)}>{t.useDefault}</button></> : null}</p>
          {back ? <p className="ws-trust-back"><a href={to('agents', back.deed)}>{t.back.replace('{when}', when(back.at))}</a></p> : null}
          {clean ? <div className="ws-trust-run"><i role="img" aria-label={t.good.replace('{n}', String(clean)).replace('{all}', String(CLEAN))}>{Array.from({ length: CLEAN }, (_, n) => <i key={n} data-on={n < clean || undefined} />)}</i>{next ? <><span>{t.offer.replace('{n}', String(CLEAN))}</span><Button size="sm" onClick={() => pick(reach, next)}>{t.yes}</Button></> : <small>{t.good.replace('{n}', String(clean)).replace('{all}', String(CLEAN))}</small>}</div> : null}
          {owner && now !== 'never' && <p><Pop label={hour} align="end" trigger={<button type="button" className="ws-trust-sum">{hour} · {perHour(agent, reach)}</button>}>
            {close => <form className="ws-field-form" onSubmit={event => {
              event.preventDefault()
              const n = Number(new FormData(event.currentTarget).get('hour'))
              if (!Number.isInteger(n) || n < 1 || n > 5000) return
              box.patch('person', agent.id, { trust: { ...agent.trust, hourly: { ...agent.trust?.hourly, [reach]: n } } })
              close()
            }}><label><small>{t[reach]} · {hour}</small><input name="hour" type="number" required min={1} max={5000} className="ws-box" defaultValue={perHour(agent, reach)} /></label><footer><Button size="sm" type="submit">{t.keep}</Button></footer></form>}
          </Pop></p>}
        </li>) })}</ul>
    </section>
  )
}
