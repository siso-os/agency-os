// origin: siso build. What is sold out, on the first page, by its pictures.
import { useMemo } from 'react'
import { useNow } from '@siso-blocks/bos'
import { useAll, useBox } from '../base/box.ts'
import { to, words } from '../base/words.ts'
import { Bare, HomeCard, put, shots } from '../home/card.tsx'
import { useHas } from '../modules.tsx'
import { usePictures } from '../orders/things.tsx'
import { dayKey } from '../fields/values.ts'
import { itemsOf } from './shelf.ts'
import { stockOf } from './stock.ts'

const useT = words({ empty: 'sold out', full: 'Nothing is sold out', low: '{n} more run low', rest: 'Everything else is in' }, { empty: 'món hết hàng', full: 'Không món nào hết', low: '{n} món nữa sắp hết', rest: 'Các món khác còn đủ' })
/** The line under the number. "Nothing is sold out" is only true under a nought. */
export const shelfLine = (gone: number, low: number): 'low' | 'rest' | 'full' => (low ? 'low' : gone ? 'rest' : 'full')
export function ShelfCard() {
  const box = useBox(), t = useT(), has = useHas(), today = dayKey(useNow(60_000)), pictures = usePictures(), orders = useAll('order'), rows = useAll('row'), tables = useAll('table')
  const shelf = useMemo(() => tables.filter(stockOf).flatMap((table) => itemsOf(box, table, undefined, today)), [box, rows, orders, tables, today]), gone = shelf.filter((one) => one.stand === 'none'), short = shelf.filter((one) => one.order), low = short.filter((one) => one.stand !== 'none').length
  if (!shelf.length) return null
  return <HomeCard href={has('goods') ? to('goods') : to('tables', tables.find(stockOf)?.id)} icon="Box:warn" hue={78} art={shots([...gone, ...short].map((one) => pictures(one.row.id))) ?? <Bare id={gone.length ? 'emptyShelf' : 'goods'} />} figure={String(gone.length)} says={t.empty} line={put(t[shelfLine(gone.length, low)], low)} />
}
