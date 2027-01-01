import { expect, it, vi } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { bare } from '../workspace/src/bare.ts'
import { missingCountsOf, thingsOf } from '../workspace/src/goods/list.ts'

// Thirty columns on two thousand products: what is missing is counted each time the list is drawn, and on a phone that took two seconds.
it('reads what a column is called once, however many products there are, and still counts right', () => {
  const box = new Box(memorySource(), bare({})), columns = Array.from({ length: 20 }, (_, n) => ({ id: `f${n}`, name: `Thông số ${n}`, type: 'text' as const }))
  const table = box.put('table', { id: 't', name: 'Hàng', one: 'Món', icon: 'Box', order: 1, by: box.me, at: 1, views: [],
    fields: [{ id: 'name', name: 'Tên', type: 'text' }, { id: 'price', name: 'Giá', type: 'money' }, ...columns, { id: 'bar', name: 'Mã vạch', type: 'text' }, { id: 'from', name: 'Xuất xứ', type: 'text' }, { id: 'kept', name: 'Giá vốn bảo hành', type: 'text' }], sell: { price: 'price' } })
  for (let n = 0; n < 200; n++) box.put('row', { id: `r${n}`, table: 't', by: box.me, order: n, at: 1, made: 1, values: { name: `Món ${n}`, price: 1, ...(n % 2 ? { bar: '893' } : {}), ...(n % 4 ? { from: 'Việt Nam' } : {}) } })
  const all = thingsOf(box), folds = vi.spyOn(String.prototype, 'normalize')
  try {
    expect(missingCountsOf(all)).toMatchObject({ barcode: 100, origin: 50, warranty: 0, link: 0 })
    expect(folds.mock.calls.length).toBeLessThan(table.fields.length * 10)
    folds.mockClear(); missingCountsOf(all); expect(folds).not.toHaveBeenCalled()
    // A column with another name is another column: nothing old is remembered about it.
    box.put('table', { ...table, fields: table.fields.map((one) => (one.id === 'kept' ? { ...one, name: 'Bảo hành' } : one.id === 'bar' ? { ...one, name: 'Ghi chú' } : one)) })
    expect(missingCountsOf(thingsOf(box))).toMatchObject({ barcode: 0, warranty: 200 })
  } finally { folds.mockRestore() }
})
