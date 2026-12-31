// Reuse the kit's invented shop. No customer export, login service or payment provider.
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { createVietnamCountryPack } from '../workspace/packages/vietnam/country-pack.ts'
import { newOs } from '../bin/new-os.mjs'
import { bare } from '../workspace/src/bare.ts'
import type { Held, Order } from '../workspace/src/base/model.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve } from '../workspace/src/server/server.ts'
import { answering, onNode, pages } from '../workspace/src/server/start.ts'
import { first, SHOP_NAME } from './journeys/seed.ts'

export function buildShop(root: string) {
  newOs(root, { name: SHOP_NAME, frame: 'side', lang: 'vi', currency: 'VND', zone: 'Asia/Ho_Chi_Minh', noLibrary: true })
  const kitRoot = fileURLToPath(new URL('../..', import.meta.url))
  symlinkSync(join(kitRoot, 'node_modules'), join(root, 'node_modules'), 'dir')
  // Drop the bundler's memory before launching Chrome on the shared runner.
  const vite = join(kitRoot, 'node_modules', 'vite', 'bin', 'vite.js')
  execFileSync(process.execPath, [vite, 'build', '--minify', 'false', '--logLevel', 'error'], {
    cwd: root, env: { ...process.env, RAYON_NUM_THREADS: '1' },
  })
}

function records(vn: boolean): Held {
  const currency = vn ? 'VND' : 'USD'
  // Retain Vietnamese labels and the same bank details in the USD control.
  const data = vn ? first() : bare({ currency, lang: 'vi', frame: 'side' }, { id: 'linh', name: 'Chủ tiệm mẫu', toured: 1 })
  const house = data.house![0]!
  house.payto = { holder: 'SHOP TEST', number: '0011001234567', bank: 'VCB' }
  house.sellingPolicy = { manualBuying: true, editSoldInvoice: true }
  const stamp = { by: 'linh', at: Date.now() }
  const delivery: Order = { ...stamp, id: 'ship', number: 'DH-TEST', state: 'confirmed', currency, who: 'Khách mẫu',
    place: '12 Đường Mẫu, Bình Dương', steps: [{ ...stamp, id: 'ok', to: 'confirmed' }],
    lines: [{ id: 'cup', words: 'Ly mẫu', count: 2, price: 125000, tax: '0' }] }
  data.order = [...data.order ?? [], delivery]
  data.bill = [...data.bill ?? [], { ...stamp, id: 'qr', number: 'HD-QR', who: delivery.who, currency, way: 'in',
    lines: delivery.lines, state: 'sent', tax: '0', sent: '2026-12-27', due: '2027-01-10' }]
  if (!vn) return data
  // Quote just the in-stock item so this sale can be handed over before purchasing.
  data.turn![0]!.words = 'Chào shop, mình muốn đặt 1 Đèn bàn gốm Bát Tràng giao về 45 Lê Văn Sỹ, Quận 3 nhé.'
  const goods = data.table!.find(t => t.id === 'products')!
  goods.fields.push({ id: 'dealer', type: 'money', name: 'Giá đại lý', currency })
  goods.sell!.channels = [{ id: 'wholesale', name: 'Giá đại lý', field: 'dealer' }]
  data.row!.find(r => r.id === 'p-lamp')!.values.dealer = 990000
  data.buy!.push({ ...stamp, id: 'colours', from: 'sup-gom', who: 'Xưởng Gốm Sông Hồng', number: 'PO-TEST', state: 'draft',
    currency, day: data.buy![0]!.day, steps: [{ ...stamp, to: 'draft' }],
    lines: ['Đỏ', 'Xanh'].map((colour, i) => ({ id: 'line' + i, supplierCode: 'NX-10-' + i, colour,
      stock: 'p-lamp', words: 'Đèn bàn gốm Bát Tràng', count: i + 1, price: 720000 })) })
  return data
}

export async function openShop(root: string, vn: boolean) {
  const dir = mkdtempSync(join(tmpdir(), 'vn-shop-'))
  const os = await serve({ keep: sqliteKeep(dir), first: () => records(vn), seal: randomBytes(32).toString('hex'),
    // Offer the same plugin to both businesses. The server decides whether it applies.
    env: () => undefined, countryPack: createVietnamCountryPack() })
  const server = createServer(onNode(answering(os, {}, pages(join(root, 'dist')))))
  const close = async () => {
    server.closeAllConnections()
    await new Promise<void>(done => server.close(() => done()))
    try { await os.close() }
    finally { rmSync(dir, { recursive: true, force: true }) }
  }
  try {
    await new Promise<void>((done, fail) => server.once('error', fail).listen(0, '127.0.0.1', done))
    const url = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/'
    return { os, url, close }
  } catch (error) {
    await close()
    throw error
  }
}
