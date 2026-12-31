import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import decode, { init } from '@jsquash/webp/decode.js'
import { createElement, type ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { CLAY_NAMES, PAPER, SCENERY_NAMES } from '../src/scenery/index.ts'
import { Nothing } from '../workspace/src/base/nothing.tsx'

// Render the family that arrives after the first subscription. The server placeholder is tested separately.
vi.mock('../workspace/src/base/art.tsx', () => import('../src/scenery/index.ts'))

const draw = (props: Omit<ComponentProps<typeof Nothing>, 'title'>) =>
  renderToStaticMarkup(createElement(Nothing, { ...props, title: 'No items' }))

it('shows one masked object for every scene and every explicit subject, including conditional page choices', () => {
  const pictures = Object.keys(PAPER) as (keyof typeof PAPER)[]
  for (const html of [...SCENERY_NAMES.map(scene => draw({ scene })), ...pictures.map(picture => draw({ scene: 'welcome', picture }))]) {
    expect(html.match(/<img /g)).toHaveLength(1)
    expect(html).toContain('class="cl-base"')
    expect(html).toContain('class="cl-paint"')
    expect(html).toContain('loading="lazy"')
    expect(html).toContain('width="184" height="184"')
    expect(CLAY_NAMES).toContain(/data-clay="([^"]+)"/.exec(html)?.[1])
  }
  expect(draw({ scene: 'welcome', picture: 'orders' })).toContain('data-clay="order-bag"')
  expect(draw({ scene: 'welcome', picture: 'orders', spot: 'parcel' })).toContain('data-clay="parcel"')
  expect(draw({ scene: 'payday', dim: true })).not.toContain('cl-paint')
})

it('decodes the actual shapes and tint masks and finds clear corners, open space and visible clay', async () => {
  const wasm = createRequire(import.meta.url).resolve('@jsquash/webp/codec/dec/webp_dec.wasm')
  await init({ wasmBinary: new Uint8Array(readFileSync(wasm)).buffer })
  for (const name of CLAY_NAMES) {
    for (const file of [name + '.webp', name + '-mask.webp']) {
      const bytes = readFileSync(new URL(file, new URL('../src/scenery/clay/', import.meta.url)))
      const { data, width, height } = await decode(new Uint8Array(bytes).buffer)
      const pixels = width * height
      const corners = [0, width - 1, pixels - width, pixels - 1]
      expect(corners.map(i => data[i * 4 + 3]), file).toEqual([0, 0, 0, 0])
      let clear = 0
      for (let i = 3; i < data.length; i += 4) if (data[i] === 0) clear++
      expect(clear, file).toBeGreaterThan(pixels / 10)
      expect(clear, file).toBeLessThan(pixels)
    }
  }
})
