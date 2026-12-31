// origin: siso build. One claim: its photos, what was said about it, and the next step for whoever may take it.
import { useState } from 'react'
import { Button, Field, Input, StatusBadge, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import { fill, sum } from '../base/money-say.ts'
import { Shots } from '../base/shots.tsx'
import { formatDate, to, when } from '../base/words.ts'
import { useClients } from '../base/clients.tsx'
import { billedOn } from '../revshare/index.ts'
import { agree, payOut, roleHere, turnDown } from './acts.ts'
import type { ClaimRecord } from './kinds.ts'
import { DEFAULT_CLAIM_POLICY, type ClaimErrorCode } from './model.ts'
import { TONE_OF, useT, wrongSays } from './words.ts'

/** An agreed sale may stand in the ledger of a client we have a share in. Only whoever may see that ledger is told. */
function InShare({ claim }: { claim: string }) {
  const t = useT(), { name } = useClients(), sale = useAll('sharesale').find((one) => one.claim === claim), bill = billedOn(useAll('shareinvoice'), sale?.id ?? '')
  return sale ? <li><a className="cl-share" href={bill ? to('revshare', bill.id) : to('revshare', 'sales')}>{fill(bill ? t.billed : t.counted, { who: name(sale.client) })}</a></li> : null
}
export function OneClaim({ one }: { one: ClaimRecord & { inPay?: string } }) {
  const t = useT(), box = useBox(), people = usePeople(), { lang } = useHouse(), { toast } = useToast(), [why, setWhy] = useState<string>(), [ref, setRef] = useState('')
  const name = (id: string) => people.get(id)?.name ?? '–', role = roleHere(box, one.by), mine = one.by === box.me
  const tell = (wrong: ClaimErrorCode | undefined) => { if (wrong) toast({ type: 'error', title: wrongSays(wrong, lang === 'vi') }); else setWhy(undefined) }
  const mayYes = DEFAULT_CLAIM_POLICY.approvalRoles.includes(role), mayPay = DEFAULT_CLAIM_POLICY.payoutRoles.includes(role)
  return (
    <div className="cl-one">
      <header><strong>{sum(one.amount, one.currency)}</strong><StatusBadge tone={TONE_OF[one.state]}>{t[one.state]}</StatusBadge></header>
      <dl>
        <div><dt>{t.who}</dt><dd>{name(one.by)}</dd></div><div><dt>{t.channel}</dt><dd>{one.channel}</dd></div><div><dt>{t.ref}</dt><dd translate="no">{one.ref}</dd></div><div><dt>{t.soldOn}</dt><dd>{formatDate(one.soldAt)}</dd></div>
      </dl>
      <Shots shots={one.proofs.map((each) => `kept:${each.file}`)} label={t.photos} />
      <ul className="cl-said">
        {one.yes ? <li>{fill(t.said, { who: name(one.yes.by), when: when(one.yes.at) })}</li> : null}
        {one.no ? <li>{fill(t.saidNo, { who: name(one.no.by), when: when(one.no.at) })}<br />{fill(t.reason, { why: one.no.why })}</li> : null}
        {one.paid ? <li>{fill(t.paidBy, { who: name(one.paid.by), when: when(one.paid.at), ref: one.paid.ref })}</li> : null}
        <InShare claim={one.id} />
      </ul>
      {one.state === 'submitted' ? mine ? <p className="ws-none">{t.ownWaits}</p> : !mayYes ? <p className="ws-none">{t.staffWaits}</p>
        : why === undefined ? <div className="cl-acts"><Button onClick={() => tell(agree(box, one))}>{t.yes}</Button><Button variant="outline" onClick={() => setWhy('')}>{t.no}</Button></div>
          : <form className="cl-form" onSubmit={(event) => { event.preventDefault(); if (why.trim()) tell(turnDown(box, one, why)) }}><Field label={t.why} help={t.whyNeeds}>{(part) => <Input {...part} autoFocus value={why} maxLength={500} onChange={(event) => setWhy(event.target.value)} />}</Field><Button type="submit" disabled={!why.trim()}>{t.no}</Button></form> : null}
      {one.state === 'approved' ? one.inPay ? <p className="ws-none">{t.inPay.replace('{m}', `${one.inPay.slice(5)}/${one.inPay.slice(0, 4)}`)}</p> : mine ? <p className="ws-none">{t.ownPay}</p> : !mayPay ? <p className="ws-none">{t.payWaits}</p>
        : <form className="cl-form" onSubmit={(event) => { event.preventDefault(); if (ref.trim()) tell(payOut(box, one, ref)) }}><Field label={t.payRef} help={t.payRefHelp}>{(part) => <Input {...part} value={ref} maxLength={128} onChange={(event) => setRef(event.target.value)} />}</Field><Button type="submit" disabled={!ref.trim()}>{t.pay}</Button></form> : null}
    </div>
  )
}
