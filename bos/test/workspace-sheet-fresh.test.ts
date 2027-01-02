// How long a supplier's list counts: a sheet that is read every day a day and a half, a file one day, and never longer than somebody said.
import { expect, it } from 'vitest'
import { availability, defaults } from '../workspace/src/shop/availability.ts'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, Row } from '../workspace/src/base/model.ts'
import { pairId } from '../workspace/src/supply/pairs.ts'
import { offersIn, supplierStockIndex } from '../workspace/src/supply/theirs.ts'

const HOUR = 3_600_000, NOW = Date.UTC(2027, 0, 1, 5), base = { by: 'own', at: 1 }
/** One product that only this supplier has, by a list read so many hours ago. What a buyer, a seller and the web shop each hear of it. */
function heard(way: 'link' | 'file', hours: number, days?: number) {
  const row = { id: 'p', table: 'goods', order: 1, made: 1, ...base, values: { name: 'Đèn mẫu' } } as unknown as Row, one = bare({ name: 'Cửa hàng mẫu', currency: 'VND', lang: 'vi' }, { id: 'own', name: 'Chủ' })
  const box = new Box(memorySource(), { ...one, house: [{ ...one.house![0]!, sellsTheirs: true }], row: [row],
    supply: [{ id: 'l', name: 'Bảng', seller: 's', way, currency: 'VND', read: NOW - hours * HOUR, ...(days === undefined ? {} : { days }), lines: [{ code: 'c', name: 'Đèn', left: 9, price: 100 }], reads: [], changes: [], ...base }],
    pair: [{ id: pairId('s', 'c'), seller: 's', code: 'c', steps: [{ id: 'x', to: 'held', row: 'p', ...base }], ...base }] } as unknown as Held)
  const offers = offersIn(box, NOW), picked: string[] = []; offersIn(box, NOW, (line) => picked.push(line.code))
  return [offers.has('p'), supplierStockIndex(box, NOW).stocks.get('p')!.available, picked.length === 1, availability(box, offers, { ...defaults, buffer: 0 }, NOW)(row, 0, '').source === 'supplier']
}
const YES = [true, true, true, true], NO = [false, false, false, false]

it('a sheet counts for 36 hours, everywhere the same', () => { expect([heard('link', 1), heard('link', 30), heard('link', 36)]).toEqual([YES, YES, YES]); expect(heard('link', 36.01)).toEqual(NO) })
it('a file counts for a day', () => { expect(heard('file', 24)).toEqual(YES); expect(heard('file', 24.01)).toEqual(NO) })
it('a shorter time that somebody said is kept, a longer one adds nothing', () => { expect([heard('link', 24, 1), heard('link', 30, 1), heard('link', 30, 7), heard('link', 37, 7), heard('file', 30, 7)]).toEqual([YES, NO, YES, NO, NO]) })
