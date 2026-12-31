// origin: a partner's screens, set on the box and drawn in our hand. The books: every account with what came to either side, one account line by line, the journal, the
// tax of a period. Every sum opens to its entries, and every entry to its paper.
import { useMemo, useState } from 'react'
import { ArrowRight, BookOpen, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { useBox, useHouse, useOne } from '../base/box.ts'
import { Nothing } from '../base/nothing.tsx'
import { ClosedTop } from '../base/reading.tsx'
import { to } from '../base/words.ts'
import { useMore } from '../goods/use.ts'
import { isOwner } from '../base/line.ts'
import { Big, Pick, Under } from '../profit/parts.tsx'
import { soFar } from '../profit/period.ts'
import { daySays, fill, useSum } from '../profit/say.ts'
import { usePeriod } from '../profit/use.ts'
import { accountsOf, type Account } from './accounts.ts'
import { accountPage, trialOf, type Entry } from './journal.ts'
import { AccountList } from './list.tsx'
import type { Named } from './named.ts'
import { Outs } from './outs.tsx'
import { useB, whatSays, type B } from './say.ts'
import { taxOf, type TaxRow } from './tax.ts'
import { Things } from './owned.tsx'
import { Prepaids } from './prepaid.tsx'
import { useBooksClosed, useEntries, useNamed } from './use.ts'
import { BookViews, BOOKS } from './views.tsx'

/** Each page asks for something else to be done; the button for it stands in the head of the profit. The accounts need the payroll: without it the books open on the tax. */
export function Books({ path: [said, id], form, setForm }: { path: string[]; form: boolean; setForm: (open: boolean) => void }) {
  const house = useHouse(), b = useB(), closed = useBooksClosed(), at = BOOKS.find((one) => one === said) ?? (closed && !said && house.ledger?.on ? 'tax' : 'accounts')
  if (said === 'list') return <AccountList />
  if (said === 'at' && id && !closed) return <OnePage no={id} />
  if (!house.ledger?.on && at !== 'things' && at !== 'prepaid') return <><div className="ws-profit-when"><BookViews at={at} /></div><Begin /></>
  if (closed && at !== 'tax' && at !== 'things' && at !== 'prepaid') return <><div className="ws-profit-when"><BookViews at={at} /></div><ClosedTop says={b.turned} of={closed} /></>
  return at === 'journal' ? <Pages /> : at === 'tax' ? <TaxPage /> : at === 'things' ? <Things form={form} setForm={setForm} /> : at === 'prepaid' ? <Prepaids form={form} setForm={setForm} /> : at === 'out' ? <Outs form={form} setForm={setForm} /> : <Trial />
}
function Begin() {
  const b = useB(), box = useBox(), { toast } = useToast(), me = useOne('person', box.me), mine = !!me && isOwner(me)
  const begin = () => { const house = box.one('house', 'house')!; box.patch('house', 'house', { ledger: { ...house.ledger, on: true } }); toast({ type: 'success', title: b.began }) }
  return <Nothing under scene="reading-room" title={b.start} line={mine ? b.startWhy : `${b.startWhy} ${b.onlyOwner}`}>{mine ? <Button onClick={begin}><BookOpen aria-hidden="true" />{b.begin}</Button> : null}</Nothing>
}
const useSpan = () => { const when = usePeriod(), { one, today } = when, span = useMemo(() => ({ from: one.from, until: soFar(one, today).until }), [one, today]); return { when, span } }

function Trial() {
  const b = useB(), sum = useSum(), box = useBox(), all = useEntries(), { when, span } = useSpan(), trial = useMemo(() => trialOf(box, all, span), [box, all, span]), { sums, off, rows } = trial, much = sum(sums.debit)
  return <>
    <Pick when={when}><BookViews at="accounts" /></Pick>
    {rows.length ? <>
      <section className="ws-profit-big" aria-label={b.turned}><header><h2>{b.turned}</h2><strong style={{ '--n': much.length } as Record<string, number>}>{much}</strong><p>{off || sums.debit !== sums.credit ? <span data-down="">{fill(b.offBy, { v: sum(Math.abs(off || sums.debit - sums.credit)) })}</span> : <span data-plain="">{b.agrees}</span>}</p></header></section>
      <section className="ws-books-list" data-trial="" aria-label={b.accounts}>
        <div aria-hidden="true"><span>{b.account}</span><span>{b.before}</span><span>{b.debit}</span><span>{b.credit}</span><span>{b.after}</span></div>
        <ul>{rows.map((one) => <li key={one.no}><a href={to('profit', 'books', 'at', one.no)}><span className="ws-books-name"><b>{one.name}</b><small>{one.no}</small></span><em>{one.first ? sum(one.first) : '–'}</em><em>{one.debit ? sum(one.debit) : '–'}</em><em>{one.credit ? sum(one.credit) : '–'}</em><strong>{sum(one.last)}</strong></a></li>)}</ul>
      </section>
    </> : <Nothing under scene="reading-room" title={b.noTrial} line={b.noTrialWhy} />}
  </>
}
const about = (b: B, named: Named) => [whatSays(b, named.what), named.name].filter(Boolean).join(' ')
/** Money lies on the left of an account, what came in and what is owed on the right: a page shows each as an amount. */
const turnOf = (account: Account | undefined) => (account && (account.sort === 'has' || account.sort === 'costs') && account.key !== 'worn' ? 1 : -1)

function OnePage({ no }: { no: string }) {
  const b = useB(), sum = useSum(), box = useBox(), all = useEntries(), named = useNamed(), { when, span } = useSpan(), page = useMemo(() => accountPage(box, all, no, span), [box, all, no, span]), { account, rows } = page, turn = turnOf(account), list = useMemo(() => [...rows].reverse(), [rows]), { to: most, end } = useMore<HTMLLIElement>(list.length, `${no} ${span.from}`)
  return <>
    <nav className="ws-profit-up" aria-label={b.toAccounts}><a href={to('profit', 'books')}><ChevronLeft aria-hidden="true" />{b.toAccounts}</a></nav>
    <Pick when={when} />
    <Big name={[no, account?.name].filter(Boolean).join(' ')} cents={page.last * turn} was={0} when={when} line={`${fill(b.wasThere, { d: daySays(span.from) })}: ${sum(page.first * turn)}`} />
    {list.length ? <section className="ws-books-list" data-page="" aria-label={b.entries}>
      <div aria-hidden="true"><span>{b.h_paper}</span><span>{b.debit}</span><span>{b.credit}</span><span>{b.after}</span></div>
      <ul>{list.slice(0, most).map(({ entry, cents, left, others }, n) => { const on = named(entry.paper), inside = <><span className="ws-books-name"><b>{about(b, on)}</b><small>{[daySays(entry.day), on.who, others.map((one) => one.name).join(', ')].filter(Boolean).join(' · ')}</small></span><em>{cents > 0 ? sum(cents) : ''}</em><em>{cents < 0 ? sum(-cents) : ''}</em><strong>{sum(left * turn)}</strong></>; return <li key={`${entry.paper} ${entry.no ?? n}`} ref={n === most - 1 && most < list.length ? end : undefined}>{on.path ? <a href={to(...on.path)}>{inside}</a> : <div>{inside}</div>}</li> })}</ul>
    </section> : <Nothing under scene="finding-nothing" title={b.noEntries} />}
  </>
}

function Pages() {
  const b = useB(), sum = useSum(), box = useBox(), all = useEntries(), named = useNamed(), { when, span } = useSpan(), accounts = useMemo(() => accountsOf(box), [box, all]), list = useMemo(() => all.filter((one) => one.day >= span.from && one.day <= span.until).reverse(), [all, span]), night = list.filter((one) => !one.no).length, { to: most, end } = useMore<HTMLLIElement>(list.length, span.from), [open, setOpen] = useState('')
  const much = (one: Entry) => one.lines.reduce((n, [, cents]) => n + Math.max(0, cents), 0), names = (one: Entry, turn: 1 | -1) => [...new Set(one.lines.filter(([, cents]) => cents * turn > 0).map(([key]) => accounts.of(key).name))].join(', ')
  return <>
    <Pick when={when}><BookViews at="journal" /></Pick>
    {list.length ? <section className="ws-books-list" data-journal="" aria-label={b.journal}>
      <div aria-hidden="true"><span>{b.entries}{night ? ` · ${fill(b.manyNight, { n: night })}` : ''}</span><span>{b.amount}</span></div>
      <ul>{list.slice(0, most).map((one, n) => { const id = `${one.paper} ${one.no ?? ''}`, on = named(one.paper), shown = open === id; return <li key={id} ref={n === most - 1 && most < list.length ? end : undefined}>
        <button type="button" aria-expanded={shown} onClick={() => setOpen(shown ? '' : id)}><span className="ws-books-name"><b>{about(b, on)}{one.own ? <small>{fill(b.forDay, { d: daySays(one.own) })}</small> : null}</b><small>{daySays(one.day)} · {names(one, 1)}<ArrowRight aria-hidden="true" />{names(one, -1)}</small></span><strong>{sum(much(one))}</strong><ChevronDown aria-hidden="true" /></button>
        {shown ? <div className="ws-books-lines"><dl>{one.lines.map(([key, cents]) => { const to_ = accounts.of(key); return <div key={key}><dt><a href={to('profit', 'books', 'at', to_.no)}>{to_.no} {to_.name}</a></dt><dd>{cents > 0 ? sum(cents) : ''}</dd><dd>{cents < 0 ? sum(-cents) : ''}</dd></div> })}</dl><p><small>{one.no ?? b.tonight}</small>{on.path ? <a href={to(...on.path)}>{b.open}<ChevronRight aria-hidden="true" /></a> : null}</p></div> : null}
      </li> })}</ul>
    </section> : <Nothing under scene="reading-room" title={b.noTrial} line={b.noTrialWhy} />}
  </>
}

function TaxPage() {
  const b = useB(), sum = useSum(), box = useBox(), all = useEntries(), { when, span } = useSpan(), tax = useMemo(() => taxOf(box, all, span), [box, all, span]), some = tax.sold.length + tax.bought.length + tax.settled.length
  return <>
    <Pick when={when}><BookViews at="tax" /></Pick>
    {some ? <>
      <Big name={tax.left < 0 ? b.taxBack : b.taxOwed} cents={Math.abs(tax.left)} was={0} when={when} line={b.notFiled} />
      <Under all={[{ id: 'took', name: b.took, value: sum(tax.took) }, { id: 'paid', name: b.paid, value: sum(tax.paid) }, ...(tax.sent ? [{ id: 'sent', name: b.sent, value: sum(tax.sent) }] : [])]} />
      {tax.bare ? <p className="ws-books-warn"><b>{tax.bare === 1 ? b.bareOne : fill(b.bare, { n: tax.bare })}</b> {b.bareWhy}</p> : null}
      <Taxed name={b.boughtTax} rows={tax.bought} at={`b ${span.from}`} /><Taxed name={b.soldTax} rows={tax.sold} at={`s ${span.from}`} /><Taxed name={b.settled} rows={tax.settled} at={`p ${span.from}`} />
    </> : <Nothing under scene="reading-room" title={b.noTax} line={b.noTaxWhy} />}
  </>
}
/** Those that lack a number come first. */
function Taxed({ name, rows, at }: { name: string; rows: TaxRow[]; at: string }) {
  const b = useB(), sum = useSum(), named = useNamed(), list = useMemo(() => [...rows].reverse().sort((a, z) => Number(!!z.bare) - Number(!!a.bare)), [rows]), { to: most, end } = useMore<HTMLLIElement>(list.length, at)
  return list.length ? <section className="ws-books-list" data-tax="" aria-label={name}>
    <div aria-hidden="true"><span>{name}</span><span>{sum(rows.reduce((n, one) => n + one.tax, 0))}</span></div>
    <ul>{list.slice(0, most).map((one, n) => { const on = named(one.paper); return <li key={one.paper} ref={n === most - 1 && most < list.length ? end : undefined}><a href={to(...(on.path ?? ['profit', 'books', 'tax']))}><span className="ws-books-name"><b>{on.who || about(b, on)}</b><small>{one.bare ? <mark>{b.noNumber}</mark> : null}{[daySays(one.day), on.who ? about(b, on) : '', one.net ? fill(b.of, { v: sum(one.net) }) : ''].filter(Boolean).join(' · ')}</small></span><strong>{sum(one.tax)}</strong></a></li> })}</ul>
  </section> : null
}
