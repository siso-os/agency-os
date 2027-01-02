import { afterEach, expect, it } from 'vitest'
import { came, edit, open, shutAll } from './workspace-ways-kit.ts'
import { shop } from './shop-fixture.ts'
import { bare } from '../workspace/src/bare.ts'
import { billFor } from '../workspace/src/order-rules/acts.ts'
import { editShot } from '../workspace/src/order-rules/api.ts'

afterEach(shutAll)

it('accepts a pre-issue price change through the server and preserves the original once issued', async () => {
  const data = shop(), original = data.one('order', 'sale')!
  const second = { ...original, id: 'other', number: 'HD-TEST-002' }
  const paper = { ...billFor(data, second), state: 'sent' as const }
  const os = await open(undefined, { first: () => ({
    ...bare({ currency: 'VND', lang: 'vi', sellingPolicy: { manualBuying: true } }),
    table: data.all('table'), row: data.all('row'), order: [original, second], bill: [paper],
  }) })
  const clerk = await came(os, 'me')
  const bare99 = { ...original, lines: [{ ...original.lines[0]!, price: 99000 }] }
  // A finished sale never changes without a line that says who changed what, and why.
  expect(await clerk.put(edit('order', original, bare99))).toMatchObject({ status: 403 })
  const price = { ...bare99, edits: [{ id: 'e1', by: 'me', at: Date.now(), why: 'Sửa giá', was: editShot(original), now: editShot(bare99) }] }
  expect(await clerk.put(edit('order', original, price))).toMatchObject({ status: 200 })
  const saved = os.box.one('order', original.id)!
  expect(saved.lines[0]?.price).toBe(99000)
  const locked = { ...saved, einvoice: 'HDĐT-TEST-11' }
  expect(await clerk.put(edit('order', saved, locked))).toMatchObject({ status: 200 })
  for (const change of [
    edit('order', locked, saved), edit('order', locked, { ...locked, lines: original.lines }),
    edit('order', locked, null), edit('order', second, { ...second, lines: price.lines }),
    edit('bill', paper, { ...paper, who: 'Không có lý do' }),
    edit('bill', paper, null), edit('bill', paper, { ...paper, state: 'draft' }),
  ]) expect((await clerk.put(change)).status).toBeGreaterThanOrEqual(400)
  expect(os.box.one('order', original.id)).toMatchObject(locked)
  expect(os.box.one('bill', paper.id)?.state).toBe('sent')
})

it('keeps picks on the correct lines of an existing order with duplicate SKUs', async () => {
  const data = shop(), sale = data.one('order', 'sale')!
  const lines = ['a', 'b'].map(id => ({ ...sale.lines[0]!, id }))
  const os = await open(undefined, { first: () => ({
    ...bare({ currency: 'VND', lang: 'vi', sellingPolicy: { manualBuying: true }, settings: {
      version: 1, business: { name: 'Cửa hàng mẫu', kind: 'shop', currency: 'VND' },
      packs: { vietnam: true, shop: true }, roles: [], tables: [],
      rules: { buyToSell: [], caps: {}, band: 0, agreedPrices: 'downToCost' },
    } }),
    table: data.all('table'), row: data.all('row'), order: [{ ...sale, lines, state: 'confirmed' }],
    supply: data.all('supply'), pair: data.all('pair'),
  }) })
  const clerk = await came(os, 'me'), url = '/api/modules/orders/buy-for-sale'
  const { offers } = await clerk.say<{ offers: { id: string; colour: string; supplier: string }[] }>('POST', url, { action: 'options', rows: ['pot'] })
  expect(offers).toHaveLength(4)
  const selected = ['Xanh', 'Đỏ'].map((colour, n) => ({
    choice: offers.find(o => o.colour === colour && o.supplier === 'Xưởng mẫu Bắc')!.id,
    line: lines[n]!.id, count: 1, sellPrice: 125000,
  }))
  expect(await clerk.say('POST', url, { action: 'place', orderId: sale.id, lines: selected.reverse() })).toMatchObject({ status: 200 })
  const confirmed = os.box.one('order', sale.id)!
  expect(confirmed.lines).toEqual(lines)
  expect(billFor(os.box, confirmed).lines.map(line => line.words)).toEqual(['Nồi nhỏ · Xanh', 'Nồi nhỏ · Đỏ'])
  expect(os.box.all('buy')[0]?.lines.map(line => line.colour)).toEqual(['Đỏ', 'Xanh'])
})

it('records a hand-picked supplier sale on the customer who was picked, and on nobody who is no customer', async () => {
  const data = shop(), goods = data.all('table')[0]!, people = { ...goods, id: 'people', name: 'Khách', order: 9, fields: [{ id: 'name', name: 'Tên', type: 'text' as const }, { id: 'phone', name: 'SĐT', type: 'phone' as const }], sell: undefined, stock: undefined }
  const lan = { ...data.all('row')[0]!, id: 'lan', table: 'people', values: { name: 'Chị Lan', phone: '0901000001' } }
  const os = await open(undefined, { first: () => ({
    ...bare({ currency: 'VND', lang: 'vi', sellingPolicy: { manualBuying: true }, settings: {
      version: 1, business: { name: 'Cửa hàng mẫu', kind: 'shop', currency: 'VND' }, packs: { vietnam: true, shop: true }, roles: [], tables: [],
      rules: { buyToSell: [], caps: {}, band: 0, agreedPrices: 'downToCost' },
    } }),
    table: [...data.all('table'), people], row: [...data.all('row'), lan], order: [], supply: data.all('supply'), pair: data.all('pair'),
  }) })
  const clerk = await came(os, 'me'), url = '/api/modules/orders/buy-for-sale'
  const pick = async () => ({ choice: (await clerk.say<{ offers: { id: string }[] }>('POST', url, { action: 'options', rows: ['pot'] })).offers[0]!.id, count: 1, sellPrice: 125000 })
  for (const row of ['pot', 'nobody']) expect((await clerk.say('POST', url, { action: 'place', who: 'Chị Lan', row, lines: [await pick()] })).status, row).toBeGreaterThanOrEqual(400)
  expect(os.box.all('order')).toEqual([])
  expect(await clerk.say('POST', url, { action: 'place', who: 'Chị Lan', row: 'lan', lines: [await pick()] })).toMatchObject({ status: 200 })
  expect(os.box.all('order').map((one) => [one.who, one.row])).toEqual([['Chị Lan', 'lan']])
})
