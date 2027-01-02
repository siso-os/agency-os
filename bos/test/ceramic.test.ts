import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import decode, { init } from '@jsquash/webp/decode.js'
import { expect, it } from 'vitest'
import { ceramic } from '../src/marks/index.ts'

it('has a distinct ceramic icon for every page in the kit and leaves custom pages alone', async () => {
  const { pagePicture } = await ceramic()
  const { pages } = JSON.parse(readFileSync(new URL('../docs/bank.json', import.meta.url), 'utf8')) as { pages: { place: string }[] }
  const urls = pages.map(({ place }) => pagePicture(place))
  for (const { place } of pages) expect(pagePicture(place), place).toContain(place + '-96.webp')
  expect(new Set(urls).size).toBe(pages.length)
  expect(pagePicture('my-own-page')).toBeUndefined()
})

it('keeps the new pictures transparent with a blue glaze that the business can tint', async () => {
  const wasm = createRequire(import.meta.url).resolve('@jsquash/webp/codec/dec/webp_dec.wasm')
  await init({ wasmBinary: new Uint8Array(readFileSync(wasm)).buffer })
  for (const name of ['accounts', 'briefingnews', 'claims', 'client-drive', 'post-views', 'revshare', 'room-automations', 'stores', 'targets', 'training', 'xin']) {
    const bytes = readFileSync(new URL(name + '-96.webp', new URL('../src/marks/ceramic/', import.meta.url)))
    const { data, width, height } = await decode(new Uint8Array(bytes).buffer)
    expect([width, height], name).toEqual([96, 96])
    expect([0, 95, 96 * 95, 96 * 96 - 1].map(n => data[n * 4 + 3]), name).toEqual([0, 0, 0, 0])
    let glaze = 0
    for (let i = 0; i < data.length; i += 4) if (data[i + 3]! > 200 && data[i + 2]! - data[i]! > 40) glaze++
    expect(glaze, name).toBeGreaterThan(300)
  }
})
