// Browser-only harness. The components read and write the same in-memory Vietnamese business.
import { createRoot } from 'react-dom/client'
import { useState, useSyncExternalStore } from 'react'
import { setLocale, ToastProvider } from '@siso-blocks/ui'
import '@siso-blocks/bos/kit.css'
import '../workspace/src/workspace.css'
import '../workspace/src/goods/goods.css'
import '../workspace/src/buying/buying.css'
import '../workspace/src/orders/desk.css'
import '../workspace/src/orders/orders.css'
import '../workspace/src/print/print.css'
import { BoxContext, useOne } from '../workspace/src/base/box.ts'
import { lookupSku } from '../workspace/src/goods/lookup.ts'
import { columnsOf, thingsOf } from '../workspace/src/goods/list.ts'
import { Goods } from '../workspace/src/goods/table.tsx'
import { Goods as QuoteLines } from '../workspace/src/orders/things.tsx'
import { One } from '../workspace/src/orders/one.tsx'
import { planBuyForSale } from '../workspace/src/orders/buy-for-sale.ts'
import { Item, Items } from '../workspace/src/buying/item.tsx'
import { Pages } from '../workspace/src/print/sheet.tsx'
import { shop } from './shop-fixture.ts'

setLocale('vi')
const box = shop()
const table = box.one('table', 'goods')!
const plan = planBuyForSale(box, box.one('person', 'me')!, {
  who: 'Khách lẻ',
  lines: ['NX-10-0', 'NX-10-1'].map(supplierCode => ({ supplierRow: 'north', supplierCode, stock: 'pot', count: 1, sellPrice: 125000 })),
})
if (!plan.ok) throw Error(plan.stop)
const lines = plan.buys[0]!.lines
const columns = columnsOf([table], key => key).filter(c => ['name', 'price', 'channel:wholesale'].includes(c.id))
function subscribePath(changed: () => void) {
  window.addEventListener('hashchange', changed)
  return () => window.removeEventListener('hashchange', changed)
}
function App() {
  const sale = useOne('order', 'sale')!
  const [query, search] = useState('')
  const path = useSyncExternalStore(subscribePath, () => location.hash)
  return <>
    <label>Tra mã hàng<input value={query} onChange={event => search(event.target.value)} /></label>
    <output style={{ display: 'block', overflowWrap: 'anywhere' }}>{JSON.stringify(lookupSku(box, query))}</output>
    <Goods things={thingsOf(box).filter(t => t.id === 'pot')} columns={columns} fixed sort={null}
      onSort={() => {}} onOpen={() => {}} ticked={new Set()} onTick={() => {}} />
    <Items label="Phiếu nhập">{lines.map(line => <Item key={line.id} line={line} />)}</Items>
    <QuoteLines pictures={() => undefined} lines={[{ id: 'a', words: 'Nồi nhỏ', stock: 'pot', sum: '125.000 ₫', under: '× 1' }]} />
    <One order={sale} at={path.endsWith('/return') ? 'return' : undefined} />
    <span data-testid="record">{sale.lines[0]?.price} · {sale.back?.[0]?.why}</span>
    <Pages name="Hoá đơn" urls={new Map()} pages={[{ wide: 300, tall: 36,
      ops: [{ t: 'text', x: 5, y: 20, size: 12, as: 'plain', ink: '#222', text: sale.number }] }]} />
  </>
}
createRoot(document.querySelector('main')!).render(<ToastProvider><BoxContext value={box}><App /></BoxContext></ToastProvider>)
