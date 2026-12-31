import { FEED_ACTOR } from './auto.ts'
import { RefReason } from './ref-reason.tsx'
// Statement review. The editor belongs to its entry so switching rows cannot redirect a decision. History in partner.jsonl.
import { useState } from 'react'
import { Check, Flag, Split } from 'lucide-react'
import { Button, Input, SearchInput, SegmentedControl, StateNotice, formatNumber, matches, useToast } from '@siso-blocks/bos/ui'
import { EmptyLine, FilterGroup, FilterMenu } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import { Top, Two } from '../base/list.tsx'
import { ClosedTop } from '../base/reading.tsx'
import { Places } from '../cash/boxes.tsx'
import type { Entry, Odd } from '../base/model.ts'
import { go, to } from '../base/words.ts'
import { dayKey } from '../fields/values.ts'
import { BOOKS, useClosed } from '../roles/sees.ts'
import { book, bookSure, eachOnce, isDone, linesOf, type Asked } from './books.ts'
import { Choose } from './choose.tsx'
import type { Act, Guess } from './match.ts'
import { flagLine, flagOf, withdraw } from './odd.ts'
import { actWords, bookedAs, cannotSays, whyWords } from './say.ts'
import { day, fill, useMoney, useT } from './rec-say.ts'
import { useBalances } from './rec-use.ts'
import { useSum, useWaiting } from './use-bank.ts'
import './bank.css'

const LISTS = ['qAll', 'qOdd', 'qDone'] as const, HINTS = ['qGuess', 'qNone'] as const, MOST = 40, FEW = 3
type List = (typeof LISTS)[number]
type Hint = (typeof HINTS)[number]
interface Item { entry: Entry; guesses: Guess[]; flag?: Odd; done: boolean }
export function Lines() {
  const box = useBox(), t = useT(), closed = useClosed(BOOKS, true), shut = useClosed(['entry'], true), money = useMoney(), { toast } = useToast(), waits = useWaiting(), entries = useAll('entry'), odds = useAll('odd'), accounts = [...useAll('account')].sort((a, z) => a.at - z.at), sums = useBalances(), [account, setAccount] = useState(''), [list, setList] = useState<List>('qAll'), [hint, setHint] = useState<Hint | ''>(''), [asked, setAsked] = useState(''), [most, setMost] = useState(MOST)
  const open = new Map(waits.map((one) => [one.entry.id, one])), ofOne = (one: Entry) => !account || one.account === account, items: Item[] = linesOf(box).filter(ofOne).reverse().map((entry) => { const wait = open.get(entry.id), flag = flagOf(odds, entry.id); return { entry: wait?.entry ?? entry, guesses: wait?.guesses ?? [], done: !wait, ...(flag ? { flag } : {}) } })
  const IS: Record<List | Hint, (one: Item) => boolean> = { qAll: (one) => !one.done, qGuess: (one) => !one.done && !!one.guesses.length && !one.flag, qNone: (one) => !one.done && !one.guesses.length && !one.flag, qOdd: (one) => !one.done && !!one.flag, qDone: (one) => one.done }
  const shown = items.filter((one) => IS[list](one) && (!hint || IS[hint](one)) && matches(asked, one.entry.words, one.entry.who ?? '', one.entry.mark ?? '')), sure = eachOnce(waits.filter((one: Asked) => ofOne(one.entry) && one.guesses[0]?.sure && !flagOf(odds, one.entry.id))), last = items[0]?.entry.on, differ = sums.book === undefined ? 0 : sums.bank - sums.book
  if (shut && !entries.length) return <section className="ws-rec-view"><ClosedTop says={t.onIt} of={shut} /></section>
  if (!entries.length) return <EmptyLine action={<Button variant="outline" size="sm" onClick={() => go('money', 'bank', 'in')}>{t.bring}</Button>}>{t.noBank}</EmptyLine>
  return (
    <section className="ws-rec-view">
      {shut ? <ClosedTop says={t.onIt} of={shut} /> : <Top figure={money(sums.bank)} says={last ? fill(t.upTo, { d: day(last) }) : t.onIt} line={closed ? undefined : sums.book === undefined ? <>{t.noBook}. <a className="ws-rec-link" href={to('cash')}>{t.setBook}</a></> : <>{differ ? `${fill(t.ourBooks, { v: money(sums.book) })} ${fill(t.differs, { lines: money(sums.open), way: money(sums.way) })}.` : t.ourSame} {differ ? <a className="ws-rec-link" href={to('money', 'bank', 'proof')}>{t.seeProof}</a> : null}</>} />}
      <Places bank />
      <div className="dk-tools ws-work-line" role="group" aria-label={t.find}>
        <SearchInput value={asked} onValueChange={setAsked} label={t.lineSearch} placeholder={t.lineSearch} />
        <span className="ws-work-slide"><SegmentedControl label={t.state} value={list} onValueChange={(to) => { setList(to as List); setMost(MOST) }} options={LISTS.map((value) => ({ value, label: `${t[value]} ${formatNumber(items.filter(IS[value]).length)}` }))} /></span>
        <FilterMenu count={[account, hint].filter(Boolean).length} onClear={() => { setAccount(''); setHint('') }}>
          {accounts.length > 1 ? <FilterGroup name={t.account} all={t.all} value={account} onValueChange={setAccount} options={accounts.map((one) => ({ value: one.id, label: one.name }))} /> : null}
          <FilterGroup name={t.paper} all={t.all} value={hint} onValueChange={(to) => setHint(to as Hint | '')} options={HINTS.map((value) => ({ value, label: t[value], count: items.filter(IS[value]).length }))} />
        </FilterMenu>
        <span className="dk-tools-gap max-md:hidden" />
        {sure.length > 1 ? <Button variant="outline" onClick={() => toast({ type: 'success', title: fill(t.sureDone, { n: formatNumber(bookSure(box, undefined, false, sure)) }) })}><Check aria-hidden="true" />{fill(t.sureAll, { n: formatNumber(sure.length) })}</Button> : null}
      </div>
      {!shown.length ? (asked.trim() ? <StateNotice kind="no-results" title={t.noMatch} action={<Button variant="outline" size="sm" onClick={() => setAsked('')}>{t.clear}</Button>} /> : <EmptyLine>{list === 'qAll' ? t.noLines : t.noLinesHere}</EmptyLine>)
        : <div className="ws-rec-lines">
          {shown.slice(0, most).map((one) => <One key={one.entry.id} one={one} />)}
          {shown.length > most ? <div className="ws-rec-rest"><Button variant="outline" size="sm" onClick={() => setMost(most + MOST)}>{fill(t.moreRows, { n: formatNumber(Math.min(MOST, shown.length - most)) })}</Button></div> : null}
        </div>}
    </section>
  )
}
function One({ one }: { one: Item }) {
  const { entry, done, flag, guesses } = one
  const box = useBox(), t = useT(), money = useMoney(), { lang } = useHouse(), sum = useSum(), people = usePeople(), { toast } = useToast()
  const [editor, edit] = useState<'split' | 'flag' | null>(null)
  const account = box.one('account', entry.account), title = entry.who || entry.words
  const date = day(entry.on), detail = title === entry.words ? entry.mark : entry.words
  const posted = done && isDone(box, entry) ? entry.did : undefined
  const approve = (acts: Act[], habit?: string) => {
    const issue = book(box, entry, acts, habit ? { habit } : {})
    toast(issue ? { type: 'error', title: cannotSays(issue, lang) } : { type: 'success', title: t.approved })
  }
  const accept = ({ acts, habit }: Guess) => <Button variant="outline" size="sm" onClick={() => approve(acts, habit)}><Check aria-hidden="true" />{t.accept}</Button>
  function suggestion(guess: Guess, index: number) {
    const reason = whyWords(guess.why, lang, sum.money(entry.account), true)
    const single = guess.acts.length === 1 ? guess.acts[0] : undefined
    return <div className="ws-rec-guess" key={index}>
      <p className="ws-rec-top"><span>{single ? actWords(box, single, lang) : reason}</span></p>
      {guess.acts.length > 1 ? <Pieces entry={entry} acts={guess.acts} /> : <p className="ws-rec-why">{reason}</p>}
      {guesses.length > 1 && accept(guess)}
    </div>
  }
  function decision() {
    if (posted) {
      const { by, at, acts } = posted
      const who = by === FEED_ACTOR ? t.feedActor : people.get(by)?.name ?? ''
      const summary = acts.length <= FEW ? acts.map(act => bookedAs(box, act, lang).words).join(' + ') : fill(t.pieces, { n: formatNumber(acts.length) })
      return <>
        <p className="ws-rec-top"><span className="ws-rec-calm">{t.done}</span><a href={to('money', 'bank', 'line', entry.id)} className="ws-rec-link">{t.openLineShort}</a></p>
        <p className="ws-rec-was">{summary} <small>{fill(t.matchedBy, { who, d: day(dayKey(at)) })}</small></p>
      </>
    }
    const toggle = (kind: 'split' | 'flag') => () => edit(editor === kind ? null : kind)
    const empty = entry.refIssue ? <RefReason entry={entry} /> : <p className="text-muted-foreground">{t.noGuess}</p>
    return <>
      {flag && <p className="text-warn">{flag.why}</p>}
      {guesses.length ? guesses.slice(0, 2).map(suggestion) : empty}
      <div className="ws-rec-tools">
        {guesses.length === 1 && accept(guesses[0]!)}
        <Button onClick={toggle('split')} aria-expanded={editor === 'split'} variant="outline" size="sm"><Split aria-hidden="true" />{t.split}</Button>
        {flag ? <Button onClick={() => withdraw(box, [flag])} variant="ghost" size="sm">{t.unflag}</Button>
          : <Button onClick={toggle('flag')} aria-expanded={editor === 'flag'} variant="ghost" size="sm" title={t.flag} aria-label={t.flag}><Flag aria-hidden="true" /></Button>}
      </div>
    </>
  }
  return <section className="ws-rec-line" aria-label={date + ' ' + entry.words}>
    <div className="ws-rec-stated">
      <Two who={title} top={title} under={[date, account?.name, detail].filter(Boolean).join(' · ')} />
      <b data-in={entry.cents > 0 ? '' : undefined}>{entry.cents < 0 ? '−' : '+'}{money(Math.abs(entry.cents), account?.currency)}</b>
    </div>
    <div className="ws-rec-looks">{decision()}</div>
    {!done && editor === 'split' && <div className="ws-rec-below"><Choose entry={entry} onActs={acts => approve(acts)} /></div>}
    {!done && editor === 'flag' && <FlagEditor entry={entry} close={() => edit(null)} />}
  </section>
}

function FlagEditor({ entry, close }: { entry: Entry; close: () => void }) {
  const [note, change] = useState(''), t = useT(), box = useBox(), { toast } = useToast()
  const valid = note.trim().length > 0
  return <form className="ws-rec-below ws-rec-flag" onSubmit={event => {
    event.preventDefault()
    if (valid) { flagLine(box, entry, note); close(); toast({ title: t.flagged }) }
  }}>
    <label>{t.flagWhy}<Input autoFocus maxLength={500} value={note} onChange={e => change(e.target.value)} /></label>
    <Button onClick={close} type="button" variant="outline">{t.cancel}</Button>
    <Button disabled={!valid} type="submit">{t.save}</Button>
  </form>
}
/** One line that is several of ours: each with what it takes, then what they come to. */
function Pieces({ acts, entry }: { acts: Act[]; entry: Entry }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), sum = useSum(), some = acts.filter((act) => act.do !== 'fee'), fee = acts.find((act) => act.do === 'fee'), shown = some.length > FEW + 1 ? some.slice(0, FEW) : some, rest = some.slice(shown.length)
  return (
    <div className="ws-rec-pieces">
      <ul>{shown.map((act, n) => <li key={n}><span>{actWords(box, act, lang)}</span><span>{sum.signed(act.cents, entry.account)}</span></li>)}
        {rest.length ? <li><span>{fill(t.andMore, { n: formatNumber(rest.length) })}</span><span>{sum.signed(rest.reduce((n, act) => n + act.cents, 0), entry.account)}</span></li> : null}
        {fee ? <li><span>{t.kept}</span><span>{sum.signed(fee.cents, entry.account)}</span></li> : null}</ul>
      <p><span>{t.sum}</span><b>{sum.signed(acts.reduce((n, act) => n + act.cents, 0), entry.account)}</b></p>
    </div>
  )
}
