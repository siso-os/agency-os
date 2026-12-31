// origin: siso build. Somebody's own pay: the last payslip in plain words, what this month comes to so far, the ones before, and what they are paid by.
import { ChevronRight, Printer } from 'lucide-react'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import { Top } from '../base/list.tsx'
import type { PayRun } from '../base/model.ts'
import { Nothing } from '../base/nothing.tsx'
import { to } from '../base/words.ts'
import { useHas } from '../modules.tsx'
import { hm } from '../time/hours.ts'
import { PayParts, PayProgress, Slip } from './parts.tsx'
import { monthOf, ownLine, paidLines, runBalance, standing, termsOn } from './run.ts'
import { daySays, fill, monthSays, percentSays, shareWhole, termsWhole, useMoney, useT } from './say.ts'
import { useCount, useScopes } from './use.ts'
import { weekBalance } from './week.ts'
import { weekSpan } from './week-say.ts'

export function Mine({ open, today }: { open?: string; today: string }) {
  const box = useBox(), t = useT(), has = useHas(), money = useMoney(), people = usePeople(), { lang } = useHouse(), { kind } = useScopes(), rules = useAll('share'), me = box.me, now = termsOn(box, me, today); useAll('terms')
  const name = (id: string | undefined) => people.get(id ?? '')?.name ?? '…'
  const slips = useAll('payrun').flatMap((run): { run: PayRun; line: NonNullable<ReturnType<typeof ownLine>> }[] => { const line = ownLine(run, me); return line ? [{ run, line }] : [] }).sort((a, z) => (a.run.month === z.run.month ? z.run.n - a.run.n : a.run.month < z.run.month ? 1 : -1)), shown = slips.find((one) => one.run.id === open) ?? slips[0]
  const month = monthOf(today), sofar = useCount(month).lines.find((one) => one.who === me), profit = rules.some((one) => one.earned), shares = standing(rules, today).filter((one) => !one.earned && (!one.who || one.who === me) && (!one.recipient || one.recipient === me))
  const weeks = useAll('week').filter((one) => one.who === me).sort((a, z) => (a.monday < z.monday ? 1 : -1)).slice(0, 6)
  const shownBal = shown ? runBalance(shown.run).byPerson.get(me) : undefined
  const shownPayments = (shown ? paidLines(shown.run) : []).filter((one) => one.who === me)
  const partPaid = !!shownBal && shownBal.paid > 0 && shownBal.left > 0
  return (
    <section className="py-view py-mine">
      {shown ? <>
        <Top figure={money(shown.line.due)} says={fill(t.forMonth, { m: monthSays(shown.run.month) })} line={[shown.run.paid ? fill(t.isPaid, { d: daySays(shown.run.paid.on) }) : partPaid ? fill(t.isPartPaid, { paid: money(shownBal!.paid), total: money(shownBal!.due) }) : t.notYet2, shown.run.why ? fill(t.putRight, { why: shown.run.why }) : ''].filter(Boolean).join(' · ')} />
        <Slip line={shown.line} yours />
        {shownBal && (partPaid || shownPayments.length > 0) ? <PayParts total={shownBal.due} paid={shownBal.paid} left={shownBal.left} lines={shownPayments} canPay={false} name={name} /> : null}
        <a className="ws-quiet py-print" href={to('print', 'payrun', shown.run.id, me)}><Printer aria-hidden="true" />{t.print}</a>
      </> : <Nothing under scene="road-map" title={t.youNone} line={t.youNoneLine} />}
      {sofar && !slips.some((one) => one.run.month === month) ? <section><h2><span>{fill(t.sofar, { m: monthSays(month) })}</span><b>{money(sofar.sum)}</b></h2><p className="py-quiet">{t.sofarLine}{profit ? ` ${t.byProfit}` : ''}</p></section> : null}
      {weeks.length ? <section><h2>{t.yourWeeks}</h2><ul className="py-rows">{weeks.map((one) => { const wb = weekBalance(box, one), wkPart = !one.paid && wb.paidSum > 0 && wb.left > 0, body = <><span><b>{weekSpan(one.monday)}</b>{wkPart ? <PayProgress compact paid={wb.paidSum} total={wb.openSum} /> : <small>{one.paid ? fill(t.wkPaid, { d: daySays(one.paid.on) }) : one.state === 'yes' ? t.wkYes : one.state === 'sent' ? t.wkSent : t.wkBack}</small>}</span><strong>{one.state !== 'back' && one.pay && !one.pay.wants ? money(one.pay.sum) : hm(one.minutes)}</strong></>; return <li key={one.id}>{has('time') ? <a href={to('time', 'week', me, one.monday)}>{body}<ChevronRight aria-hidden="true" /></a> : <div>{body}</div>}</li> })}</ul></section> : null}
      {slips.length > 1 ? <section><h2>{t.slips}</h2><ul className="py-rows">{slips.map(({ run, line }) => { const rb = runBalance(run).byPerson.get(me), rPart = !run.paid && !!rb && rb.paid > 0 && rb.left > 0; return <li key={run.id}><a href={to('pay', run.id)} aria-current={run.id === shown?.run.id || undefined}><span><b>{monthSays(run.month)}</b>{rPart ? <PayProgress compact paid={rb!.paid} total={rb!.due} /> : <small>{run.why ? fill(t.putRight, { why: run.why }) : run.paid ? fill(t.isPaid, { d: daySays(run.paid.on) }) : t.notYet2}</small>}</span><strong>{money(line.due)}</strong><ChevronRight aria-hidden="true" /></a></li> })}</ul></section> : null}
      {now || shares.length ? <section><h2>{t.youPaid}</h2><ul className="py-rows">{now ? <li><span><b>{termsWhole(money, now, lang).join(' · ')}</b><small>{[fill(t.since, { d: daySays(now.from) }), ...(now.always ?? []).map((one) => `${one.words} ${money(one.cents)}`)].join(' · ')}</small></span></li> : null}{shares.map((one) => <li key={one.id}><span><b>{shareWhole(t, one, kind, lang, true)}</b><small>{[...(one.steps ?? []).map((each) => fill(t.stepLine, { p: percentSays(each.bps), v: money(each.over) })), fill(t.since, { d: daySays(one.from) })].join(' · ')}</small></span></li>)}</ul></section> : null}
    </section>
  )
}
