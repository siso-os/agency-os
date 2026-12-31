// origin: siso build. Automations: "when this happens, do that". Each as its drawing and its sentence, a switch, and how often it ran.
import { Plus } from 'lucide-react'
import { Switch } from '@siso-blocks/bos/ui'
import { useNow } from '@siso-blocks/bos'
import { NotHere } from '../base/nothing.tsx'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { newId, type Ran, type Rule } from '../base/model.ts'
import { Head } from '../base/parts.tsx'
import { DoLink } from '../base/do.tsx'
import { count, dayStart, go, to, when, words } from '../base/words.ts'
import { today } from '../checks/rounds.ts'
import { readyRules } from './ready.ts'
import { RulePage } from './rule.tsx'
import { isWhole } from './run.ts'
import { Flow, useSayRule } from './say.tsx'
import './rules.css'

const useT = words(
  { title: 'Automations', make: 'New automation', empty: 'From nothing', ran: 'time|times', never: 'Not run yet', last: 'last', on: 'On', ready: 'Take one of these', gone: 'This automation is not here any more.', open: 'Not finished', waiting: 'waiting', failed: 'failed' },
  { title: 'Tự động hoá', make: 'Tự động hoá mới', empty: 'Bắt đầu từ trống', ran: 'lần', never: 'Chưa chạy lần nào', last: 'gần nhất', on: 'Bật', ready: 'Chọn một mẫu', gone: 'Tự động hoá này không còn nữa.', open: 'Chưa xong', waiting: 'đang chờ', failed: 'lỗi' },
)
export default function Rules({ path: [id] }: { path: string[] }) {
  const t = useT(), rule = useAll('rule').find((one) => one.id === id)
  if (id === 'new') return <div className="ws-sheet ws-rules"><Head title={t.make} /><Ready /></div>
  if (!id) return <Every />
  return rule ? <RulePage key={id} rule={rule} /> : <NotHere title={t.gone} back={['rules']} backLabel={t.title} />
}
function Every() {
  const t = useT(), box = useBox(), said = useSayRule(), now = useNow(60_000), rules = [...useAll('rule')].sort((a, z) => z.at - a.at), ran = useAll('ran')
  return (
    <div className="ws-sheet ws-rules">
      <Head title={t.title}><DoLink icon={<Plus aria-hidden="true" />} label={t.make} href={to('rules', 'new')} /></Head>
      {rules.length ? <ul className="ws-rule-list">{rules.map((rule) => {
        const own = ran.filter((one) => one.rule === rule.id), last = Math.max(0, ...own.map((one) => one.at)), whole = isWhole(box, rule)
        const waiting = own.filter((one) => one.state === 'waiting').length, failed = own.filter((one) => one.state === 'failed').length
        const meta = [!whole ? t.open : own.length ? `${count(own.length, t.ran)}, ${t.last} ${when(last)}` : t.never, waiting ? `${waiting} ${t.waiting}` : '', failed ? `${failed} ${t.failed}` : ''].filter(Boolean).join(' · ')
        return (
          <li key={rule.id} data-off={rule.on ? undefined : ''}>
            <a href={to('rules', rule.id)}><Flow rule={rule} size={36} /><span><b>{rule.name || said(rule)}</b><small>{meta}</small></span><Bars runs={own} now={now} /></a>
            <Switch checked={rule.on} hideLabel label={`${t.on}: ${rule.name || said(rule)}`} disabled={!whole && !rule.on} onCheckedChange={(on: boolean) => turn(box, rule, on)} />
          </li>
        )
      })}</ul> : <Ready />}
    </div>
  )
}
/** Switched on, it counts from now. */
export const turn = (box: ReturnType<typeof useBox>, rule: Rule, on: boolean) => box.patch('rule', rule.id, on ? { on, since: Date.now() } : { on })
/** Two weeks, a bar a day. */
function Bars({ runs, now }: { runs: Ran[]; now: number }) {
  const first = dayStart(now) - 13 * 86_400_000, days = Array.from({ length: 14 }, (_, n) => runs.filter((one) => Math.round((dayStart(one.at) - first) / 86_400_000) === n).length), most = Math.max(3, ...days)
  return <span className="ws-rule-bars" aria-hidden="true">{days.map((many, n) => <i key={n} data-zero={many ? undefined : ''} style={{ '--h': `${many ? 18 + many / most * 82 : 0}%` } as Record<string, string>} />)}</span>
}
function Ready() {
  const t = useT(), box = useBox(), { lang } = useHouse(), day = today(), all = readyRules(box, lang, day)
  const make = (part: Partial<Rule>) => go('rules', box.put('rule', { id: newId(), on: false, when: { is: 'added', table: '' }, tests: [], then: [], by: box.me, at: Date.now(), since: Date.now(), ...part }).id)
  const first = [...box.all('table')].sort((a, z) => a.order - z.order)[0]
  return (
    <div className="ws-rule-ready">
      <button type="button" className="ws-ready-empty" onClick={() => make({ when: first ? { is: 'added', table: first.id } : { is: 'joins' } })}><Plus aria-hidden="true" /><b>{t.empty}</b></button>
      {all.map((one) => <button key={one.id} type="button" onClick={() => make({ name: one.name, ...one.rule })}><Flow rule={one.rule} size={46} /><b>{one.name}</b></button>)}
    </div>
  )
}
