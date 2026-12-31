// origin: siso build. Paying for AI, in the settings: the billing page of the kit, on this workspace's own figures, and the three ways to pay for it:
// one's own provider, credit paid beforehand, or a plan with a cap. An owner has it, as with what AI costs.
import { BillingPage } from '@siso-blocks/bos'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { to } from '../base/words.ts'
import { aiMoney, FIX } from './ai-money.ts'
import { Credit, useT, Way } from './ai-pay.tsx'
import { useJoined } from './use-joined.ts'

export default function AiMoney() {
  const box = useBox(), t = useT(), joined = useJoined()
  useHouse(); useAll('job'); useAll('deed'); useAll('bill'); useAll('offset'); useAll('rate')
  const is = aiMoney(box, joined, Date.now())
  if (!is) return <p>{t.rate} <a href={to('settings', 'house')}>{t.set}</a></p>
  const fix = (why: string) => { const at = FIX[why]!; if ('page' in at) location.hash = to(...(at.page as [string, ...string[]])); else document.getElementById(at.form)?.querySelector('input')?.focus() }
  return <><BillingPage aiFunding={is.funding} aiReceipt={is.receipt} onFixAi={fix} />
    {is.book ? <Way key={is.book.mode} is={is} t={t} /> : <p role="alert">{t.broken}</p>}
    {is.wallet ? <Credit wallet={is.wallet} t={t} /> : null}
    <p><a className="ws-set-btn" href={to('agents', 'costs')}>{t.more}</a></p></>
}
