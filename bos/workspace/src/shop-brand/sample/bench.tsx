// origin: siso build. The three sample shops, to look at and to try: `?brand=gallery|loud|neon`. The address after `#/` says which thing is open. What is put into the
// basket and what is won goes to the stand-in beside this (`server.ts`); a house's own shop hands the same parts its own server.
import { lazy, Suspense, useMemo, useRef, useState } from 'react'
import type { Lang } from '../../base/model.ts'
import { minor } from '../../money/sums.ts'
import { BrandShop } from '../brand.tsx'
import type { Front } from '../front.ts'
import type { LookId, Mode } from '../looks.ts'
import { WORDS } from '../words.ts'
import { basketOf, standIn, startOf, type Stand } from './server.ts'
import { MONEY, sampleShop } from './shops.ts'
import { useHashRoute, useKept } from './use.ts'
import { wearLook } from '@siso-blocks/bos'
import '../faces.css'
import '../brand.css'
import '../tell.css'
import '../item.css'
import './bench.css'

const Arrange = lazy(() => import('../arrange.tsx'))
export interface Try { look: LookId; mode?: Mode | undefined; lang: Lang; /** Where the photographs lie. */ media?: string | undefined; age?: number | undefined; /** With the page beside it that turns sections on and orders them. */ edit?: boolean; /** Every section on. */ all?: boolean }
export function Bench({ look, mode, lang, media, age, edit, all }: Try) {
  const made = useMemo(() => sampleShop(look, lang, media), [look, lang, media]), [front, setFront] = useState<Front>(() => ({ ...made.front, ...(mode ? { mode } : {}), ...(age ? { gate: { age, shot: made.front.home[0]!.shot! } } : {}), ...(all ? { home: made.front.home.map((one) => ({ ...one, on: true })) } : {}) }))
  useState(() => wearLook('harbour'))
  const now = useRef(front); now.current = front
  const [stand, read, write] = useKept<Stand>(() => startOf(front, Date.now())), ask = useMemo(() => standIn(() => now.current, read, write), [read, write]), { at, asked } = useHashRoute(), basket = useRef<HTMLDialogElement>(null), { all: lines, sum } = basketOf(stand, made.goods, front), t = WORDS[lang], card = ask.card()
  const item = at.startsWith('/thing/') ? decodeURIComponent(at.slice(7)) : undefined, inside = lines.reduce((many, one) => many + one.many, 0)
  const shop = <><BrandShop {...(item ? { item } : {})} shop={{ front, goods: made.goods, lang, currency: MONEY[lang], inside, to: { home: '#/', good: (one) => `#/thing/${encodeURIComponent(one.id)}`, basket: '#/basket', all: '#range' }, post: { basket: '#/basket' }, add: ask.add, ...(card ? { card } : {}), play: ask.play, visit: ask.visit, swap: ask.swap, letter: async () => true }} />
    <dialog className="br-bench" ref={(one) => { basket.current = one; if (one && at === '/basket' && !one.open) one.showModal(); if (one?.open && at !== '/basket') one.close() }} onClose={() => { if (at === '/basket') asked('#/') }}><h2>{t.bag}</h2>{lines.length ? <ul>{lines.map((one) => <li key={`${one.row} ${one.weeks ?? 0}`}>{one.many} × {one.good.name}{one.good.choices.length > 1 ? `, ${one.choice.name}` : ''} <b>{minor(one.price * one.many, MONEY[lang])}</b></li>)}</ul> : <p>{t.nothing}</p>}<p><b>{minor(sum.total, MONEY[lang])}</b>{sum.off ? <s>{minor(sum.full, MONEY[lang])}</s> : null}</p><button type="button" onClick={() => basket.current?.close()}>{t.close}</button></dialog></>
  return edit ? <Suspense><Arrange front={front} goods={made.goods} lang={lang} change={setFront}>{shop}</Arrange></Suspense> : shop
}
