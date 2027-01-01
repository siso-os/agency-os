// @vitest-environment jsdom
// origin: siso build. Every place that shows or asks for a product's long text, on a page that got its products without them.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { createElement as h, Suspense, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { ToastProvider } from '@siso-blocks/ui'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { modulesFor } from '../workspace/src/all.tsx'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { anyFar, near, textsOf, waitFor } from '../workspace/src/base/far.ts'
import type { Held, Row, Table } from '../workspace/src/base/model.ts'
import { setLocale } from '@siso-blocks/ui'
import { Row as ChatLine } from '../workspace/src/chatorder/chatorder.tsx'
import { findAll } from '../workspace/src/finds.tsx'
import Products from '../workspace/src/goods/goods.tsx'
import { thingsOf } from '../workspace/src/goods/list.ts'
import { PAGE_NAMES } from '../workspace/src/goods/pages.ts'
import ThingPage from '../workspace/src/goods/thing.tsx'
import { Tiles } from '../workspace/src/goods/tiles.tsx'
import { goodOf } from '../workspace/src/till/goods.ts'

const SRC = join(import.meta.dirname, '../workspace/src')
const TEXT = `${'A kettle for a slow morning. '.repeat(12)}Made by wolframite hands.`
const table = { id: 'goods', name: 'Goods', one: 'Product', icon: 'Table2', order: 1, by: 'ann', at: 1, views: [], sell: { price: 'price', words: 'words' },
  fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'price', name: 'Price', type: 'money' }, { id: 'words', name: 'Description', type: 'long' }] } as unknown as Table
const row = (id: string, words?: string): Row => ({ id, table: 'goods', order: 1, by: 'ann', at: 1, made: 1, values: { name: `Kettle ${id}`, price: 5, ...(words ? { words } : {}) } })
const full = [row('a', TEXT), row('b', TEXT), row('c')]
let root: Root | undefined, host: HTMLElement, cut: boolean
beforeEach(() => { setLocale('en'); cut = false; host = document.body.appendChild(document.createElement('div')) })
afterEach(() => { root?.unmount(); root = undefined; host.remove(); vi.restoreAllMocks() })

function phone() {
  const held: Held = { ...bare({ name: 'Shop', currency: 'GBP' }, { id: 'ann', name: 'Ann' }), table: [table], row: full.map((one) => near(table, one)) }
  const texts = vi.fn(async (ids: readonly string[]) => { if (cut) throw new Error('No line'); return Object.fromEntries(ids.map((id) => [id, textsOf(table, full.find((one) => one.id === id)!)])) })
  return { box: new Box({ ...memorySource(), texts }, held), texts }
}
const draw = (box: Box, page: ReactNode) => { root = createRoot(host); root.render(h(ToastProvider, null, h(BoxContext, { value: box }, h(Suspense, { fallback: 'waits' }, page)))) }
const shows = (words: string) => vi.waitFor(() => expect(host.textContent).toContain(words))
const press = (name: string) => { const one = [...host.querySelectorAll('button')].find((each) => each.textContent?.trim() === name || each.getAttribute('aria-label') === name); if (!one) throw new Error(`No ${name} in: ${host.textContent}`); one.click() }

it('lets only these pages go without the texts: a page that is new waits until somebody has looked at it', () => {
  expect(modulesFor('en').filter((one) => one.farTexts).map((one) => one.id).sort()).toEqual(['goods', 'home', 'orders', 'till'])
})
it('knows every file that reads the description column', () => {
  const files = (at: string): string[] => readdirSync(join(SRC, at), { withFileTypes: true }).flatMap((one) => (one.isDirectory() ? files(join(at, one.name)) : /\.tsx?$/.test(one.name) && !one.name.includes('.test.') ? [join(at, one.name)] : []))
  // On the server, where the product is whole: hands, moving, shop. On a page that waits for all of them: found, goods-stalls, goods-way, marketing, tables, and the pages of goods but these:
  // list, ready, tiles, thing, send and suggest, with chatorder, are tested below or in `workspace-far-texts.test.ts`.
  expect(files('').filter((one) => /\bsell(\??|!)\.words\b/.test(readFileSync(join(SRC, one), 'utf8'))).sort()).toEqual(['chatorder/chatorder.tsx', 'found/mend.ts', 'goods-stalls/places.ts', 'goods-way/way.ts', 'goods/gaps.ts', 'goods/kinds.ts', 'goods/kinds.tsx', 'goods/list.ts', 'goods/many.ts', 'goods/send.tsx', 'goods/specs.ts', 'goods/suggest.ts', 'goods/thing.tsx', 'goods/tiles.tsx', 'hands/deputy-ops.ts', 'hands/own-ai-tools.ts', 'marketing/copy/batch.ts', 'marketing/copy/channels.ts', 'marketing/next.ts', 'moving/homes.ts', 'shop/goods.ts', 'tables/moving.ts'])
})
it.each(['marketing', 'found', 'tables', 'shop', 'files', 'inbox', 'stock', 'of their own'])('gives a page that reads them, %s, all of them first', async (id) => {
  const { box } = phone(), page = modulesFor('en').find((one) => one.id === id), look = () => { waitFor(box, page); return box.all('row') }
  let seen: Row[] | undefined
  while (!seen) try { seen = look() } catch (wait) { await wait }
  expect(seen).toEqual(full)
})
it.each(['goods', 'home', 'orders', 'till'])('draws %s at once', (id) => {
  const { box, texts } = phone()
  waitFor(box, modulesFor('en').find((one) => one.id === id))
  expect(texts).not.toHaveBeenCalled()
})
it.each([...PAGE_NAMES])('has every text before it draws the page of products called %s', async (name) => {
  const { box } = phone(), seen: boolean[] = [], all = box.texts.bind(box)
  vi.spyOn(box, 'texts').mockImplementation(() => { all(); seen.push(box.all('row').some(anyFar)); throw new Error('far enough') })
  vi.spyOn(console, 'error').mockImplementation(() => {})
  root = createRoot(host, { onUncaughtError: () => {} })
  root.render(h(ToastProvider, null, h(BoxContext, { value: box }, h(Suspense, { fallback: 'waits' }, h(Products, { path: [name] })))))
  await vi.waitFor(() => expect(seen.length).toBeGreaterThan(0))
  expect(seen).not.toContain(true)
})
it('shows the description on the page of the product, and can be changed there', async () => {
  const { box, texts } = phone(); draw(box, h(ThingPage, { id: 'a' }))
  await shows('wolframite hands')
  expect(texts.mock.calls).toEqual([[['a']]])
  expect(host.textContent).not.toContain('Nothing is written about it yet')
})
it('says that the description was not read, offers no empty box for it, and reads it when asked', async () => {
  cut = true; const { box } = phone(); draw(box, h(ThingPage, { id: 'a' }))
  await shows('The description could not be read.')
  expect(host.textContent).not.toContain('Nothing is written about it yet')
  expect(host.textContent).not.toContain('has no description')
  cut = false; press('Try again')
  await shows('wolframite hands')
})
it('says of a product without one that it has none', async () => {
  const { box, texts } = phone(); draw(box, h(ThingPage, { id: 'c' }))
  await shows('Nothing is written about it yet')
  expect(texts).not.toHaveBeenCalled()
  expect(thingsOf(box).map((one) => [one.id, one.missing.includes('words')])).toEqual([['a', false], ['b', false], ['c', true]])
})
it('shows it on a product that is opened among the pictures, and reads that one only', async () => {
  const { box, texts } = phone()
  const List = () => h(Tiles, { things: thingsOf(box), onOpen: () => {}, ticked: new Set<string>() })
  draw(box, h(List)); await shows('Kettle a')
  expect(texts).not.toHaveBeenCalled()
  press('Kettle a')
  await vi.waitFor(() => expect(texts.mock.calls).toEqual([[['a']]]))
  await vi.waitFor(() => expect(anyFar(box.one('row', 'a')!)).toBe(false))
  root!.render(h(ToastProvider, null, h(BoxContext, { value: box }, h(Suspense, { fallback: 'waits' }, h(List)))))
  await shows('wolframite hands')
})
it('has it in what is copied from an order out of a chat', async () => {
  const { box, texts } = phone(), good = goodOf(box, box.one('house', 'house')!, box.one('table', 'goods')!, box.one('row', 'a')!)!
  draw(box, h(ChatLine, { one: { id: 'l', words: 'Kettle a', count: 1, price: 500, stock: 'a' } as never, good, sum: (n: number) => `£${n / 100}`, mayCut: false, currency: 'GBP', onChange: () => {} }))
  await shows('wolframite hands')
  expect(texts.mock.calls).toEqual([[['a']]])
})
it('finds a word that stands only in a description, as it did before', async () => {
  const { box } = phone(), modules = modulesFor('en'), find = () => findAll(box, modules, 'wolframite').map((one) => one.id)
  const before = new Box(memorySource(), { ...bare({ name: 'Shop', currency: 'GBP' }, { id: 'ann', name: 'Ann' }), table: [table], row: full })
  const told = findAll(before, modules, 'wolframite').map((one) => one.id)
  expect(told).toEqual(['a', 'b'])
  find(); const beat = box.beat
  await vi.waitFor(() => expect(box.beat).toBeGreaterThan(beat))
  await vi.waitFor(() => expect(find()).toEqual(told))
})
