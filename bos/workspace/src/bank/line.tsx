import { RefReason } from './ref-reason.tsx'
// origin: siso build. One line of the bank, large, with what it most likely is under it: yes, no, something else. What is not sure stands
// side by side, one key each. On a phone it is the top card of a pile.
import { useState } from 'react'
import { ArrowLeft, Check, Clock3, Search, Undo2, X } from 'lucide-react'
import { useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, useOne, usePeople } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import { useKeys } from '../base/keys.ts'
import type { Entry } from '../base/model.ts'
import { NotHere } from '../base/nothing.tsx'
import { to, when } from '../base/words.ts'
import { dayWords } from '../fields/values.ts'
import { book, habitWords, isDone, takeBack, type Asked } from './books.ts'
import { Choose } from './choose.tsx'
import type { Act, Guess } from './match.ts'
import { actWords, actsWords, bookedAs, cannotSays, whyWords } from './say.ts'
import { useT } from './said.ts'
import { useSum, useWaiting } from './use-bank.ts'

/** What was just said yes to: it can be taken back, or said for always. */
export interface Last { entry: string; words: string; heap?: string; sign?: string; /** It became a rule, and that is what is taken back first. */ habit?: string }
export const useBook = (onLast?: (last: Last) => void) => {
  const box = useBox(), { lang } = useHouse(), { toast } = useToast()
  return (entry: Entry, acts: Act[], habit?: string): boolean => {
    const said = actsWords(box, acts, lang), stop = book(box, entry, acts, habit ? { habit } : {}), heap = acts.length === 1 && acts[0]!.do === 'heap' ? acts[0]!.heap : undefined
    if (stop) { toast({ type: 'error', title: cannotSays(stop, lang) }); return false }
    onLast?.({ entry: entry.id, words: said, ...(heap && !habit ? { heap, sign: habitWords(entry) } : {}) })
    return true
  }
}

export function Big({ entry }: { entry: Entry }) {
  const box = useBox(), sum = useSum(), accounts = useAll('account')
  return (
    <header className="ws-bank-big">
      <p>{dayWords(entry.on, true)}{accounts.length > 1 ? ` · ${box.one('account', entry.account)?.name ?? ''}` : ''}</p>
      <strong data-way={entry.cents > 0 ? 'in' : 'out'}>{sum.of(entry)}</strong>
      <h2>{entry.who || entry.words}</h2>{entry.who && entry.words && entry.words !== entry.who ? <p>{entry.words}</p> : null}
      <RefReason entry={entry} />
    </header>
  )
}
/** What a guess would write, and why it is thought so. */
function Says({ guess, entry }: { guess: Guess; entry: Entry }) {
  const box = useBox(), { lang } = useHouse(), sum = useSum()
  return <><b>{guess.acts.length === 1 ? actWords(box, guess.acts[0]!, lang) : null}{guess.acts.length > 1 ? <span className="ws-bank-acts">{guess.acts.map((act, n) => <span key={n}><span>{actWords(box, act, lang)}</span><i>{sum.plain(act.cents, entry.account)}</i></span>)}</span> : null}</b><small>{whyWords(guess.why, lang, sum.money(entry.account), sum.money(entry.account) === sum.money())}</small></>
}

/** The line that is on top, until somebody said what it is. */
export function Ask({ asked: { entry, guesses }, left, onBooked, onLater, onBack }: { asked: Asked; left?: number; onBooked: (last: Last) => void; onLater?: () => void; onBack?: () => void }) {
  const t = useT(), yes = useBook(onBooked), [how, setHow] = useState<'guess' | 'ways' | 'choose'>('guess')
  const sure = guesses[0]?.sure, single = !!guesses[0] && (sure || guesses.length === 1), at = !guesses.length || how === 'choose' ? 'choose' : single && how === 'guess' ? 'guess' : 'ways', others = single ? guesses.slice(1, 4) : guesses.slice(0, 3)
  const see = at === 'ways' && !others.length ? 'choose' : at, say = (guess: Guess | undefined, /** A key that is held down says yes to one line, not to all that follow. */ key?: KeyboardEvent) => { if (guess && !key?.repeat) yes(entry, guess.acts, guess.habit) }
  const no = () => setHow(see === 'guess' && others.length ? 'ways' : 'choose'), top = guesses[0]
  useKeys({ ...(see === 'guess' ? { y: (key) => say(top, key), Enter: (key) => say(top, key), n: no, a: () => setHow('choose') } : see === 'ways' ? { ...Object.fromEntries(others.map((one, n) => [String(n + 1), (key: KeyboardEvent) => say(one, key)])), n: () => setHow('choose'), a: () => setHow('choose') } : { Escape: () => setHow('guess') }), ...(onLater ? { l: onLater } : {}), ...(onBack ? { u: onBack } : {}) })
  return (
    <article className="ws-bank-ask" data-see={see} data-pile={left && left > 1 ? (left > 2 ? 2 : 1) : undefined}>
      <Big entry={entry} />
      {see === 'guess' && top ? <section className="ws-bank-guess"><Says guess={top} entry={entry} /></section> : null}
      {see === 'ways' ? <section><h3>{t.which}</h3><div className="ws-bank-ways">{others.map((one, n) => <button key={n} type="button" onClick={() => say(one)}><kbd>{n + 1}</kbd><Says guess={one} entry={entry} /></button>)}</div></section> : null}
      {see === 'choose' ? <Choose entry={entry} onActs={(acts) => yes(entry, acts)} /> : null}
      <footer>
        {see === 'guess' ? <><Do icon={<Check aria-hidden="true" />} label={t.yes} aria-keyshortcuts="Y" onClick={() => say(top)} /><button type="button" className="ws-do" data-quiet="" aria-keyshortcuts="N" onClick={no}><X aria-hidden="true" />{t.no}</button></> : null}
        {see === 'choose' ? (guesses.length ? <button type="button" className="ws-quiet" onClick={() => setHow('guess')}><ArrowLeft aria-hidden="true" />{t.which}</button> : null) : <button type="button" className="ws-quiet" aria-keyshortcuts="A" onClick={() => setHow('choose')}><Search aria-hidden="true" />{see === 'ways' ? t.noneOf : t.another}</button>}
        {onLater ? <button type="button" className="ws-quiet" aria-keyshortcuts="L" onClick={onLater}><Clock3 aria-hidden="true" />{t.later}</button> : null}
      </footer>
    </article>
  )
}

/** One line by its own address: what it was booked as, by whom, and what was taken back. */
export function LinePage({ id }: { id: string }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), entry = useOne('entry', id), people = usePeople(), asked = useWaiting().find((one) => one.entry.id === id), { toast } = useToast()
  if (!entry) return <NotHere bare title={t.goneLine} back={['money', 'bank']} backLabel={t.back} />
  const back = () => { const stop = takeBack(box, id, t.notThis); toast(stop ? { type: 'error', title: cannotSays(stop, lang) } : { title: t.tookBack }) }, did = isDone(box, entry) ? entry.did : undefined, rule = box.one('habit', did?.habit)
  return (
    <div className="ws-bank-one">
      <a data-up="" className="ws-quiet" href={to('money', 'bank', 'lines')}><ArrowLeft aria-hidden="true" />{t.lines}</a>
      {did ? <article className="ws-bank-ask"><Big entry={entry} />
        <section className="ws-bank-guess"><ul className="ws-bank-did">{did.acts.map((act) => { const said = bookedAs(box, act, lang); return <li key={act.id}>{said.to ? <a href={to(...said.to)}>{said.words}</a> : said.words}</li> })}</ul><small>{t.booked}, {people.get(did.by)?.name ?? ''}, {when(did.at)}{rule || did.alone ? ` · ${did.alone ? t.byItself : t.byRule}` : ''}</small></section>
        <footer><button type="button" className="ws-do" data-quiet="" onClick={back}><Undo2 aria-hidden="true" />{t.takeBack}</button></footer></article>
        : asked ? <Ask key={id} asked={asked} onBooked={() => undefined} /> : null}
      {entry.was?.length ? <section className="ws-block"><h2>{t.history}</h2><ul className="ws-lines">{entry.was.map((one) => <li key={one.at}><span>{one.acts.map((act) => bookedAs(box, act, lang).words).join(' + ')}</span><small>{people.get(one.back.by)?.name ?? ''}, {when(one.back.at)}</small></li>)}</ul></section> : null}
    </div>
  )
}
