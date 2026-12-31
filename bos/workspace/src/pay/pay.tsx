// origin: siso build, on a partner's rules (run.ts). The pay: a month for everybody, what people are paid, and the shares of sales, for whoever pays; for
// everybody else their own payslips. The address says where one is: pay/2026-11, pay/2026-11/<who>, pay/people/<who>, pay/shares, pay/mine, pay/2026-11.1.
import { useState } from 'react'
import { StateNotice } from '@siso-blocks/bos/ui'
import { TabPanel, Tabs } from '@siso-blocks/bos/desk'
import { useAll, useBox, useOne } from '../base/box.ts'
import { Head } from '../base/parts.tsx'
import { go, words } from '../base/words.ts'
import { Opened } from '../base/opened.tsx'
import { useToday } from '../profit/use.ts'
import { monthOn } from '../profit/period.ts'
import { Mine } from './mine.tsx'
import { Month, Person, type Does } from './month.tsx'
import { People, TermsOf } from './people.tsx'
import { agreedIn, monthOf } from './run.ts'
import { useT } from './say.ts'
import { SetShare, Shares } from './shares.tsx'
import { usePays } from './use.ts'
import '../base/frame.css'
import '../buying/buying.css'
import { useT as useLogin } from '../logins/say.ts'
import { Locked } from '../logins/sure.tsx'
import { useSure } from '../logins/use-sure.ts'
import './pay.css'

const MONTH = /^\d{4}-\d{2}(\.\d+)?$/
/** Nothing of it before whoever sits there has shown that it is them. */
export default function Pay({ path }: { path: string[] }) { const t = useT(), lock = useLogin(), { held } = useSure(); return held ? <div className="ws-sheet ws-work py-page"><Head title={t.title} /><Locked title={lock.pay}>{null}</Locked></div> : <Open path={path} /> }
function Open({ path: [at, who] }: { path: string[] }) {
  const t = useT(), box = useBox(), all = usePays(), today = useToday(), runs = useAll('payrun'), terms = useAll('terms'), now = monthOf(today), before = monthOn(now, -1), own = terms.some((one) => one.who === box.me)
  // It opens on the month there is still something to do for.
  const month = at && MONTH.test(at) ? at.slice(0, 7) : runs.length && !agreedIn(box, before).length ? before : runs.length || !terms.length ? now : before, tab = at === 'people' || at === 'shares' || (at === 'mine' && own) ? at : 'month', id = tab === 'shares' ? undefined : who
  const [shown, setShown] = useState({ tab, id }), [does, setDoes] = useState<Does>(null), [sets, setSets] = useState<string | null>(null)
  if (id && (id !== shown.id || tab !== shown.tab)) setShown({ tab, id })
  const person = useOne('person', shown.id)
  if (!all) return <div className="ws-sheet ws-work py-page"><Head title={t.title} /><Mine open={at && MONTH.test(at) ? at : undefined} today={today} /></div>
  return (
    <div className="ws-sheet ws-work py-page">
      <Head title={t.title}>{tab === 'month' ? does : tab === 'shares' ? <SetShare open={sets} onOpen={setSets} /> : null}</Head>
      <PayRules />
      <Tabs label={t.title} value={tab} onValueChange={(to) => (to === 'month' ? go('pay') : go('pay', to))} items={[{ value: 'month', label: t.month }, { value: 'people', label: t.people }, { value: 'shares', label: t.shares }, ...(own ? [{ value: 'mine', label: t.mine }] : [])]}>
        <TabPanel value="month">{tab === 'month' ? <Month key={month} month={month} today={today} open={id ?? null} onDoes={setDoes} /> : null}</TabPanel>
        <TabPanel value="people">{tab === 'people' ? <People today={today} open={id ?? null} /> : null}</TabPanel>
        <TabPanel value="shares">{tab === 'shares' ? <Shares today={today} onChange={setSets} /> : null}</TabPanel>
        {own ? <TabPanel value="mine">{tab === 'mine' ? <Mine today={today} /> : null}</TabPanel> : null}
      </Tabs>
      <Opened open={!!id} onClose={() => (tab === 'people' ? go('pay', 'people') : go('pay', month))} title={person?.name ?? ''}>{!shown.id ? null : !person ? <StateNotice kind="empty" title={t.nobody} /> : shown.tab === 'people' ? <TermsOf key={shown.id} person={person} today={today} /> : <Person key={`${month} ${shown.id}`} who={shown.id} month={month} />}</Opened>
    </div>
  )
}

const useRules = words(
  { title: 'Pay rules', enabled: 'Approved by an accountant', off: 'Off until an accountant approves the rules.', from: 'Effective' },
  { title: 'Quy định tính lương', enabled: 'Kế toán đã xác nhận', off: 'Tạm tắt cho đến khi kế toán xác nhận.', from: 'Hiệu lực từ' },
)

function PayRules() {
  const { pack } = useBox(), t = useRules()
  if (!pack || (!pack.payroll && !pack.accountantReviewRequired?.includes('payroll'))) return null
  return <details>
    <summary>{t.title} · {pack.name}</summary>
    <p>{pack.payroll ? t.enabled : t.off}</p>
    <ul>{pack.payrollSources?.map(rule => <li key={rule.id + rule.effective}>
      {rule.id} · {t.from} {rule.effective}{rule.until && ' – ' + rule.until}
    </li>)}</ul>
  </details>
}
