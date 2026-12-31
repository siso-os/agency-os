// Fictional products, suppliers and walk-in sale. No imported records.
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Order, Row, Table } from '../workspace/src/base/model.ts'

export function shop() {
  const stamp = { by: 'me', at: 1 }
  const table: Table = {
    ...stamp, id: 'goods', name: 'Hàng hoá', one: 'Sản phẩm', icon: 'Table2', order: 0, views: [],
    fields: [
      { id: 'name', type: 'text', name: 'Tên' }, { id: 'sku', type: 'text', name: 'Mã hàng' },
      { id: 'price', type: 'money', name: 'Giá bán', currency: 'VND' },
      { id: 'dealer', type: 'money', name: 'Giá đại lý', currency: 'VND' },
      { id: 'n', type: 'number', name: 'Tồn kho' },
    ],
    sell: { code: 'sku', price: 'price', channels: [{ id: 'wholesale', name: 'Giá đại lý', field: 'dealer' }] },
    stock: { field: 'n', moves: [] },
  }
  const row = (id: string, name: string, sku: string, order: number): Row => ({
    ...stamp, id, table: table.id, made: 1, order, values: { name, sku, price: 125000, dealer: 99000, n: 12 },
  })
  const rows = [row('pot', 'Nồi nhỏ', 'NOI-ĐỎ-12;8930000000015', 0), row('big', 'Nồi lớn', 'NOI-ĐỎ-120', 1),
    row('north', 'Xưởng mẫu Bắc', '', 2), row('south', 'Xưởng mẫu Nam', '', 3)]
  const sales: Order = {
    ...stamp, id: 'sale', number: 'HD-TEST-001', currency: 'VND', who: 'Khách lẻ', state: 'over', steps: [],
    lines: [{ id: 'item', stock: 'pot', words: 'Nồi nhỏ', price: 125000, count: 1, tax: '0' }],
  }
  const box = new Box(memorySource(), {
    ...bare({ currency: 'VND', lang: 'vi', sellingPolicy: { manualBuying: true } }),
    table: [table], row: rows, order: [sales],
  })
  for (const seller of ['north', 'south']) {
    const lines = ['Đỏ', 'Xanh'].map((colour, i) => ({ code: 'NX-10-' + i, colour, name: 'Nồi nhỏ', left: 5, price: 81000 }))
    box.put('supply', { ...stamp, id: 'list-' + seller, seller, name: 'Bảng mẫu', way: 'file', currency: 'VND', read: Date.now(), reads: [], changes: [], lines })
    for (const { code } of lines) box.put('pair', { ...stamp, id: seller + code, seller, code,
      steps: [{ ...stamp, id: 'pick', row: 'pot', to: 'held' }] })
  }
  return box
}
