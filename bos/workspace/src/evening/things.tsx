// origin: siso build. What is shown that evening, in the order it is shown: each with its short code, what it costs tonight, and how many are left to claim.
import { useMemo, useState } from 'react'
import { minorDigits } from '@siso-blocks/bos'
import { Button, Field, Input, formatNumber } from '@siso-blocks/bos/ui'
import { best, DataTable, Drawer, MoreMenu, SearchPick } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Two } from '../base/list.tsx'
import { newId, type Evening, type Shown } from '../base/model.ts'
import { typedCents } from '../base/money-say.ts'
import { usePictures } from '../orders/things.tsx'
import { exact } from '../till/said.ts'
import { useGoods } from '../till/use.ts'
import { codeOf, nextCode } from './read.ts'
import { claimed } from './take.ts'
import { useLiveWords } from './words.ts'

export function Things({ one }: { one: Evening }) {
  const t = useLiveWords(), box = useBox(), { currency } = useHouse(), goods = useGoods(), pictures = usePictures(), orders = useAll('order'), took = useMemo(() => claimed(orders, one.id), [orders, one.id]), [at, setAt] = useState<string>(), byId = useMemo(() => new Map(goods.map((each) => [each.id, each])), [goods]), open = one.state !== 'over'
  const set = (shows: Shown[]) => box.patch('evening', one.id, { shows }), move = (n: number, by: number) => { const all = [...one.shows], [it] = all.splice(n, 1); all.splice(n + by, 0, it!); set(all) }, wanted = new Set(one.said.flatMap((each) => each.got?.map((got) => got.show) ?? []))
  const find = (q: string) => best(q, goods, (each) => ({ label: each.name, codes: each.codes })).slice(0, 20).map((each) => ({ value: each.id, label: each.name, hint: each.codes[0], meta: each.price === undefined ? undefined : exact(each.price, currency) }))
  const rows = one.shows.map((show, n) => ({ ...show, n, thing: byId.get(show.good), name: byId.get(show.good)?.name ?? String(Object.values(box.one('row', show.good)?.values ?? {})[0] ?? '') })), picked = rows.find((each) => each.id === at)
  return (
    <div className="ws-sale-part">
      {open ? <SearchPick label={t.add} hideLabel placeholder={`${t.add}: ${t.find.toLowerCase()}`} find={find} none={() => t.noThing} onPick={(each) => set([...one.shows, { id: newId(), code: nextCode(one.shows.map((show) => show.code)), good: each.value }])} /> : null}
      {rows.length ? <DataTable label={t.things} maxHeight="none" rows={rows} rowKey={(each) => each.id} columnFilters={false} {...(open ? { onOpen: (each: (typeof rows)[number]) => setAt(each.id) } : {})} empty={{ title: t.noThings }} columns={[
        { id: 'thing', header: t.thing, sortable: false, cell: (each) => <Two picture={pictures(each.good) ?? ''} top={each.name} under={each.code} /> },
        { id: 'price', header: t.price, numeric: true, sortable: false, phone: 'end', cell: (each) => { const list = each.thing?.price; return each.price !== undefined && each.price !== list ? <span className="ws-sale-sum"><b>{exact(each.price, currency)}</b>{list === undefined ? null : <small>{t.list} {exact(list, currency)}</small>}</span> : list === undefined ? '–' : exact(list, currency) } },
        { id: 'claims', header: t.claims, numeric: true, sortable: false, cell: (each) => <b>{formatNumber(took.get(each.id) ?? 0)}{each.most ? ` / ${formatNumber(each.most)}` : ''}</b> },
        { id: 'left', header: t.leftOver, numeric: true, sortable: false, priority: 2, cell: (each) => (each.thing?.left === undefined ? '–' : formatNumber(Math.max(0, each.thing.left))) },
        ...(open ? [{ id: 'more', header: <span className="sr-only">{t.change}</span>, width: 56, sortable: false, cell: (each: (typeof rows)[number]) => <span data-row-go><MoreMenu label={`${t.change}: ${each.name}`} items={[...(each.n ? [{ id: 'up', label: t.up, onSelect: () => move(each.n, -1) }] : []), ...(each.n < rows.length - 1 ? [{ id: 'down', label: t.down, onSelect: () => move(each.n, 1) }] : []), { id: 'change', label: t.change, onSelect: () => setAt(each.id) }, ...(wanted.has(each.id) ? [] : [{ id: 'out', label: t.out, onSelect: () => set(one.shows.filter((show) => show.id !== each.id)) }])]} /></span> }] : []),
      ]} /> : <p className="ws-sale-soft">{t.noThings}. {t.planWhy}</p>}
      <Drawer open={!!picked} onClose={() => setAt(undefined)} title={picked?.name ?? ''} closeLabel={t.close}>{picked ? <Change key={picked.id} show={picked} list={picked.thing?.price} currency={currency} others={one.shows.filter((each) => each.id !== picked.id).map((each) => each.code)} fixed={wanted.has(picked.id)} onSave={(next) => { set(one.shows.map((each) => (each.id === picked.id ? next : each))); setAt(undefined) }} /> : null}</Drawer>
    </div>
  )
}
function Change({ show, list, currency, others, fixed, onSave }: { show: Shown; list: number | undefined; currency: string; others: string[]; /** Claimed already: its code stays. */ fixed: boolean; onSave: (next: Shown) => void }) {
  const t = useLiveWords(), [code, setCode] = useState(show.code), [price, setPrice] = useState(show.price === undefined ? '' : String(show.price / 10 ** minorDigits(currency))), [most, setMost] = useState(show.most ? String(show.most) : ''), named = codeOf(code), cents = typedCents(price, currency), many = most.trim() ? Math.trunc(Number(most)) : undefined, badPrice = !!price.trim() && (cents === undefined || !Number.isFinite(cents) || cents <= 0), badMost = many !== undefined && !(many > 0 && many < 100_000), badCode = !named || others.includes(named)
  return (
    <form className="ws-live-form" onSubmit={(event) => { event.preventDefault(); if (badCode || badPrice || badMost) return; onSave({ id: show.id, code: named, good: show.good, ...(price.trim() ? { price: cents! } : {}), ...(many ? { most: many } : {}) }) }}>
      <Field label={t.code} {...(badCode ? { error: t.badCode } : {})}>{(p) => <Input {...p} value={code} disabled={fixed} maxLength={7} onChange={(event) => setCode(event.target.value)} />}</Field>
      <Field label={t.price} {...(list === undefined ? {} : { help: `${t.list} ${exact(list, currency)}` })} {...(badPrice ? { error: t.badPrice } : {})}>{(p) => <Input {...p} inputMode="decimal" value={price} placeholder={t.usual} onChange={(event) => setPrice(event.target.value)} />}</Field>
      <Field label={t.most} {...(badMost ? { error: t.badPrice } : {})}>{(p) => <Input {...p} inputMode="numeric" value={most} onChange={(event) => setMost(event.target.value)} />}</Field>
      <div><Button type="submit">{t.save}</Button></div>
    </form>
  )
}
