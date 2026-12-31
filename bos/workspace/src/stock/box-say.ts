// origin: siso build. The words of a thing that comes by the box, one way wherever it is bought or sold.
import { formatNumber } from '@siso-blocks/ui'
import { words } from '../base/words.ts'
import { boxesIn, type Boxed } from './boxes.ts'

export const useBoxT = words(
  { box: '1 box of {k}', boxes: '{n} boxes of {k}', piece: 'Piece', of: 'Box of {k}', how: 'How {n} is counted', price: 'Price of a box', split: 'A box at that price does not divide by {k}. Type the price of one.' },
  { box: '1 thùng {k} cái', boxes: '{n} thùng, mỗi thùng {k}', piece: 'Cái', of: 'Thùng {k}', how: 'Cách đếm {n}', price: 'Giá một thùng', split: 'Giá thùng không chia hết cho {k}. Hãy nhập giá một cái.' },
)
export type BoxT = ReturnType<typeof useBoxT>
/** "2 boxes of 12", where it stands on whole boxes; else nothing. */
export function inBoxes(t: Pick<BoxT, 'box' | 'boxes'>, line: Boxed): string {
  const n = boxesIn(line); return n === undefined ? '' : (n === 1 ? t.box : t.boxes).replace('{n}', formatNumber(n)).replace('{k}', formatNumber(line.by!))
}
