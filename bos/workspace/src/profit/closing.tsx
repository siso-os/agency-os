// origin: a partner's screen, set on the box and drawn in our hand. Closing a month: what it came to, one asks and another agrees, and what was done to each.
import { useMemo, useState } from 'react'
import { Lock, LockOpen } from 'lucide-react'
import { Button, Input, useToast } from '@siso-blocks/bos/ui'
import { MoreMenu } from '@siso-blocks/bos/desk'
import { useAll, useBox, usePeople } from '../base/box.ts'
import { Nothing } from '../base/nothing.tsx'
import { isOwner } from '../base/line.ts'
import { dayKey } from '../fields/values.ts'
import { lastClosed } from './closed.ts'
import { bookSays } from './gate.ts'
import { bankBlock, nextToClose, printOf, reopen } from './closing.ts'
import { Under } from './parts.tsx'
import { monthOn, periodOf } from './period.ts'
import { daySays, fill, periodSays, useSum } from './say.ts'
import { useMore } from './say-more.ts'
import { during, totalsOf } from './statement.ts'
import { answerToClose, askToClose, keepers } from './tell.ts'
import { usePieces, useToday } from './use.ts'

export function Close() {
  const m = useMore(), sum = useSum(), box = useBox(), { toast } = useToast(), today = useToday(), people = usePeople(), all = usePieces(), closings = useAll('closing'), [asks, setAsks] = useState<'back' | 'open' | null>(null), [why, setWhy] = useState('')
  const last = lastClosed(box), next = nextToClose(box, today), month = next ?? last, one = month ? closings.find((each) => each.id === month) : undefined, waits = one?.state === 'asked', mine = one?.by === box.me, says = (id: string) => periodSays(periodOf(id)!), who = (id: string) => people.get(id)?.name ?? '…'
  const first = all.pieces.reduce((low, each) => (each.day < low ? each.day : low), today).slice(0, 7), list = useMemo(() => Array.from({ length: 12 }, (_, n) => monthOn(today.slice(0, 7), -1 - n)).filter((id) => id >= first), [today, first]), sums = useMemo(() => new Map(list.map((id) => [id, totalsOf(during(all.pieces, periodOf(id)!))])), [all, list])
  useAll('odd')
  useAll('entry'); useAll('account'); useAll('statement'); useAll('payment'); useAll('bill'); useAll('drawer')
  const blocked = next ? bankBlock(box, next) : undefined
  const now = month ? sums.get(month) : undefined, moved = waits && printOf(all, month!, last).print !== one!.print, alone = keepers(box).filter((id) => id !== box.me).length === 0
  const said = (stop: unknown) => { if (typeof stop === 'string') { toast({ type: 'error', title: stop === 'odds' || stop === 'lines' || stop === 'balance' ? bookSays(stop, box) : stop === 'own' ? m.own : stop === 'print' ? m.changed : stop === 'why' ? m.backWhy : m.changed }); return } toast({ type: 'success', title: m.saved }); setAsks(null); setWhy('') }
  if (!month || !list.length || !now) return <Nothing under scene="payday" title={m.noneOver} line={fill(m.allClosedWhy, { m: says(today.slice(0, 7)) })} />
  return <>
    <section className="ws-profit-close" aria-label={says(month)}>
      <header><h2>{waits ? (mine ? fill(m.youAsked, { m: says(month) }) : fill(m.wantsClose, { w: who(one!.by), m: says(month) })) : next ? says(month) : fill(m.closed, { m: says(month) })}</h2><p>{moved ? <em data-crit="">{m.changed}</em> : next ? m.closeSays : fill(m.allClosedWhy, { m: says(monthOn(month, 1)) })}{next && !waits && alone ? ` ${m.nobodyElse}` : ''}</p></header>
      {blocked ? <p role="alert" data-crit="">{bookSays(blocked.stop, box)} · {blocked.detail}</p> : null}
      <Under all={[{ id: 'net', name: m.c_net, value: sum(now.net) }, { id: 'gross', name: m.c_gross, value: sum(now.gross) }, { id: 'spent', name: m.c_spent, value: sum(-now.spent) }, { id: 'profit', name: m.c_profit, value: sum(now.profit) }]} />
      <div className="ws-profit-do">
        {!next ? null : !waits ? <Button disabled={!!blocked} onClick={() => said(askToClose(box, all, month, today))}><Lock aria-hidden="true" />{fill(m.askClose, { m: says(month) })}</Button> : mine ? <Button variant="outline" onClick={() => said(answerToClose(box, all, month, false))}>{m.takeBack}</Button> : <><Button disabled={moved || !!blocked} onClick={() => said(answerToClose(box, all, month, true))}><Lock aria-hidden="true" />{m.agreeClose}</Button><Button variant="outline" onClick={() => setAsks('back')}>{m.back}</Button></>}
        {last && !waits && isOwner(box.one('person', box.me)) ? <MoreMenu label={m.more} items={[{ id: 'open', label: `${m.reopen}: ${says(last)}`, icon: <LockOpen aria-hidden="true" />, onSelect: () => setAsks('open') }]} /> : null}
      </div>
      {asks ? <form className="ws-profit-why" onSubmit={(event) => { event.preventDefault(); said(asks === 'back' ? answerToClose(box, all, month, false, why) : reopen(box, last!, why)) }}><Input autoFocus aria-label={m.why} placeholder={asks === 'back' ? m.backWhy : m.reopenWhy} value={why} onChange={(event) => setWhy(event.target.value)} /><Button type="submit" disabled={!why.trim()}>{asks === 'back' ? m.back : m.reopen}</Button><Button variant="ghost" onClick={() => setAsks(null)}>{m.keep}</Button></form> : null}
    </section>
    <section className="ws-profit-months" aria-label={m.months}><h3>{m.months}</h3><ul>{list.map((id) => { const each = closings.find((some) => some.id === id), shut = !!last && id <= last, state = shut ? 'closed' : each?.state === 'asked' ? 'asked' : 'open'; return <li key={id}><p><b>{says(id)}</b><span data-is={state}>{state === 'closed' ? <Lock aria-hidden="true" /> : null}{m[`s_${state}`]}</span><strong data-less={sums.get(id)!.profit < 0 || undefined}>{sum(sums.get(id)!.profit)}</strong></p>
      {each?.steps.length ? <ol aria-label={m.history}>{[...each.steps].reverse().map((step) => <li key={step.at}>{daySays(dayKey(step.at))} · {fill(m[`h_${step.to}`], { w: who(step.by) })}{step.why ? `: ${step.why}` : ''}</li>)}</ol> : null}</li> })}</ul></section>
  </>
}
