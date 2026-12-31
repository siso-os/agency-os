// origin: siso build. What is known of a customer, to read: what they buy most by its picture, where they live, who looks after them, who else is there. What
// nobody wrote down is left out.
import { useMemo, type ReactNode } from 'react'
import { Button } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import { rowName } from '../base/links.ts'
import { Two } from '../base/list.tsx'
import { go, to } from '../base/words.ts'
import { usePictures } from '../orders/things.tsx'
import { empty, say } from '../fields/values.ts'
import { heardWords } from '../till/heard.ts'
import { creditOf } from '../debts/limit.ts'
import { exact, fill, numbered } from '../till/said.ts'
import { likes, nearOf, placesOf, talksOf } from './book.ts'
import { joinedTo } from './join.ts'
import { dayOn } from './parts.tsx'
import { fromWords, useT, wireWords } from './said.ts'
import type { Customer, May } from './use.ts'
import { useAccountWords, useIndex } from './accounts.tsx'
import { faceOf } from './who.ts'

export function About({ one, may }: { one: Customer; may: May }) {
  const box = useBox(), t = useT(), { lang, currency } = useHouse(), people = usePeople(), pictures = usePictures(), { table, row } = one, face = useMemo(() => faceOf(table), [table]), orders = useAll('order'), threads = useAll('thread'); useAll('row')
  const text = (id?: string) => String((id && row.values[id]) ?? '').trim(), liked = likes(orders, row.id, 4), near = nearOf(box, row), places = placesOf(orders, row.id, text(face.address?.id)), talks = talksOf(threads, row.id)
  const first = orders.filter((each) => each.row === row.id && (each.from || each.heard)).sort((a, z) => a.at - z.at)[0], how = first ? [first.from ? fromWords(first.from, lang) : '', first.heard ? heardWords(first.heard, lang) : ''].filter(Boolean).join(' · ') : row.came?.first.source ? heardWords(row.came.first.source, lang) : ''
  const may_ = creditOf(box, one.id, currency), sum = (n: number) => exact(n, currency), limit = may_ ? fill(may_.owes > may_.limit ? t.creditOver : t.creditLeft, { limit: sum(may_.limit), left: sum(may_.limit - may_.owes), over: sum(may_.owes - may_.limit) }) : ''
  const holds = face.person ? [row.values[face.person.id]].flat().map((id) => people.get(String(id))?.name).filter(Boolean).join(', ') : ''
  const accounts = useIndex().accounts.get(one.id), a = useAccountWords()
  const facts: [string, string, ReactNode][] = [
    ['accounts', a.accounts, accounts?.length ? <a href={to('customers', one.id, 'accounts')}>{[...new Set(accounts.map(key => key.kind === 'phone' || key.kind === 'email' ? t[key.kind] : key.kind.split('_')[0]))].join(' · ')}</a> : ''],
    ['looks', t.looks, holds], ['address', face.address?.name ?? t.address, text(face.address?.id)], ...face.rest.filter((field) => !empty(row.values[field.id])).map((field): [string, string, ReactNode] => [`field:${field.id}`, field.name, say(box, table, row, field)]), ['places', t.places, places.join('\n')], ['joined', t.joinedOn, joinedTo(box, row.id).map((each) => `${rowName(box, each.id)}, ${dayOn(each.joined!.at)}`).join('\n')],
    ['people', t.people, near.length ? near.map((each) => <a key={each.id} href={to('tables', each.table, 'row', each.id)}>{rowName(box, each.id)}</a>) : ''],
    ['channels', t.channels, talks.length ? talks.map((each) => <a key={each.id} href={to('inbox', each.id)}>{wireWords(each.wire, lang)}</a>) : ''], ['credit', t.credit, limit], ['how', t.how, how], ['note', t.note, text(face.note?.id)],
  ]
  return <>
    {liked.length ? <section><h2>{t.needs}</h2><ul className="ws-cust-rows">{liked.map((each) => { const picture = pictures(each.stock); return <li key={each.stock ? `stock:${each.stock}` : `words:${each.words.trim().toLowerCase()}`}><Two top={each.words} under={each.count === 1 ? t.piece : fill(t.pieces, { n: numbered(each.count) })} {...(picture === undefined ? {} : { picture })} /></li> })}</ul></section> : null}
    <section><header className="ws-cust-over"><h2>{t.contact}</h2>{may.write ? <Button variant="outline" size="sm" onClick={() => go('customers', one.id, 'profile')}>{t.change}</Button> : null}</header>
      <dl className="ws-cust-facts">{facts.map(([id, name, said]) => (said ? <div key={id}><dt>{name}</dt><dd>{said}</dd></div> : null))}</dl></section>
  </>
}
