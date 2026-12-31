// origin: siso build. One partner on a page of their own: what they are owed, how near the next level is, every sale and what became of it, whom they told us of,
// their links, their papers. Whoever asks to join has a page as well: what they wrote, how to reach them, and what a yes does.
import { useState } from 'react'
import { Check, ClipboardCopy, Eye, Link2, Pause, Play, Plus, Smartphone, UserPlus, X } from 'lucide-react'
import { MoreMenu } from '@siso-blocks/bos/desk'
import { Button, Input, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import { Bust } from '../base/bust.tsx'
import { Do } from '../base/do.tsx'
import { Top } from '../base/list.tsx'
import { Opened } from '../base/opened.tsx'
import { formatShare, go, to } from '../base/words.ts'
import { routeHref } from '../came/route.ts'
import { shortDay } from '../debts/say.ts'
import { isOwner } from '../base/line.ts'
import { dayKey } from '../fields/values.ts'
import { exact } from '../till/said.ts'
import { Shown } from '../trade/look.tsx'
import { sentOf } from '../trade/mine.ts'
import type { ShareLine } from '../trade/sent.ts'
import { sentSheet } from '../trade/sheet.ts'
import { approvePartner, confirmPayoutChange, saveTaxPaper, setPartnerLevel, setPartnerState } from './acts.ts'
import { levelsOf, type PartnerRow } from './engine.ts'
import { moveKnownStep } from './known.ts'
import { linkStatsFor } from './links.ts'
import { Bar, daySays, LINE, lineSays, Shield, STATE, Word } from './parts.tsx'
import { AnswerForm, EndForm, KnownForm, LinkForm, QuestionForm, RefuseForm } from './small.tsx'
import { useCopied } from './use-copied.ts'
import { fill, useT } from './words.ts'

const FEW = 8
function Next({ row }: { row: PartnerRow }) {
  const box = useBox(), t = useT(), { currency } = useHouse(), v = (cents: number) => exact(cents, currency), { progress: far, level } = row, need = far.next?.need; if (!level) return null
  const marks = need ? [
    ...(need.customers === undefined ? [] : [{ id: 'c', says: t.mCustomers, shown: `${far.customers} / ${need.customers}`, part: far.customers / need.customers, met: far.met.customers }]),
    ...(need.sold === undefined ? [] : [{ id: 's', says: t.mSold, shown: `${v(far.sold)} / ${v(need.sold)}`, part: far.sold / need.sold, met: far.met.sold }]),
    ...(need.months === undefined ? [] : [{ id: 'm', says: t.mMonths, shown: `${far.months} / ${need.months}`, part: far.months / need.months, met: far.met.months }]),
    ...(need.course ? [{ id: 'k', says: t.mCourse, shown: far.coursePassed ? t.done : t.notYet, part: Number(far.coursePassed), met: far.met.course }] : []),
  ] : []
  return (
    <section className="ws-pr-next">
      <Shield levels={levelsOf(box)} level={level} progress={far} size={88} />
      <div><h2>{level.name}, {formatShare(level.bps / 100)}</h2><p>{far.next ? fill(far.reached ? t.nextDone : far.metCount ? t.nextOne : t.nextAny, { level: far.next.name, rate: formatShare(far.next.bps / 100) }) : t.topLevel}{far.drop ? ` ${fill(t.drops, { level: levelsOf(box).find((one) => one.id === far.drop!.to)?.name ?? '', day: shortDay(dayKey(far.drop.after)) })}` : ''}</p></div>
      {marks.length ? <ul>{marks.map((one) => <li key={one.id}><span>{one.says}</span><b>{one.shown}</b><Bar part={one.part} tone={one.met ? 'ok' : 'action'} /></li>)}</ul> : null}
    </section>
  )
}

function Sales({ row, owner }: { row: PartnerRow; owner: boolean }) {
  const t = useT(), { currency } = useHouse(), v = (cents: number) => exact(cents, currency), [all, setAll] = useState(false), [asking, setAsking] = useState<string>(), lines = [...row.ledger.lines].reverse(), rule = { said: t.ruleSaid, known: t.ruleKnown, code: t.ruleCode, link: t.ruleLink }
  const says = (one: ShareLine) => fill(lineSays(t, one.status), { day: one.availableOn ? shortDay(one.availableOn) : '' })
  return (
    <section className="ws-pr-part">
      <h2>{t.sales}<span>{lines.length || null}</span></h2>
      {lines.length ? <ul className="ws-pr-rows">{(all ? lines : lines.slice(0, FEW)).map((one) => <li key={one.order.id}>
        <span className="ws-pr-two"><b><a href={to('orders', one.order.id)}>{one.order.who}</a></b><span>{shortDay(dayKey(one.order.at))}, {rule[one.rule]}</span></span>
        <Word tone={LINE[one.status]}>{says(one)}</Word>
        <span className="ws-pr-two ws-pr-end"><b>{one.status === 'blind' || !(one.cents || one.earned) ? t.nothing : v(one.cents || one.earned)}</b><span>{fill(t.of, { sum: v(one.status === 'taken_back' || !one.net ? one.order.lines.reduce((n, line) => n + Math.round(line.count * line.price), 0) : one.net) })}</span></span>
        <MoreMenu label={`${t.more}, ${one.order.who}`} items={[(one.status === 'due' || one.status === 'holding' || one.status === 'paid') && { id: 'ask', label: t.question, onSelect: () => setAsking(one.order.id) }, { id: 'open', label: t.open, onSelect: () => go('orders', one.order.id) }]} />
      </li>)}</ul> : <p className="ws-pr-soft">{t.noSales}</p>}
      {lines.length > FEW && !all ? <div><Button type="button" variant="outline" onClick={() => setAll(true)}>{fill(t.showAll, { n: lines.length })}</Button></div> : null}
      {owner || asking ? <QuestionForm partner={row.id} order={asking} onDone={() => setAsking(undefined)} /> : null}
    </section>
  )
}

function Links({ row, owner }: { row: PartnerRow; owner: boolean }) {
  const box = useBox(), t = useT(), { currency } = useHouse(), [copied, copy] = useCopied(), [adding, setAdding] = useState(false), all = linkStatsFor(box, row.id)
  return (
    <section className="ws-pr-part">
      <h2>{t.links}{owner ? <Button type="button" size="sm" variant="ghost" onClick={() => setAdding(true)}><Plus aria-hidden="true" />{t.linkNew}</Button> : null}</h2>
      <ul className="ws-pr-rows">{all.map(({ route, taps, orders, sold }) => <li key={route.id}>
        <span className="ws-pr-two"><b>{route.name}</b><span>{fill(t.linkCounts, { taps, orders })}{sold ? `, ${exact(sold, currency)}` : ''}</span></span>
        <Button type="button" variant="ghost" aria-label={fill(t.copyThis, { name: route.name })} onClick={() => copy(route.id, `${location.origin}${routeHref(route.code)}`)}>{copied === route.id ? <Check aria-hidden="true" /> : <ClipboardCopy aria-hidden="true" />}</Button>
      </li>)}</ul>
      <LinkForm partner={row.id} open={adding} onDone={() => setAdding(false)} />
    </section>
  )
}

function Papers({ row, owner }: { row: PartnerRow; owner: boolean }) {
  const box = useBox(), t = useT(), { toast } = useToast(), [writing, setWriting] = useState(false), [tax, setTax] = useState(row.partner.tax?.id ?? ''), { payout } = row.partner, tail = (account?: string) => account?.replace(/\W/g, '').slice(-4) ?? ''
  const deal = useAll('accord').filter((one) => one.row === row.id && one.share !== undefined && one.state !== 'off').sort((a, z) => z.at - a.at)[0]
  return (
    <section className="ws-pr-part">
      <h2>{t.papers}</h2>
      <dl className="ws-pr-facts">
        <div><dt>{t.agreement}</dt><dd>{deal?.signed ? fill(t.aSigned, { day: shortDay(dayKey(deal.signed.at)) }) : deal ? <Word tone="warn">{t.aSent}</Word> : t.aNone}</dd></div>
        {(box.pack?.taxLookup || row.ledger.needTax) && <div><dt>{t.taxNumber}</dt><dd>{writing ? <form onSubmit={(event) => { event.preventDefault(); saveTaxPaper(box, row.id, tax); setWriting(false); toast({ type: 'success', title: t.saved }) }}><Input autoFocus aria-label={t.taxNumber} value={tax} onChange={(event) => setTax(event.target.value)} /><Button type="submit" variant="outline">{t.save}</Button></form> : <>{row.partner.tax?.id ?? (row.ledger.hasTax ? t.done : t.taxNone)}{owner ? <Button type="button" size="sm" variant="ghost" onClick={() => setWriting(true)}>{row.ledger.hasTax ? t.change : t.add}</Button> : null}{row.ledger.needTax && !row.ledger.hasTax ? <small>{t.taxNeed}</small> : null}</>}</dd></div>}
        <div><dt>{t.account}</dt><dd>{payout?.account ? [payout.bank, `•••• ${tail(payout.account)}`].filter(Boolean).join(' ') : t.accountNone}{payout?.pending ? <small>{fill(t.accountNew, { bank: payout.pending.bank ?? payout.pending.how, tail: tail(payout.pending.account) })}{owner ? <Button type="button" size="sm" variant="ghost" onClick={() => { confirmPayoutChange(box, row.id); toast({ type: 'success', title: t.saved }) }}>{t.checked}</Button> : null}</small> : null}</dd></div>
      </dl>
    </section>
  )
}

function People({ row, owner }: { row: PartnerRow; owner: boolean }) {
  const box = useBox(), t = useT(), step = { received: t.stepReceived, talking: t.stepTalking, bought: t.stepBought, closed: t.stepClosed }
  return !row.known.length ? null : (
    <section className="ws-pr-part">
      <h2>{t.people}<span>{row.known.length}</span></h2>
      <ul className="ws-pr-rows">{row.known.map((one) => <li key={one.id}><span className="ws-pr-two"><b>{one.name}</b><span>{[one.need, fill(t.heldUntil, { day: shortDay(dayKey(one.until)) })].filter(Boolean).join(', ')}</span></span>{one.step === 'received' && owner ? <Button type="button" size="sm" variant="outline" onClick={() => moveKnownStep(box, one.id, 'talking')}>{t.begin}</Button> : <Word tone={one.step === 'bought' ? 'ok' : one.step === 'talking' ? 'action' : 'neutral'}>{step[one.step]}</Word>}</li>)}</ul>
    </section>
  )
}

function Asked({ row }: { row: PartnerRow }) {
  const t = useT(), { asked } = row.partner, way = asked?.email ?? asked?.phone
  return (
    <div className="ws-pr-asked">
      <Bust name={row.name} size={112} />
      <div>
        {asked ? <p className="ws-pr-soft">{t.whyThey}, {fill(t.sinceAsked, { day: daySays(dayKey(asked.at)) })}</p> : null}
        {asked?.why ? <blockquote>{asked.why}</blockquote> : null}
        {way ? <p><a href={asked?.email ? `mailto:${way}` : `tel:${way.replace(/[^\d+]/g, '')}`}>{way}</a></p> : null}
        <section className="ws-pr-part"><h2>{t.onYes}</h2><ul className="ws-pr-plain"><li>{t.onYesA}</li><li>{fill(t.onYesB, { rate: formatShare(row.partner.bps / 100) })}</li><li>{t.onYesC}</li></ul></section>
      </div>
    </div>
  )
}

function Whole({ row, owner }: { row: PartnerRow; owner: boolean }) {
  const t = useT(), { currency } = useHouse(), v = (cents: number) => exact(cents, currency), [answering, setAnswering] = useState<string>(), [copied, copy] = useCopied(), { ledger } = row, line = fill(t.nudgeLine, { name: row.name.split(' ')[0]!, code: row.partner.code ?? '' }), odd = { returns: t.oddReturns, address: t.oddAddress, taps: t.oddTaps }
  return (
    <>
      <div className="ws-pr-who"><Bust name={row.name} size={88} /><div><p className="ws-pr-line"><Word tone={STATE[row.state]}>{t[row.state]}</Word><span>{fill(t.since, { day: daySays(dayKey(row.partner.firstAt ?? row.buyer.at)) })}</span></p>{row.partner.code ? <p className="ws-pr-code"><span>{t.theirCode}</span><b>{row.partner.code}</b></p> : null}</div></div>
      <Top figure={v(Math.max(0, ledger.due))} says={ledger.nextPayDay && ledger.due > 0 ? fill(t.owedNow, { day: daySays(ledger.nextPayDay) }) : t.owedPlain} parts={[{ id: 'held', sum: ledger.holding, shown: v(ledger.holding), says: t.pHeldPlain, tone: 'neutral' }, { id: 'asked', sum: ledger.disputed, shown: v(ledger.disputed), says: t.pAsked, tone: 'warn' }, { id: 'paid', sum: ledger.paid, shown: v(ledger.paid), says: t.pPaid, tone: 'ok' }]} line={ledger.due < 0 ? fill(t.runOwed, { sum: v(-ledger.due) }) : undefined}><Next row={row} /></Top>
      {row.openQueries.length ? <ul className="ws-pr-waits">{row.openQueries.map((one) => <li key={one.id}><span className="ws-pr-two"><b>{one.why}</b><span>{fill(t.answerBy, { day: shortDay(one.due) })}</span></span><Button type="button" variant="outline" onClick={() => setAnswering(one.id)}>{t.answer}</Button></li>)}</ul> : null}
      <AnswerForm id={answering} onDone={() => setAnswering(undefined)} />
      <div className="ws-pr-pair">
        <div><Sales row={row} owner={owner} /><People row={row} owner={owner} /></div>
        <div>
          <Links row={row} owner={owner} /><Papers row={row} owner={owner} />
          {row.odds.length ? <section className="ws-pr-part"><h2>{t.odd}</h2><ul className="ws-pr-plain">{row.odds.map((one) => <li key={one.kind}>{fill(odd[one.kind], { n: one.count })}</li>)}</ul></section> : null}
          {row.quietDays !== undefined && row.quietDays >= 60 ? <section className="ws-pr-part"><h2>{t.nudge}</h2><blockquote>{line}</blockquote><div><Button type="button" variant="outline" onClick={() => copy('nudge', line)}>{copied === 'nudge' ? <Check aria-hidden="true" /> : <ClipboardCopy aria-hidden="true" />}{t.copyLine}</Button></div></section> : null}
        </div>
      </div>
    </>
  )
}

/** Their own page as they see it, the size of a phone. */
function Theirs({ row }: { row: PartnerRow }) {
  const box = useBox(), t = useT(), house = useHouse(), one = sentOf(box, row.id); useAll('accord'); if (!one) return null
  const { html } = sentSheet({ house, href: (at) => `#${at}`, origin: location.origin, sends: true, onlyPartner: true }, one)
  return <div className="ws-pr-theirs"><p>{t.theirPageWhy}</p><Shown title={t.theirPage} html={html} className="ws-pr-phone" /></div>
}

export function One({ row, seeing, onClose }: { row: PartnerRow | undefined; /** Their own page, not ours of them. */ seeing: boolean; onClose: () => void }) {
  const box = useBox(), t = useT(), owner = isOwner(useMe()), { toast } = useToast(), [copied, copy] = useCopied(), [open, setOpen] = useState<'no' | 'end' | 'known'>(), [last, setLast] = useState(row), shut = () => setOpen(undefined)
  if (row && row !== last) setLast(row)
  if (!last) return null
  const { id, name, state } = last, next = last.progress.reached ? last.progress.next : undefined, link = last.routes.find((one) => one.id === last.partner.route) ?? last.routes[0], first = name.split(' ')[0]!
  const approve = () => { if (approvePartner(box, id)) toast({ type: 'success', title: fill(t.approved, { name: first }), description: t.approvedLine }) }
  const act = seeing ? <Do icon={<Smartphone aria-hidden="true" />} label={t.sendWay} onClick={() => go('customers', id, 'page')} />
    : state === 'asked' ? (owner ? <><MoreMenu label={t.more} items={[{ id: 'no', label: t.refuse, icon: <X aria-hidden="true" />, onSelect: () => setOpen('no') }]} /><Do icon={<Check aria-hidden="true" />} label={t.approve} onClick={approve} /></> : null)
      : <>
        <MoreMenu label={t.more} items={[{ id: 'see', label: t.seePage, icon: <Eye aria-hidden="true" />, onSelect: () => go('partners', id, 'page') }, state === 'active' && { id: 'known', label: t.knownTitle, icon: <UserPlus aria-hidden="true" />, onSelect: () => setOpen('known') }, owner && state === 'active' && { id: 'pause', label: t.pause, icon: <Pause aria-hidden="true" />, separated: true, onSelect: () => setPartnerState(box, id, 'paused') }, owner && state !== 'active' && { id: 'on', label: t.resume, icon: <Play aria-hidden="true" />, separated: true, onSelect: () => setPartnerState(box, id, 'active') }, owner && state !== 'ended' && { id: 'end', label: t.endPartner, icon: <X aria-hidden="true" />, onSelect: () => setOpen('end') }]} />
        {owner && next ? <Do icon={<Check aria-hidden="true" />} label={fill(t.moveUpTo, { level: next.name })} onClick={() => { setPartnerLevel(box, id, next.id); toast({ type: 'success', title: t.saved }) }} /> : link && state === 'active' ? <Do icon={copied ? <Check aria-hidden="true" /> : <Link2 aria-hidden="true" />} label={copied ? t.copied : t.copyLink} onClick={() => copy('link', `${location.origin}${routeHref(link.code)}`)} /> : null}
      </>
  return (
    <Opened open={!!row} onClose={onClose} title={seeing ? fill(t.theirPage, { name: first }) : name} aside={act} wide>
      <div className="ws-pr">{seeing ? <Theirs row={last} /> : state === 'asked' ? <Asked row={last} /> : <Whole key={id} row={last} owner={owner} />}</div>
      <RefuseForm partner={id} open={open === 'no'} onDone={shut} /><EndForm partner={id} name={first} open={open === 'end'} onDone={shut} /><KnownForm partner={id} open={open === 'known'} onDone={shut} />
    </Opened>
  )
}
