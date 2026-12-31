import { useState } from 'react'
import { ActionFoot } from '@siso-blocks/bos/desk'
import { Button, Field, Input, Switch } from '@siso-blocks/bos/ui'
import { useBox, useHouse, useOne } from '../base/box.ts'
import { newId } from '../base/model.ts'
import { words } from '../base/words.ts'
import { cents, major } from '../money/sums.ts'
import { exact, fill } from '../till/said.ts'
import { validPlan } from './tiers.ts'
import type { TierPlan } from './kinds.ts'

export const useTierWords = words(
  { title: 'Customer tiers', base: 'Member', top: 'Best clients', name: 'Tier name', minimum: 'Minimum spend', more: 'Add a tier', remove: 'Remove', months: 'Rolling months', month: 'Review month (1–12)', days: 'Review days from the first', immediate: 'Lower tiers immediately', note: 'Paid sales less returns. Tiers never change prices. Tier changes stay in the history.', bad: 'Use distinct names and increasing amounts, starting at zero.', run: 'Save and review now', left: '{sum} more to {name}', spend: 'Net spend', off: 'Turn off tiers' },
  { title: 'Hạng khách hàng', base: 'Thành viên', top: 'Khách thân thiết', name: 'Tên hạng', minimum: 'Chi tiêu tối thiểu', more: 'Thêm hạng', remove: 'Xoá', months: 'Số tháng gần nhất', month: 'Tháng xét hạng (1–12)', days: 'Số ngày xét từ đầu tháng', immediate: 'Hạ hạng ngay', note: 'Doanh số đã thanh toán trừ hàng trả. Hạng không đổi giá. Mọi lần đổi hạng đều được lưu.', bad: 'Đặt tên khác nhau, số tiền tăng dần từ 0.', run: 'Lưu và xét ngay', left: 'Còn {sum} để lên {name}', spend: 'Chi tiêu ròng', off: 'Tắt xếp hạng' },
)
export function Tiers({ done }: { done: () => void }) {
  const box = useBox(), { currency } = useHouse(), t = useTierWords(), had = useOne('tierPlan', 'tiers')
  const [levels, setLevels] = useState(() => had?.levels.map(level => ({ ...level, amount: major(level.min, currency) })) ??
    [{ id: newId(), name: t.base, amount: '0' }, { id: newId(), name: t.top, amount: '' }])
  const [immediate, setImmediate] = useState(had?.policy === 'immediate'), [bad, setBad] = useState(false)
  const [timing, setTiming] = useState({ months: had?.months ?? 12, reviewMonth: had?.reviewMonth ?? 1, days: had?.days ?? 7 })
  const time = (key: keyof typeof timing, label: string, max: number) => <Field label={label}>{part =>
    <Input {...part} type="number" required min={1} max={max} value={timing[key] || ''} onChange={e => setTiming({ ...timing, [key]: Number(e.target.value) })} />}</Field>
  return <form className="ws-cust-form" onSubmit={event => {
    event.preventDefault()
    const plan: TierPlan = { ...timing, id: 'tiers', by: box.me, at: Date.now(), currency, policy: immediate ? 'immediate' : 'annual',
      levels: levels.map(({ id, name, amount }) => ({ id, name: name.trim(), min: cents(amount, currency) })) }
    if (!validPlan(plan)) return setBad(true)
    box.put('tierPlan', plan)
    done()
  }}>
    <p className="ws-cust-line">{t.note}</p>
    {levels.map((level, i) => <section key={level.id}>
      <div className="ws-cust-pair">
        <Field label={t.name}>{part => <Input {...part} required maxLength={48} value={level.name} onChange={e => setLevels(levels.map(row => row === level ? { ...row, name: e.target.value } : row))} />}</Field>
        <Field label={t.minimum}>{part => <Input {...part} required readOnly={!i} inputMode="decimal" value={level.amount} onChange={e => setLevels(levels.map(row => row === level ? { ...row, amount: e.target.value } : row))} />}</Field>
      </div>
      {i && levels.length > 2 ? <Button type="button" variant="ghost" size="sm" onClick={() => setLevels(levels.filter(row => row !== level))}>{t.remove}</Button> : null}
    </section>)}
    {levels.length < 20 ? <Button type="button" variant="outline" onClick={() => setLevels([...levels, { id: newId(), name: '', amount: '' }])}>{t.more}</Button> : null}
    {time('months', t.months, 120)}
    <Switch label={t.immediate} checked={immediate} onCheckedChange={setImmediate} />
    {!immediate ? <div className="ws-cust-pair">{time('reviewMonth', t.month, 12)}{time('days', t.days, 28)}</div> : null}
    {bad ? <p role="alert">{t.bad}</p> : null}
    <ActionFoot stick>{had ? <Button type="button" variant="ghost" onClick={() => { box.drop('tierPlan', 'tiers'); done() }}>{t.off}</Button> : null}<Button type="submit">{t.run}</Button></ActionFoot>
  </form>
}

export function TierCard({ id }: { id: string }) {
  const plan = useOne('tierPlan', 'tiers'), member = useOne('memberTier', id), t = useTierWords(), { currency } = useHouse()
  if (!plan || !member || plan.currency !== currency) return null
  const index = plan.levels.findIndex(row => row.id === member.level), current = plan.levels[index], next = plan.levels[index + 1]
  if (!current) return null
  return <section><header className="ws-cust-over"><h2>{current.name}</h2><span>{t.spend} · {exact(member.spend, currency)}</span></header>
    {next ? <p className="ws-cust-line">{fill(t.left, { sum: exact(next.min - member.spend, currency), name: next.name })}</p> : null}
    <dl className="ws-cust-facts">{member.history.slice().reverse().map((entry, i) => <div key={i}><dt>{entry.day}</dt><dd>{entry.name} · {exact(entry.spend, currency)}</dd></div>)}</dl>
  </section>
}
