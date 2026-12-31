import { createServer } from 'node:http'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { fixtures, pageFor, readHere, stockCard } from '../bin/see-app.mjs'
import { clean, target } from '../bin/see-read.mjs'
import { walk } from '../workspace/src/orders/walk.ts'

it('uses page ids and both menu labels, never a path supplied by the caller', () => {
  expect(pageFor('Đơn hàng', true)).toEqual({ id: 'orders', file: '/bos/workspace/src/orders/walk.ts' })
  expect(pageFor('Till', false).id).toBe('till')
  expect(() => pageFor('../orders', true)).toThrow('Unknown page')
})

it('opens only a visible stock item, with no arbitrary path or writes', () => {
  const held = { row: [{ id: 'chair' }] }
  expect(stockCard('stock', held, 'chair')).toBe('/thing/chair')
  for (const item of ['hidden', '../chair', 'chair?x', 'chair#']) expect(() => stockCard('stock', held, item)).toThrow('visible')
  expect(() => stockCard('stock', undefined, 'chair')).toThrow('visible')
  expect(() => stockCard('orders', held, 'chair')).toThrow('visible')
})

it('plays the page fixtures and names the broken step', () => {
  expect(fixtures(walk).order[0].number).toBe('walk-order')
  expect(() => fixtures({ bad: () => [] })).toThrow('failed at bad')
})

it('resolves text inputs and refuses ambiguous clicks', () => {
  const refs = [{ name: 'Name', ref: '@e1', role: 'button' }, { name: 'Name', ref: '@e2', role: 'textbox' }]
  expect(target(refs, 'name', 'type')).toBe('@e2')
  expect(() => target(refs, 'Name', 'click')).toThrow('@e1, @e2')
  expect(clean('https://example.invalid/in/abc token=abc /letin/abc')).not.toContain('abc')
})

it('takes only the signed-in view, over two local GET requests', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'see-')), path = join(dir, 'cookie')
  writeFileSync(path, 'seat=sample', { mode: 0o600 })
  const requests: string[] = []
  const server = createServer((req, res) => {
    requests.push(req.method + ' ' + req.url)
    res.end(JSON.stringify(req.url === '/api/hello' ? { workspace: 1, who: req.headers.cookie ? 'staff' : null } : { held: { house: [{ me: 'owner' }] } }))
  })
  try {
    await new Promise<void>(done => server.listen(0, '127.0.0.1', done))
    const address = server.address()
    if (!address || typeof address === 'string') throw Error('missing port')
    await expect(readHere({ SEE_PORT: 'example.invalid', SEE_COOKIE_FILE: path })).rejects.toThrow('SEE_PORT')
    const result = await readHere({ SEE_PORT: String(address.port), SEE_COOKIE_FILE: path })
    expect(result.house[0].me).toBe('staff')
    expect(requests).toEqual(['GET /api/hello', 'GET /api/all'])
  } finally {
    server.close()
    rmSync(dir, { recursive: true })
  }
})
