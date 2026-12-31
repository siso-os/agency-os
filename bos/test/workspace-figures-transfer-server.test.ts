// The transfer code of one of two unpaid invoices, as the server makes it, and the money that somebody says has arrived on it: both go by that invoice alone
// and leave the other one open. The page, the paper and the bank are `workspace-figures-transfer.test.ts`. No bank and no address in here is real.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { createVietnamCountryPack } from '../workspace/packages/vietnam/country-pack.ts'
import { bare } from '../workspace/src/bare.ts'
import type { Bill, Held, Order } from '../workspace/src/base/model.ts'
import { onBill, tillOf } from '../workspace/src/order-rules/pay.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'

const HALF = 5_000_000, AT = 'http://shop.test', dirs: string[] = [], opened: Served[] = []
afterEach(async () => { for (const os of opened.splice(0)) await os.close(); for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true }) })

const by = { by: 'me', at: 1, currency: 'VND' }
const invoice = (id: string, due: string): Bill => ({ ...by, id, way: 'in', number: `INV-209${id}`, who: 'Quán Mộc', order: 'o', lines: [{ id: `${id}-l`, words: 'Bàn gỗ', count: 1, price: HALF }], tax: '0', sent: '2026-11-20', due, state: 'sent' })
const held = (): Held => {
  const base = bare({ name: 'Tiệm Gốm Nam', currency: 'VND', zone: 'Asia/Ho_Chi_Minh' }, { id: 'me', name: 'Minh' })
  const order: Order = { ...by, id: 'o', number: 'SO-1049', who: 'Quán Mộc', state: 'over', lines: [{ id: 'l', words: 'Bàn gỗ', count: 1, price: 2 * HALF, tax: '0' }], steps: [{ id: 's', to: 'over', by: 'me', at: 1 }] }
  return { ...base, house: [{ ...base.house![0]!, payto: { holder: 'TIEM GOM NAM', number: '0011001234567', bank: 'VCB' } }], order: [order], bill: [invoice('1', '2026-12-05'), invoice('2', '2026-12-20')] }
}

it('the server makes the same code, and an arrival pays that invoice alone', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'transfer-')); dirs.push(dir)
  const os = await serve({ keep: sqliteKeep(dir), first: held, countryPack: createVietnamCountryPack(), who: () => 'me' }); opened.push(os)
  const ask = async (path: string, body: object) => { const back = await os.fetch(new Request(`${AT}/api/pack/transfer-qr/${path}`, { method: 'POST', headers: { origin: AT, 'content-type': 'application/json' }, body: JSON.stringify(body) }), '127.0.0.1'); return { status: back.status, value: (await back.json()) as Record<string, unknown> } }
  expect((await ask('build', { kind: 'invoice', bill: '2' })).value).toMatchObject({ ready: true, amountMinor: HALF, reference: 'INV-2092' })
  expect((await ask('build', { kind: 'receipt', order: 'o' })).value).toMatchObject({ ready: true, amountMinor: 2 * HALF, reference: 'POS SO-1049' })
  expect((await ask('arrive', { kind: 'invoice', bill: '2', bankTxnId: 'FT1', paidAmountMinor: 2 * HALF })).status).toBe(400)
  expect((await ask('arrive', { kind: 'invoice', bill: '2', bankTxnId: 'FT1' })).value).toMatchObject({ duplicate: false, payment: { amount: HALF, bill: '2', order: 'o' } })
  expect(['1', '2'].map((id) => onBill(tillOf(os.box), os.box.one('bill', id)!).left)).toEqual([HALF, 0])
  expect((await ask('arrive', { kind: 'invoice', bill: '2', bankTxnId: 'FT1' })).value).toMatchObject({ duplicate: true })
  // The same number of the bank is not a second transfer, for the other invoice.
  expect((await ask('arrive', { kind: 'invoice', bill: '1', bankTxnId: 'FT1' })).status).toBe(409)
  expect((await ask('build', { kind: 'invoice', bill: '2' })).value).toMatchObject({ ready: false, reason: 'already_paid' })
  expect((await ask('build', { kind: 'invoice', bill: '1' })).value).toMatchObject({ ready: true, amountMinor: HALF })
})
