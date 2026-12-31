// origin: a partner's screen, set on the box and drawn in our hand. The accounts this house keeps: which list, another number or name for one of them, one of its own,
// and which of them each cost stands on.
import { useMemo, useState } from 'react'
import { ChevronLeft, Plus } from 'lucide-react'
import { Button, Field, Input, Switch, useToast } from '@siso-blocks/bos/ui'
import { ActionFoot, Drawer, SearchSelect } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse, useOne } from '../base/box.ts'
import { newId, type House } from '../base/model.ts'
import { to } from '../base/words.ts'
import { isOwner } from '../base/line.ts'
import { costsOf } from '../profit/costs.ts'
import { useToday } from '../profit/use.ts'
import { accountsOf, OWN, wrongAccount, type Account, type Sort } from './accounts.ts'
import { useB } from './say.ts'

const SORTED: Sort[] = ['has', 'owes', 'own', 'earns', 'costs']
export function AccountList() {
  const b = useB(), box = useBox(), house = useHouse(), me = useOne('person', box.me), mine = !!me && isOwner(me), kept = useAll('cost'), today = useToday(), said = house.ledger ?? {}, accounts = useMemo(() => accountsOf(box), [box, house]), costs = useMemo(() => costsOf(box).tree(today).flatMap((top) => (top.aside ? [] : top.has.filter((one) => !one.off && !one.id.startsWith('~')))), [box, kept, today]), [open, setOpen] = useState<Account | 'new' | null>(null), put = (part: NonNullable<House['ledger']>) => box.patch('house', 'house', { ledger: { ...said, ...part } })
  // A cost of a large one is not listed twice: `t:people` stands for all that lies in it.
  const options = accounts.all.filter((one) => one.sort === 'costs' && !['goods', 'lost', 'wear'].includes(one.key)).map((one) => ({ value: one.key, label: `${one.no} ${one.name}` })), name = (key: string) => accounts.of(key)
  return <>
    <nav className="ws-profit-up" aria-label={b.toAccounts}><a href={to('profit', 'books')}><ChevronLeft aria-hidden="true" />{b.toAccounts}</a></nav>
    <h2 className="ws-books-h">{b.list}</h2><p className="ws-profit-note">{b.listSays}</p>
    <div className="ws-books-set"><div className="ws-books-quick" role="group" aria-label={b.list}>{(['general', 'vn'] as const).map((id) => <button key={id} type="button" disabled={!mine} aria-pressed={(said.list ?? 'general') === id} onClick={() => { const { list: _list, ...left } = said; box.patch('house', 'house', { ledger: id === 'vn' ? { ...left, list: 'vn' } : left }) }}>{b[id]}</button>)}</div>
      <Switch label={b.taxBackYes} checked={!said.noTaxBack} disabled={!mine} onCheckedChange={(on) => { const { noTaxBack: _no, ...left } = said; box.patch('house', 'house', { ledger: on ? left : { ...left, noTaxBack: true } }) }} /></div>
    {SORTED.map((sort) => <section key={sort} className="ws-books-list" data-list="" aria-label={b[`sort_${sort}`]}><h3>{b[`sort_${sort}`]}</h3><ul>{accounts.all.filter((one) => one.sort === sort).map((one) => <li key={one.key}><button type="button" disabled={!mine} onClick={() => setOpen(one)}><small>{one.no}</small><b>{one.name}</b></button></li>)}</ul>{sort === 'costs' && mine ? <Button variant="outline" size="sm" onClick={() => setOpen('new')}><Plus aria-hidden="true" />{b.ownAccount}</Button> : null}</section>)}
    <section className="ws-books-costs" aria-label={b.costOn}><h3>{b.costOn}</h3><ul>{costs.map((one) => <li key={one.id}><SearchSelect label={one.name} placeholder={`${name(`c:${one.id}`).no} ${name(`c:${one.id}`).name}`} emptyMessage={b.asList} options={options} value={said.costs?.[one.id] ?? null} disabled={!mine} onValueChange={(key) => { const { [one.id]: _was, ...left } = said.costs ?? {}; put({ costs: key ? { ...left, [one.id]: key } : left }) }} /></li>)}</ul></section>
    <Drawer open={!!open} onClose={() => setOpen(null)} title={open === 'new' || !open ? b.ownAccount : open.name} closeLabel={b.close}>{open ? <Edit key={open === 'new' ? 'new' : open.key} one={open === 'new' ? undefined : open} onClose={() => setOpen(null)} /> : null}</Drawer>
  </>
}
function Edit({ one, onClose }: { one: Account | undefined; onClose: () => void }) {
  const b = useB(), box = useBox(), { toast } = useToast(), said = useHouse().ledger ?? {}, [no, setNo] = useState(one?.no ?? ''), [name, setName] = useState(one?.name ?? ''), [key] = useState(() => one?.key ?? `${OWN}${newId()}`), wrong = wrongAccount(accountsOf(box), { key, no, name })
  // Several words may stand on one account of a list: the one it shares its number with is no other.
  const same = one && no.trim() === one.no && wrong === 'twice', stop = same ? undefined : wrong
  return <form className="ws-profit-form" onSubmit={(event) => { event.preventDefault(); if (stop) return; box.patch('house', 'house', { ledger: { ...said, own: { ...said.own, [key]: { no: no.trim(), name: name.trim() } } } }); toast({ type: 'success', title: b.saved }); onClose() }}>
    <Field label={b.number}>{(props) => <Input {...props} value={no} onChange={(event) => setNo(event.target.value)} />}</Field>
    <Field label={b.name}>{(props) => <Input {...props} value={name} onChange={(event) => setName(event.target.value)} />}</Field>
    <ActionFoot stick note={stop && (no || name) ? b[`l_${stop}`] : undefined}>{one?.changed ? <Button type="button" variant="outline" onClick={() => { const { [key]: _was, ...left } = said.own ?? {}, on = Object.fromEntries(Object.entries(said.costs ?? {}).filter(([, to]) => to !== key || !key.startsWith(OWN))); box.patch('house', 'house', { ledger: { ...said, own: left, costs: on } }); onClose() }}>{b.asList}</Button> : null}<Button type="submit" disabled={!!stop}>{b.save}</Button></ActionFoot>
  </form>
}
