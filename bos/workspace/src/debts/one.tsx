// origin: a partner's screen, taken over as code and set on the box. One customer who owes, in the order of a call: how much and how late, how it went,
// what they paid, then the papers it is made of and what happened before. At the foot: call them, and the message that says what they owe and how to pay.
import { useState } from 'react'
import { Ban, Copy, Download, MessageCircle, Phone, Printer, UserRound } from 'lucide-react'
import { Button, DateField, Field, Input, SegmentedControl, buttonVariants, toDateKey, useToast } from '@siso-blocks/bos/ui'
import { CopyText } from '@siso-blocks/bos'
import { Chips, Fold, Line, Lines, MoreMenu, Paper, PaperHead } from '@siso-blocks/bos/desk'
import { ThingFoot } from '../base/thing-foot.tsx'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import { hrefOf } from '../base/links.ts'
import type { Went } from '../base/model.ts'
import { to } from '../base/words.ts'
import { MoneyBox, typedOf } from '../base/money-box.tsx'
import { UnevenNote } from '../buying/door.tsx'
import { standingIn } from '../order-rules/pay.ts'
import { dayKey } from '../fields/values.ts'
import { WENT, cancelPromise, reached, took } from './acts.ts'
import { isOver, type Debtor } from './owed.ts'
import { Late, useReach, wentSays } from './parts.tsx'
import { day, fill, lateSays, shortDay, toDay, typedCents, useMoney, useT, whyNot } from './say.ts'
import { statementSheet } from './statement.ts'
import type { UnevenDebt } from './uneven.ts'
import { dayOfPay } from './way.ts'

/** What somebody can send them: what is owed, paper by paper, and where to pay it. Nothing goes out by itself. */
function useMessage(one: Debtor): string {
  const t = useT(), money = useMoney(), house = useHouse(), account = useAll('account').find((each) => each.currency === one.currency && each.number), numbers = one.pieces.map((each) => each.number).filter(Boolean).join(', ')
  return [fill(t.hello, { name: one.name }), fill(t.helloOwes, { v: money(one.owes, one.currency) }), ...one.pieces.map((each) => `- ${each.number || day(each.on)}: ${money(each.owes, one.currency)}${each.due ? `, ${fill(t.helloDue, { d: day(each.due) })}` : ''}`), ...(numbers ? [account ? fill(t.helloTo, { bank: `${account.name} ${account.number}`, words: numbers }) : fill(t.helloWords, { words: numbers })] : []), fill(t.thanks, { house: house.name })].join('\n')
}

function Contact({ one, went, setWent }: { one: Debtor; went: Went | ''; setWent: (went: Went | '') => void }) {
  const t = useT(), box = useBox(), { toast } = useToast(), { collections } = useHouse()
  const [entry, change] = useState({ note: '', date: '', amount: '' })
  const options = (collections?.outcomes ?? WENT).map(value => ({ label: t[value], value }))
  const promise = went === 'promised', needsAmount = promise || went === 'says'
  const value = entry.amount || typedOf(one.owes, one.currency), cents = typedCents(value, one.currency) ?? 0
  const missing = (needsAmount && !cents) || (promise && !entry.date)
  const hint = went === 'says' ? t.saysWhy : missing ? t.byWhy : ''
  function save() {
    if (!went || missing) return
    reached(box, one, { went, words: entry.note, ...(promise && { by: entry.date }), ...(needsAmount && { cents: Math.min(one.owes, cents) }) })
    toast({ title: t.saved, type: 'success' })
    setWent(''); change({ note: '', date: '', amount: '' })
  }
  const amount = <MoneyBox currency={one.currency} label={promise ? t.byMuch : t.saysMuch} value={value} onValueChange={amount => change({ ...entry, amount })} />
  return <section aria-label={t.went} className="ws-owe-part">
    <h3>{t.went}</h3>
    <Chips options={options} value={went} label={t.went} className="ws-owe-chips" onValueChange={key => setWent(key as Went | '')} />
    {went && <div className="ws-owe-form">
      {promise ? <div className="ws-owe-pair">
        <DateField value={toDay(entry.date)} label={t.byDay} onChange={day => change({ ...entry, date: day ? toDateKey(day) : '' })} />
        {amount}
      </div> : needsAmount && amount}
      <Field label={t.note}>{props => <Input {...props} value={entry.note} onChange={e => change({ ...entry, note: e.target.value })} />}</Field>
      {hint && <p className="ws-owe-hint">{hint}</p>}
      <Button onClick={save} disabled={missing} variant="outline">{t.keep}</Button>
    </div>}
  </section>
}

function Pays({ one }: { one: Debtor }) {
  const { currency, owes, pieces } = one, t = useT(), money = useMoney(), { lang } = useHouse(), { toast } = useToast(), box = useBox()
  const methods = ['transfer', 'cash', 'card'] as const
  const [method, select] = useState<typeof methods[number]>('transfer'), [amount, edit] = useState(''), [error, warn] = useState('')
  const cents = typedCents(amount, currency) ?? 0
  const problem = cents > owes ? fill(t.only, { v: money(owes, currency) }) : error
  function apply() {
    const issue = took(box, pieces, cents, method)
    if (issue) return warn(fill(t.stopped, { why: whyNot(t, issue, lang) }))
    toast({ title: fill(t.recorded, { v: money(cents, currency) }), type: 'success' })
    warn(''); edit('')
  }
  return <Fold says={pieces.length > 1 ? t.paysSays : undefined} title={t.pays}>
    <div className="ws-owe-form">
      <div className="ws-owe-take">
        <MoneyBox currency={currency} value={amount} onValueChange={edit} label={t.amount} />
        <Button onClick={() => edit(typedOf(owes, currency))} variant="outline">{t.allOfIt}</Button>
      </div>
      <SegmentedControl options={methods.map(value => ({ label: t[value], value }))} value={method} label={t.by} onValueChange={key => select(key as typeof method)} />
      {problem && <p role="alert" className="text-crit">{problem}</p>}
      <Button onClick={apply} disabled={!cents || cents > owes} variant="outline">{t.record}</Button>
    </div>
  </Fold>
}
/** Everything that happened, the latest first: calls, promises, and what they paid for the papers that are still open. */
function Past({ one }: { one: Debtor }) {
  const t = useT(), money = useMoney(), people = usePeople(), name = (id: string) => people.get(id ?? '')?.name, line = (...all: (string | undefined | false)[]) => all.filter(Boolean).join(' · ')
  const pays = one.pieces.flatMap(({ pot, number }) => standingIn(pot.entries).map((pay) => ({ at: pay.at, id: pay.id, name: fill(pay.dir === 'in' ? t.hPaid : t.hBack, { v: money(pay.amount, pay.currency) }), hint: line(day(dayOfPay(pay)), t[pay.way], number, name(pay.by)), side: null as string | null, off: false })))
  const calls = one.calls.map((call) => { const word = call.word && call.again, now = one.kept.get(call.id); return { at: call.at, id: call.id, name: word ? fill(t.hPromise, { v: call.owed?.promised ? money(call.owed.promised, call.owed.currency) : '', d: shortDay(call.again!) }).replace(/ {2,}/g, ' ') : wentSays(t, call.owed?.went, call.how), hint: line(day(dayKey(call.at)), name(call.by), call.words, call.off?.why), side: word ? (now === 'waits' ? t.hWaits : now === 'today' ? t.hToday : now === 'grace' ? t.hGrace : now === 'missed' ? t.hMissed : now === 'kept' ? t.hKept : now === 'off' ? t.hOff : null) : null, off: now === 'missed' || now === 'off' } })
  const seen = new Set<string>()
  const chased = one.pieces.flatMap(({ pot }) => pot.bills.flatMap((bill) => (bill.chase?.sent ?? []).flatMap((sent) => {
    if (seen.has(sent.id)) return []
    seen.add(sent.id)
    return [{ at: sent.at, id: `ch_${sent.id}`, name: fill(t.hReminded, { way: sent.way }), hint: line(day(dayKey(sent.at)), bill.number || day(bill.sent), sent.to), side: null as string | null, off: false }]
  })))
  const all = [...pays, ...calls, ...chased].sort((a, z) => z.at - a.at)
  if (!all.length) return null
  return <Fold title={t.history} says={fill(t.historySays, { calls: calls.length + chased.length, pays: pays.length })}><div className="ws-owe-past"><Lines label={t.history}>{all.map((each) => <Line key={each.id} name={each.name} hint={each.hint} value={each.side ? <small data-off={each.off || undefined}>{each.side}</small> : null} />)}</Lines></div></Fold>
}

export function One({ one, uneven = [] }: { one: Debtor; /** Papers of theirs that do not add up. */ uneven?: readonly UnevenDebt[] }) {
  const box = useBox(), t = useT(), money = useMoney(), people = usePeople(), { toast } = useToast(), [went, setWent] = useState<Went | ''>(''), [cancelling, setCancelling] = useState(false), [cancelWhy, setCancelWhy] = useState(''), says = useMessage(one), { ring, write, talk } = useReach(one), v = (cents: number) => money(cents, one.currency), whose = people.get(one.whose ?? '')?.name, over = isOver(one)
  const copy = () => navigator.clipboard?.writeText(says).then(() => { toast({ type: 'success', title: t.copied }); setWent((was) => was || 'sent') }, () => toast({ type: 'error', title: t.noCopy }))
  const chat = write && (talk ? write : `${write}?text=${encodeURIComponent(says)}`)
  const doCancelWord = () => {
    if (!one.word || !cancelWhy.trim()) return
    const stop = cancelPromise(box, one.word.call.id, cancelWhy)
    if (!stop) { toast({ type: 'success', title: t.cancelWordDone }); setCancelling(false); setCancelWhy('') }
  }
  const paper = async (how: 'print' | 'save') => {
    if (uneven.length) { toast({ type: 'error', title: t.uneven }); return }
    const sheet = statementSheet(box, one.id, { currency: one.currency })
    if (!sheet) return
    const here = await import('../print/here.ts')
    if (how === 'save') await here.savePaper(box, sheet)
    else await here.printPaper(box, sheet)
  }
  return (
    <Paper>
      <PaperHead name={v(one.owes)} state={<small className="ws-owe-owing">{t.owing}</small>} facts={[
        <Late key="late" days={one.late} undated={one.pieces.every((piece) => !piece.due)} />, over ? <span key="over" className="text-crit">{fill(t.factOver, { v: v(one.limit!) })}</span> : null,
        one.word ? <span key="word" className={one.word.is === 'missed' ? 'text-crit' : one.word.is === 'waits' ? undefined : 'text-warn'}>{fill(one.word.is === 'missed' ? t.factMissed : one.word.is === 'today' ? t.factToday : t.factWaits, { v: v(one.word.cents), d: shortDay(one.word.on) })}</span> : null,
        whose ? fill(t.factWhose, { v: whose }) : null, one.coming ? <a key="coming" href={to('debts', 'way')}>{fill(t.factComing, { v: v(one.coming) })}</a> : null, one.limit !== undefined && !over ? fill(t.factLimit, { v: v(one.limit), left: v(one.limit - one.owes) }) : null]} />
      <UnevenNote all={uneven} />
      {cancelling && one.word ? (
        <section className="ws-owe-part" aria-label={t.cancelWord}>
          <h3>{t.cancelWord}</h3>
          <div className="ws-owe-form">
            <Field label={t.cancelWordWhy}>{(props) => <Input {...props} value={cancelWhy} onChange={(event) => setCancelWhy(event.target.value)} />}</Field>
            <div className="ws-owe-pair">
              <Button variant="ghost" onClick={() => { setCancelling(false); setCancelWhy('') }}>{t.close}</Button>
              <Button variant="outline" disabled={!cancelWhy.trim()} onClick={doCancelWord}>{t.cancelWord}</Button>
            </div>
          </div>
        </section>
      ) : null}
      <Contact one={one} went={went} setWent={setWent} />
      <div className="ds-folds"><Pays one={one} /><Fold title={t.message}><p className="ws-owe-says">{says}</p></Fold></div>
      <section className="ws-owe-part">
        <h3>{t.invoices} <small>{one.pieces.length}</small></h3>
        <Lines label={t.invoices}>{one.pieces.map((each) => {
          const bill = each.of === 'bill' ? each.pot.bills.find((b) => b.id === each.id) : undefined
          const sentN = bill?.chase?.sent?.length ?? 0
          const note = each.of === 'opening' ? t.openingTag : bill?.chase?.disputed ? t.chaseDisputed : bill?.chase?.off ? t.chaseOff : sentN ? fill(t.chaseCount, { n: sentN }) : ''
          const title = each.of === 'opening' ? <span>{each.number ? <CopyText text={each.number} /> : day(each.on)}</span> : each.number ? <CopyText text={each.number}><a href={to(each.of === 'bill' ? 'money' : 'orders', each.id)}>{each.number}</a></CopyText> : <a href={to(each.of === 'bill' ? 'money' : 'orders', each.id)}>{day(each.on)}</a>
          return <Line key={`${each.id}/${each.part ?? 0}`} name={title} hint={<>{each.due ? fill(t.dates, { d: shortDay(each.on), due: shortDay(each.due) }) : `${shortDay(each.on)} · ${t.noDay}`}{each.late && one.pieces.length > 1 ? ` · ${lateSays(t, each.late).toLowerCase()}` : ''}{note ? ` · ${note}` : ''}</>} value={<b className="tabular-nums">{v(each.owes)}</b>} />
        })}</Lines>
      </section>
      <div className="ds-folds"><Past one={one} /></div>
      <ThingFoot>
        <MoreMenu label={t.more} items={[
          { id: 'print', label: t.printStatement, icon: <Printer aria-hidden="true" />, onSelect: () => void paper('print') },
          { id: 'pdf', label: t.saveStatement, icon: <Download aria-hidden="true" />, onSelect: () => void paper('save') },
          !!one.word && { id: 'cancelWord', label: t.cancelWord, icon: <Ban aria-hidden="true" />, separated: true, onSelect: () => { setCancelling(true); setCancelWhy('') } },
          !!chat && { id: 'chat', label: talk ? t.talk : t.chat, icon: <MessageCircle aria-hidden="true" />, render: <a href={chat} {...(talk ? {} : { target: '_blank', rel: 'noreferrer' })} /> },
          !!one.row && { id: 'row', label: t.profile, icon: <UserRound aria-hidden="true" />, render: <a href={hrefOf(box, { of: 'row', id: one.row.id })} /> },
        ]} />
        {ring ? <a className={buttonVariants({ variant: 'outline' })} href={ring}><Phone aria-hidden="true" />{t.ringNow}</a> : null}
        <Button onClick={() => void copy()}><Copy aria-hidden="true" />{t.copy}</Button>
      </ThingFoot>
    </Paper>
  )
}
