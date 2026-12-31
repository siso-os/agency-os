// origin: siso build. What was sold here, the last one first: today's from this drawer, and by typing any receipt there is.
import { useDeferredValue, useMemo, useState } from 'react'
import { ArrowLeft, Search } from 'lucide-react'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { useMore } from '../goods/use.ts'
import type { Drawer, Order } from '../base/model.ts'
import { clock, fold, to, when } from '../base/words.ts'
import { returned, sumOf } from '../order-rules/order.ts'
import { tillOf } from '../order-rules/pay.ts'
import { useScanAnywhere } from '@siso-blocks/bos'
import { exact, numbered, useT } from './said.ts'

export function Sales({ drawer }: { drawer?: Drawer }) {
  const box = useBox(), t = useT(), { currency } = useHouse(), orders = useAll('order'), payments = useAll('payment'), [typed, setTyped] = useState(''), said = useDeferredValue(fold(typed.trim()))
  useScanAnywhere(setTyped, { minLength: 4 })
  const shown = useMemo(() => { const words = said.split(/\s+/).filter(Boolean); return orders.filter((one) => one.drawer && one.state === 'over' && (words.length ? words.every((word) => fold(`${one.number} ${one.who} ${one.lines.map((line) => line.words).join(' ')}`).includes(word)) : !drawer || one.drawer === drawer.id)).sort((a, z) => z.at - a.at) }, [orders, drawer, said]), { to: most, end } = useMore<HTMLLIElement>(shown.length, said)
  const pots = useMemo(() => tillOf(box), [box, orders, payments])
  const line = (one: Order, index: number) => { const owes = pots.order(one)?.owes ?? 0, back = returned(one).all; return <li key={one.id} ref={index === most - 1 ? end : undefined}><a href={to('till', 'sale', one.id)}><time>{said || !drawer ? when(one.at) : clock(one.at)}</time><b>{one.number}</b><span>{[one.who, one.lines.map((each) => (each.count === 1 ? each.words : `${numbered(each.count)} ${Number.isInteger(each.count) ? '×' : 'kg'} ${each.words}`)).join(', ')].filter(Boolean).join(' · ')}</span>{owes ? <em data-tone="warn">{t.left} {exact(owes, one.currency)}</em> : back ? <em>{exact(back, one.currency)} {t.cameBack}</em> : null}<strong>{exact(sumOf(one).all, one.currency)}</strong></a></li> }
  // What came back is off the total, and then the words under the list say so. The count of the drawer has both apart. Each money for itself.
  const came = shown.some((one) => returned(one).all > 0), totals = [...new Set(shown.map((one) => one.currency))].map((of) => [of, shown.reduce((n, one) => (one.currency === of ? n + pots.order(one).worth : n), 0)] as const)
  return (
    <div className="ws-sheet"><div className="ws-till-page">
      <a className="ws-quiet" data-up="" href={drawer?.closed ? to('till', 'drawer', drawer.id) : to('till')}><ArrowLeft aria-hidden="true" />{drawer?.closed ? t.drawer : t.toSell}</a>
      <header><h1>{t.sales}</h1><p>{drawer ? `${drawer.till} · ${when(drawer.at)}` : null}</p></header>
      <label className="ws-till-find"><Search aria-hidden="true" /><input type="search" data-scan="" autoComplete="off" aria-label={t.findSale} placeholder={t.findSale} value={typed} onChange={(event) => setTyped(event.target.value)} /></label>
      {shown.length ? <ul className="ws-till-sales">{shown.slice(0, most).map(line)}</ul> : <p className="ws-none">{said ? t.noMatch : t.noSales}</p>}
      {shown.length && !said ? <p className="ws-till-count"><span>{came ? t.totalLess : t.total}</span><strong>{totals.map(([of, n]) => exact(n, of)).join(' + ') || exact(0, currency)}</strong></p> : null}
    </div></div>
  )
}
