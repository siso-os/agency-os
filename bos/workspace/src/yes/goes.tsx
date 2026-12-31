// origin: siso build, after a partner's rules. Whom a question goes to: a bill to pay, days off, a week of work. As it comes, to whoever somebody answers to;
// an owner can send each kind to a team or to people instead (`people/line.ts`).
import { CalendarOff, Clock, HandCoins } from 'lucide-react'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Fill } from '../base/fill.tsx'
import { TONE } from '../base/glyph.tsx'
import type { House } from '../base/model.ts'
import { PickList } from '../base/pop.tsx'
import { words } from '../base/words.ts'
import { cents, minor } from '../money/sums.ts'
import { namesIn } from '../base/teams.ts'
import { Said } from '../rules/say.tsx'
import { sums } from './say.ts'
import { WhoPick } from './who-pick.tsx'

const useT = words(
  { title: 'Who is asked', pay: 'Paying {over} is asked of {who}', off: 'Days off are asked of {who}', week: 'A week of work is asked of {who}', every: 'any bill', over: 'a bill over {sum}', large: 'How large', who: 'Who is asked', above: 'whoever they answer to', aboveLine: 'As it comes', or: 'or', other: 'Another sum' },
  { title: 'Hỏi ai', pay: 'Trả {over} thì hỏi {who}', off: 'Xin nghỉ thì hỏi {who}', week: 'Tuần làm việc thì hỏi {who}', every: 'mọi khoản', over: 'khoản trên {sum}', large: 'Lớn cỡ nào', who: 'Hỏi ai', above: 'cấp trên của họ', aboveLine: 'Như bình thường', or: 'hoặc', other: 'Số khác' },
)
type Sent = NonNullable<House['goes']>
const MARKS = { pay: [HandCoins, 'warn'], off: [CalendarOff, 'info'], week: [Clock, 'action'] } as const
export function Goes({ owner }: { owner: boolean }) {
  const box = useBox(), t = useT(), { goes = {}, currency } = useHouse(); useAll('person')
  const set = (part: Partial<Sent>) => { const next = Object.fromEntries(Object.entries({ ...box.one('house', 'house')?.goes, ...part }).filter(([, one]) => one)); box.patch('house', 'house', { goes: Object.keys(next).length ? next : undefined }) }
  const listed = (who: string[] | undefined) => (who?.length ? namesIn(box, who).join(` ${t.or} `) : '') || t.above, pay = goes.pay
  const line = (kind: 'pay' | 'off' | 'week') => {
    const who = kind === 'pay' ? pay?.who : goes[kind], [Icon, tone] = MARKS[kind], over = pay?.over === undefined ? t.every : t.over.replace('{sum}', minor(pay.over, currency, true))
    const put = (to: string | string[]) => { const next = Array.isArray(to) ? to : undefined; set(kind === 'pay' ? { pay: next && { ...pay, who: next } } : { [kind]: next }) }
    const parts = {
      who: owner ? <Fill label={t.who} said={listed(who)}>{() => <WhoPick label={t.who} who={who ?? 'above'} usual={[{ id: 'above', label: t.above, line: t.aboveLine }]} onWho={put} />}</Fill> : <b>{listed(who)}</b>,
      over: owner && pay ? <Fill label={t.large} said={over}>{(close) => { const over = (sum: number | undefined) => { set({ pay: { who: pay.who, ...(sum === undefined ? {} : { over: sum }) } }); close() }; return <PickList label={t.other} placeholder={t.other} chosen={[String(pay.over ?? '')]} items={[{ id: '', label: t.every }, ...sums(pay.over, currency).map((one) => ({ id: String(one), label: `> ${minor(one, currency, true)}` }))]} onPick={(id) => over(id ? Number(id) : undefined)} onMake={(typed) => { const sum = cents(typed, currency); if (sum) over(sum) }} /> }}</Fill> : <b>{over}</b>,
    }
    return <li key={kind}><i className="ws-yes-mark" style={{ ...TONE[tone], '--s': '40px' } as Record<string, string>} aria-hidden="true"><Icon /></i><div><p><Said text={t[kind]} parts={parts} /></p></div></li>
  }
  return <section><h2>{t.title}</h2><ul className="ws-gates">{(['pay', 'off', 'week'] as const).map(line)}</ul></section>
}
