import { mkdtempSync, rmSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { checkGiftFile, CONSENT, MAX_GIFT_FILE } from '../workspace/src/shop/gift.ts'
import { receiveGift } from '../workspace/src/server/shop-gift.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { opens, sees } from '../workspace/src/server/sight.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { xlsxOf } from '../workspace/src/books/xlsx.ts'
import { zipOf } from '../workspace/src/print/zip.ts'
import { shopHeld } from './shop-goods.ts'

const bytes = (text: string) => new TextEncoder().encode(text)
const fields = (changes: Record<string, string> = {}) => {
  const form = new FormData()
  for (const [k, v] of Object.entries({ once: 'quote-input-12345678', version: CONSENT, company: 'Studio', name: 'Buyer', email: 'buyer@example.test',
    phone: '123456789', quantity: '60', model: 'brook-kettle', card: 'logo', contact: 'on', privacy: 'on', ...changes })) form.set(k, v)
  return form
}
it('checks file content, size and permitted file kinds independently', () => {
  const file = (name: string, data: string) => checkGiftFile(name.startsWith('list') ? 'recipients' : 'logo', name, bytes(data), MAX_GIFT_FILE)
  expect(file('list.xlsx', 'text')).toBe('content')
  expect(file('list.xlsx', 'PK\x03\x04any zip')).toBe('content')
  expect(file('list.xls', 'a,b')).toBe('refused')
  expect(file('list.csv', 'a,b\x00')).toBe('content')
  expect(file('list.csv', '姓名,住所')).toBe('text/csv')
  expect(file('list.csv', '')).toBe('size')
  expect(file('logo.svg', '%PDF-1')).toBe('refused')
  expect(file('logo.pdf', '<html>')).toBe('content')
  expect(file('logo.ai', '%!PS')).toBe('application/postscript')
  expect(file('logo.png', '%PDF-1')).toBe('content')
  expect(checkGiftFile('logo', 'logo.png', Uint8Array.of(137,80,78,71,13,10,26,10), 8)).toBe('image/png')
  expect(checkGiftFile('logo', 'logo.pdf', new Uint8Array(MAX_GIFT_FILE + 1), MAX_GIFT_FILE)).toBe('size')
})
it('recognises an actual workbook directory and declines disguised archives and macro workbooks', () => {
  const check = (content: Uint8Array) => checkGiftFile('recipients', 'list.xlsx', content, MAX_GIFT_FILE)
  const book = xlsxOf('Recipients', ['Name', 'Phone'], [], Date.now())
  expect(check(book)).toContain('spreadsheetml')
  expect(check(book.slice(0, -10))).toBe('content')
  expect(check(zipOf([{ name: 'text', bytes: bytes('xl/workbook.xml [Content_Types].xml xl/worksheets/') }], Date.now()))).toBe('content')
  const files = ['xl/workbook.xml', '[Content_Types].xml', 'xl/worksheets/sheet1.xml', 'xl/vbaProject.bin']
  expect(check(zipOf(files.map(name => ({ name, bytes: bytes('content') })), Date.now()))).toBe('content')
})
it('requires company, date, card choice and independent consents, and rejects duplicate fields', async () => {
  for (const key of ['company', 'name', 'phone', 'email', 'quantity', 'version', 'card', 'privacy', 'contact'])
    expect(await receiveGift(fields({ [key]: '' }), 'UTC'), key).toBe('invalid')
  for (const delivery of ['1999-01-01', '2099-02-31']) expect(await receiveGift(fields({ delivery }), 'UTC')).toBe('invalid')
  const dup = fields(); dup.append('company', 'other')
  expect(await receiveGift(dup, 'UTC')).toBe('invalid')
})
describe('a private quote', () => {
  const at = 'http://shop.test', url = at + '/s/quote'
  let os: Served, folder: string
  beforeEach(async () => {
    folder = mkdtempSync('/tmp/shop-gifts-')
    os = await serve({ keep: sqliteKeep(folder), first: shopHeld })
    os.box.patch('site', 'shop', { shop: { ...os.box.one('site', 'shop')!.shop, giftQuotes: true } })
  })
  afterEach(async () => { await os.close(); rmSync(folder, { recursive: true, force: true }) })
  const get = async (query: string) => (await os.fetch(new Request(url + query), '10.0.0.1')).text()
  const post = (body: FormData, origin = at) => os.fetch(new Request(url, { method: 'POST', headers: { origin }, body }), '10.0.0.1')
  it('prefills only a current product and card, and offers a compact form and template', async () => {
    const page = await get('?mau=unknown-slug&thiep=logo')
    expect(page).not.toContain('name="model"')
    expect(page).toMatch(/<option value="logo" selected/)
    expect(await get('?mau=brook-kettle')).toContain('name="model"')
    expect(await get('?campaign=1')).not.toContain('type="file"')
    expect(await get('/recipients.csv')).toContain('Name,Phone')
  })
  it('rejects false files and foreign origins, silently discards bots and respects the owner switch', async () => {
    const bad = fields(); bad.set('recipients', new Blob(['names'], { type: 'application/zip' }), 'list.xlsx')
    expect((await post(bad)).status).toBe(422)
    expect((await post(fields(), 'https://elsewhere.test')).status).toBe(403)
    expect((await post(fields({ extra_ref: 'bot' }))).status).toBe(303)
    os.box.patch('site', 'shop', { shop: {} })
    expect((await post(fields())).status).toBe(404)
    expect(os.box.all('thread')).toHaveLength(0)
    expect(os.box.all('file')).toHaveLength(0)
  })
  it('keeps a retry once with private attachments and makes no order', async () => {
    const form = fields()
    form.set('recipients', new Blob(['name,phone\nprivate,123456789']), 'list.csv')
    form.set('logo', new Blob(['%PDF-1.7'], { type: 'text/html' }), 'logo.pdf')
    const both = await Promise.all([post(form), post(form)])
    expect(both.map(one => one.status)).toEqual([303, 303])
    expect(both[0]!.headers.get('location')).toBe('/s/quote?sent=1')
    form.set('quantity', '90')
    expect((await post(form)).status).toBe(422)
    const box = os.box, thread = box.all('thread')[0]!, turn = box.all('turn')[0]!
    expect(box.all('thread')).toHaveLength(1)
    expect(thread.giftQuote).toMatchObject({ company: 'Studio', quantity: 60, marketing: false, version: CONSENT })
    expect(turn.words).toContain('Brook kettle')
    expect(turn.words).not.toContain('private')
    expect(turn.files).toHaveLength(2)
    expect(box.all('file').map(file => file.type).sort()).toEqual(['application/pdf','text/csv'])
    box.put('person', { ...box.one('person', 'me')!, id: 'guest', access: 'guest' })
    box.put('person', { ...box.one('person', 'me')!, id: 'agent', access: 'member', agent: true, may: { customers: 'alone', money: 'alone' } })
    expect(sees(box, 'agent', 'thread', thread)).toBe(false)
    expect(sees(box, 'agent', 'turn', turn)).toBe(false)
    expect(sees(box, 'guest', 'thread', thread)).toBe(false)
    expect(sees(box, 'guest', 'turn', turn)).toBe(false)
    for (const file of box.all('file')) {
      expect(file.of).toBe('thread/' + thread.id)
      expect(opens(box, 'guest', file.id)).toBe(false)
      expect(opens(box, 'agent', file.id)).toBe(false)
      expect(opens(box, 'me', file.id)).toBe(true)
    }
    expect(box.all('order')).toHaveLength(0)
  })
  it('limits even discarded attempts', async () => {
    for (let i = 0; i < 12; i++) expect((await post(fields({ extra_ref: 'bot' }))).status).toBe(303)
    expect((await post(fields())).status).toBe(429)
  })
})
