// origin: a partner's list of who is paid how, its rules taken over and drawn in our hand. What each person is paid, from a day on. A new line takes the place of
// the one before it from its day; the ones before stay readable.
import { useState, type ReactNode } from 'react'
import { Button, DateField, Field, Input, SearchInput, SegmentedControl, Select, toDateKey, useToast } from '@siso-blocks/bos/ui'
import { ActionFoot, DataTable, Fold, type DeskColumn } from '@siso-blocks/bos/desk'
import { Plus, X } from 'lucide-react'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { newId, type Person, type Terms } from '../base/model.ts'
import { fold, go } from '../base/words.ts'
import { MoneyBox, typedOf } from '../base/money-box.tsx'
import { typedCents } from '../base/money-say.ts'
import { toDay } from '../debts/say.ts'
import { isOwner, works } from '../base/line.ts'
import { MONEYS } from './abroad.ts'
import { extrasOf, typedFrom } from './extras.ts'
import { Faced } from './parts.tsx'
import { RateOf } from './rate.tsx'
import { openFrom, termsOf, termsOn } from './run.ts'
import { daySays, fill, termsSays, termsWhole, useMoney, useT } from './say.ts'

export function People({ today, open }: { today: string; open: string | null }) {
  const box = useBox(), t = useT(), money = useMoney(), { lang } = useHouse(); useAll('terms')
  const all = useAll('person').filter(works).map((person) => ({ person, now: termsOn(box, person.id, today), next: termsOf(box, person.id).find((one) => one.from > today) })), [text, setText] = useState(''), said = fold(text), missing = all.filter((one) => !one.now && !one.next && !isOwner(one.person)).length
  type Line = (typeof all)[number]
  const rows = all.filter((one) => fold(`${one.person.name} ${one.person.role}`).includes(said)).sort((a, z) => Number(!!a.now || !!a.next || isOwner(a.person)) - Number(!!z.now || !!z.next || isOwner(z.person)))
  const columns: DeskColumn<Line>[] = [
    { id: 'who', header: t.person, value: (one) => one.person.name, cell: (one) => <Faced person={one.person} under={one.person.role || (isOwner(one.person) ? t.owner : '')} /> },
    { id: 'always', header: t.always, priority: 3, value: (one) => one.now?.always?.map((each) => each.words).join(', ') ?? null, cell: (one) => <span className="py-quiet">{one.now ? [...termsWhole(money, one.now, lang).slice(one.now.is === 'sales' ? 0 : 1), ...(one.now.always ?? []).map((each) => `${each.words} ${money(each.cents)}`)].join(', ') : null}</span> },
    { id: 'from', header: t.from, priority: 2, sortable: true, value: (one) => one.now?.from ?? null, cell: (one) => <span className="py-quiet">{one.now ? daySays(one.now.from) : ''}</span> },
    { id: 'how', header: t.how, numeric: true, phone: 'end', value: (one) => one.now?.cents ?? null, cell: (one) => (one.now ? <span className="py-how"><b>{termsSays(t, money, one.now)}</b>{one.next ? <small>{termsSays(t, money, one.next)} {fill(t.starts, { d: daySays(one.next.from) })}</small> : null}</span> : one.next ? <small>{termsSays(t, money, one.next)} {fill(t.starts, { d: daySays(one.next.from) })}</small> : isOwner(one.person) ? <span className="py-quiet">–</span> : <span className="py-none">{t.notYet}</span>) },
  ]
  return <section className="py-view"><div className="dk-tools ws-work-line" role="group" aria-label={t.find}><SearchInput label={t.find} placeholder={t.find} value={text} onValueChange={setText} /><span className="py-quiet">{missing === 1 ? t.missing1 : missing ? fill(t.missing, { n: missing }) : t.allSet}</span></div>
    <DataTable<Line> label={t.people} rows={rows} columns={columns} openIn="who" rowKey={(one) => one.person.id} columnFilters={false} maxHeight="none" pageSize={50} onOpen={(one) => go('pay', 'people', one.person.id)} activeKey={open} empty={{ title: t.nobody }} /></section>
}
/** What one person is paid: written down anew, and what it was before. */
export function TermsOf({ person, today }: { person: Person; today: string }) {
  const box = useBox(), t = useT(), money = useMoney(), { currency, lang } = useHouse(), { toast } = useToast(); useAll('terms'); useAll('payrun')
  const all = termsOf(box, person.id), had = all.at(-1), shut = openFrom(box), first = person.since && person.since > `${today.slice(0, 7)}-01` ? person.since.slice(0, 10) : `${today.slice(0, 7)}-01`, [is, setIs] = useState<Terms['is']>(had?.is ?? 'hour'), [typed, setTyped] = useState(had?.cents ? typedOf(had.cents, currency) : ''), [from, setFrom] = useState(had || !shut || first > shut ? first : shut), [always, setAlways] = useState((had?.always ?? []).map((one) => ({ id: one.id, words: one.words, typed: typedOf(Math.abs(one.cents), currency), less: one.cents < 0 }))), [extra, setExtra] = useState(() => typedFrom(had)), [paidIn, setPaidIn] = useState(had?.in ?? '')
  const more = is === 'hour' ? extrasOf(extra) : {}, put = (part: Partial<typeof extra>) => setExtra({ ...extra, ...part }), number = (key: keyof typeof extra, label: string, hint: string): ReactNode => <Field label={label}>{(props) => <Input {...props} inputMode="decimal" value={extra[key]} placeholder={hint} onChange={(event) => put({ [key]: event.target.value })} />}</Field>
  const cents = is === 'sales' ? 0 : typedCents(typed, currency) ?? 0, ready = (is === 'sales' || cents > 0) && more !== false, own = person.id === box.me && !isOwner(box.one('person', box.me)), change = (id: string, part: Partial<(typeof always)[number]>) => setAlways(always.map((one) => (one.id === id ? { ...one, ...part } : one)))
  const keep = () => {
    if (more === false) return
    const extras = always.flatMap((one) => { const sum = typedCents(one.typed, currency) ?? 0; return one.words.trim() && sum ? [{ id: one.id, words: one.words.trim(), cents: one.less ? -sum : sum }] : [] }), at = Date.now()
    box.together(() => {
      box.put('terms', { id: newId(), who: person.id, from, is, cents, ...more, ...(paidIn ? { in: paidIn } : {}), ...(extras.length ? { always: extras } : {}), by: box.me, at })
      // The rota works out what a week costs with the same figure.
      if (is === 'hour' && from <= today) box.put('wage', { id: person.id, cents, by: box.me, at })
    })
    toast({ type: 'success', title: t.kept }); go('pay', 'people')
  }
  return (
    <div className="py-form">
      {own ? <p className="py-quiet">{t.ownSelf}</p> : <>
        <SegmentedControl label={t.how} value={is} onValueChange={(to) => setIs(to as Terms['is'])} options={(['hour', 'month', 'sales'] as const).map((value) => ({ value, label: t[`is_${value}`] }))} />
        <div className="py-pair">{is === 'sales' ? null : <MoneyBox label={is === 'hour' ? t.perHour : t.perMonth} value={typed} onValueChange={setTyped} currency={currency} />}<DateField label={t.from} value={toDay(from)} onChange={(date) => date && setFrom(toDateKey(date))} /></div>
        {from < shut ? <p className="py-quiet">{t.closed}</p> : null}
        <fieldset><legend>{t.always}</legend>
          {always.map((one) => <div key={one.id} className="py-always"><SegmentedControl label={t.always} value={one.less ? 'less' : 'more'} onValueChange={(to) => change(one.id, { less: to === 'less' })} options={[{ value: 'more', label: '+' }, { value: 'less', label: '−' }]} /><Input aria-label={t.whatFor} value={one.words} placeholder={t.alwaysHint} onChange={(event) => change(one.id, { words: event.target.value })} /><MoneyBox label={t.much} hideLabel value={one.typed} onValueChange={(typed) => change(one.id, { typed })} currency={currency} /><button type="button" className="ws-quiet" aria-label={t.out} title={t.out} onClick={() => setAlways(always.filter((each) => each !== one))}><X aria-hidden="true" /></button></div>)}
          <button type="button" className="ws-quiet" onClick={() => setAlways([...always, { id: newId(), words: '', typed: '', less: false }])}><Plus aria-hidden="true" />{t.addAlways}</button></fieldset>
        <Fold className="py-more" title={is === 'hour' ? t.extras : t.extraIn} open={!!had?.over || !!had?.pause || !!had?.in}><div className="py-extra">
          {is === 'hour' ? <><div className="py-pair">{number('after', t.overAfter, '40')}{number('at', t.overAt, '150')}</div><div className="py-pair">{number('over', t.pauseOver, '6')}{number('takes', t.pauseTakes, '30')}</div><p className="py-quiet">{t.pauseWhy}</p></> : null}
          <Field label={t.payIn}>{(props) => <Select {...props} className="ws-box" value={paidIn} onChange={(event) => setPaidIn(event.target.value)}><option value="">{currency}</option>{[...new Set([...MONEYS, ...(paidIn ? [paidIn] : [])])].filter((one) => one !== currency).map((one) => <option key={one} value={one}>{one}</option>)}</Select>}</Field>
          {paidIn ? <RateOf key={paidIn} currency={paidIn} today={today} /> : null}</div></Fold>
        <ActionFoot stick note={ready ? undefined : more === false ? t.badExtra : t.wantSum}><Button disabled={!ready} onClick={keep}>{t.keep}</Button></ActionFoot>
      </>}
      {all.length ? <section className="py-was"><h3>{t.earlier}</h3><ul>{[...all].reverse().map((one) => <li key={one.id}><span><b>{termsSays(t, money, one)}</b><small>{[fill(one.from > today ? t.starts : t.since, { d: daySays(one.from) }), ...(one.is === 'sales' ? termsWhole(money, one, lang) : termsWhole(money, one, lang).slice(1)), ...(one.always ?? []).map((each) => `${each.words} ${money(each.cents)}`)].join(' · ')}</small></span>{one.from >= shut && !own ? <button type="button" className="ws-quiet" onClick={() => box.drop('terms', one.id)}>{t.takeOut}</button> : null}</li>)}</ul></section> : null}
    </div>
  )
}
