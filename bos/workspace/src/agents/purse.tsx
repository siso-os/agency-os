// origin: siso build. A limit as it stands, in one line and one bar: what is spent, and beside it a piece for each job that goes now, as wide as
// what is put aside for it. A piece opens its job.
import { useAll, useBox, useHouse } from '../base/box.ts'
import type { Job } from '../base/model.ts'
import { Pop } from '../base/pop.tsx'
import { to, words } from '../base/words.ts'
import { cents, major, minor } from '../money/sums.ts'
import { Button } from '@siso-blocks/bos/ui'
import { costIn, hasUnknownCost, monthAt, purseOf, usesIn } from './purse.ts'
import { useLabel } from './worth.ts'

const useT = words(
  { of: 'of {sum} this month', month: 'this month', aside: '{sum} put aside for work that goes now', left: '{sum} left', set: 'Set a limit', change: 'Change', changeAll: 'Change the limit', remove: 'Remove limit', most: 'Most in a month', keep: 'Keep', over: 'over the limit', reached: 'Limit reached — waiting work is held', shown: 'only shown, it holds nothing back', answerOne: '1 answer', answersMany: '{n} answers', unknown: 'Cost not known', unknownShort: 'unknown' },
  { of: 'trên {sum} tháng này', month: 'tháng này', aside: 'đang giữ {sum} cho việc đang làm', left: 'còn {sum}', set: 'Đặt mức chi', change: 'Đổi', changeAll: 'Đổi mức chi', remove: 'Bỏ mức chi', most: 'Tối đa mỗi tháng', keep: 'Lưu', over: 'vượt mức', reached: 'Đã chạm mức chi — việc có thể chờ đang tạm giữ', shown: 'chỉ để xem, không giữ việc nào lại', answerOne: '1 câu trả lời', answersMany: '{n} câu trả lời', unknown: 'Chưa rõ chi phí', unknownShort: 'chưa rõ' },
)
/** `agent` null: all of them together. `onSet`: whoever may, sets the limit here. */
export function Money({ agent, now, onSet }: { agent: string | null; now: number; onSet?: (cents: number | undefined) => void }) {
  const box = useBox(), t = useT(), { currency, ai, lang } = useHouse(), jobs = useAll('job'), month = monthAt(box, now), purse = purseOf(box, agent, month), uses = usesIn(box, agent, month), mine = jobs.filter((one) => agent === null || one.agent === agent), spent = purse?.spent ?? (mine.reduce((sum, one) => sum + costIn(box, one, month), 0) + uses.reduce((sum, one) => sum + one.cents, 0)), unknown = purse?.costUnknown ?? hasUnknownCost(box, agent, month), going = mine.filter((one): one is Job & { kept: number } => one.state === 'running' && !!one.kept), sum = (n: number) => minor(n, currency, true), over = !!purse && spent > purse.most, reached = !!purse && !over && purse.left === 0, pct = (n: number) => (purse && purse.most > 0 ? Math.min(100, (n / purse.most) * 100) : n > 0 ? 100 : 0)
  const spentLabel = unknown ? (spent > 0 ? `${sum(spent)} + ${t.unknownShort}` : t.unknown) : sum(spent)
  return (
    <div className="ws-purse" data-near={purse?.near || undefined} data-over={over || reached || undefined}>
      <p><b>{spentLabel}</b><span>{purse ? t.of.replace('{sum}', sum(purse.most)) : t.month}</span>{onSet ? <Pop label={purse ? t.changeAll : t.set} align="end" trigger={<button type="button" className="ws-quiet" aria-label={purse ? t.changeAll : t.set}>{purse ? t.change : t.set}</button>}>{(close) => <form className="ws-field-form" onSubmit={(event) => { event.preventDefault(); const raw = String(new FormData(event.currentTarget).get('most') ?? '').trim(); onSet(raw === '' ? undefined : cents(raw, currency)); close() }}><label><small>{t.most}, {currency}</small><input autoFocus name="most" type="number" min={0} step="any" inputMode="decimal" className="ws-box" defaultValue={purse ? major(purse.most, currency) : ''} aria-label={t.most} /></label><footer><Button size="sm" type="submit">{t.keep}</Button>{purse ? <button type="button" className="ws-quiet" onClick={() => { onSet(undefined); close() }}>{t.remove}</button> : null}</footer></form>}</Pop> : null}</p>
      {purse ? <><div>{spent || purse.most === 0 ? <i style={{ inlineSize: `${purse.most === 0 ? 100 : pct(spent)}%` }} /> : null}{going.map((one) => <a key={one.id} href={to('agents', one.id)} title={`${one.title} · ${sum(one.kept)}`} aria-label={`${one.title}, ${sum(one.kept)}`} style={{ inlineSize: `${pct(one.kept)}%` }} />)}</div><small>{over ? t.over : reached ? t.reached : [...(purse.kept ? [t.aside.replace('{sum}', sum(purse.kept))] : []), t.left.replace('{sum}', sum(purse.left)), ...(agent !== null && onSet && !ai?.holds ? [t.shown] : [])].join(' · ')}</small></> : null}
      {uses.length ? <small>{uses.map((one) => `${useLabel(box, one, lang)}: ${one.costUnknown ? (one.cents > 0 ? `${sum(one.cents)} + ${t.unknownShort}` : t.unknownShort) : sum(one.cents)} (${one.many === 1 ? t.answerOne : t.answersMany.replace('{n}', String(one.many))})`).join(' · ')}</small> : null}
    </div>
  )
}
