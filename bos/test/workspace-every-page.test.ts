// @vitest-environment jsdom
// Every page of the made-up businesses opens, and so does the first thing each page leads to; and every page opens in a business with nothing in it yet.
import { act, Component, createElement as h, Suspense, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@siso-blocks/ui'
import { modulesFor } from '../workspace/src/all.tsx'
import { bare } from '../workspace/src/bare.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import type { Start } from '../workspace/src/base/model.ts'
import { EveryModule, ModulesContext } from '../workspace/src/modules.tsx'
import { isOn } from '../workspace/src/own/block.ts'
import { sample } from '../workspace/src/sample.ts'
import { agency } from '../workspace/src/sample/agency/open.ts'
import { shop } from '../workspace/src/sample/shop/open.ts'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
class Watch { observe() {} unobserve() {} disconnect() {} takeRecords() { return [] } }
beforeAll(() => {
  vi.stubGlobal('ResizeObserver', Watch); vi.stubGlobal('IntersectionObserver', Watch)
  vi.stubGlobal('matchMedia', (media: string) => ({ matches: false, media, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }))
  Object.assign(Element.prototype, { scrollIntoView() {}, scrollTo() {}, getAnimations: () => [], animate: () => ({ finished: Promise.resolve(), cancel() {}, play() {}, pause() {}, finish() {}, addEventListener() {} }) })
  HTMLCanvasElement.prototype.getContext = (() => null) as never
})
let end = async () => {}
afterEach(async () => { await end(); end = async () => {}; vi.restoreAllMocks() })

class Hold extends Component<{ children?: ReactNode; told: (why: unknown) => void }, { broke: boolean }> {
  override state = { broke: false }
  static getDerivedStateFromError() { return { broke: true } }
  override componentDidCatch(why: unknown) { this.props.told(why) }
  override render() { return this.state.broke ? null : this.props.children }
}
/** Opens one address, waits until its page is there, and gives why it broke, if it did, and where it leads. */
async function open(box: Box, hash: string): Promise<{ broke?: string; words: number; says: string; bare: boolean; links: string[] }> {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const [id, ...path] = hash.split('?')[0]!.replace(/^#\//, '').split('/').map(decodeURIComponent), { lang } = box.one('house', 'house')!, all = modulesFor(lang), one = all.find((each) => each.id === id)!
  let broke: unknown
  location.hash = hash
  const at = document.body.appendChild(document.createElement('div')), root = createRoot(at)
  end = async () => { await act(async () => root.unmount()); at.remove() }
  await act(async () => { root.render(h(BoxContext, { value: box }, h(EveryModule, { value: all }, h(ModulesContext, { value: all }, h(ToastProvider, null, h(Hold, { told: (why) => { broke = why } }, h(Suspense, { fallback: h('i', { id: 'waits' }) }, h(one.page, { path }))))))) as never) })
  await vi.waitFor(() => expect(at.querySelector('#waits')).toBeNull(), { timeout: 20_000 }); await act(async () => {})
  // `bare`: the one picture and line of a page with nothing on it (`base/nothing.tsx`).
  const out = { words: at.textContent!.length, says: at.textContent!, bare: !!at.querySelector('.ws-nothing'), links: [...at.querySelectorAll<HTMLAnchorElement>(`a[href^="#/${id}/"]`)].map((link) => link.getAttribute('href')!) }
  await end(); end = async () => {}
  return broke === undefined ? out : { ...out, broke: broke instanceof Error ? broke.stack!.split('\n').slice(0, 4).join('\n') : String(broke) }
}

/** A business on its first day: its name, whoever began it, and nothing else. The samples all have customers, orders and files, so they never show this. */
const begun = (): Start => bare({ name: 'Quay', currency: 'GBP', lang: 'en' }, { name: 'Ann', email: 'ann@quay.test' })
const houses: [string, () => Start | Promise<Start>][] = [['Common', () => sample()], ['the shop', () => shop()], ['the agency', () => agency()], ['a business that has just begun', begun]]
describe.each(houses)('%s', (_name, first) => {
  let box: Box
  beforeAll(async () => { box = new Box(memorySource(), await first()) }, 60_000)
  it.each(modulesFor('en').map(({ id }) => id))('opens %s', async (id) => {
    const page = await open(box, `#/${id}`)
    expect(page.broke).toBeUndefined(); expect(page.words).toBeGreaterThan(0)
    if (page.links[0]) expect((await open(box, page.links[0])).broke).toBeUndefined()
  }, 30_000)
})

/** Pages that keep nothing of a business themselves: three read a system outside, and Papers opens on the thing somebody prints. */
const SAME = ['client-desk', 'task-os', 'whatsapp', 'print']
/** Still bare in the example: each name in this list is a page to fill. */
const BARE = ['boards', 'help', 'hiring', 'making', 'news', 'problems', 'xin']
it('opens no page of the made-up agency on its empty state', async () => {
  const held = await agency(), house = held.house!, first = bare({ name: house[0]!.name, currency: 'GBP', lang: 'en' }, { name: 'Iris Calloway', email: 'iris@papermoon.example' })
  // The same company on its first morning: a page that says word for word the same has nothing of the example on it.
  const full = new Box(memorySource(), held), none = new Box(memorySource(), first), empty: string[] = []
  // A page the agency has switched off is in nobody's menu.
  for (const { id } of modulesFor('en').filter((one) => isOn(house[0]!, one.id))) {
    const page = await open(full, `#/${id}`)
    if (page.bare || page.says === (await open(none, `#/${id}`)).says) empty.push(id)
  }
  expect(empty.filter((id) => !SAME.includes(id)).sort()).toEqual(BARE)
}, 240_000)
