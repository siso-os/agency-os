// @vitest-environment jsdom
// "All 906" cut at the edge of a phone reads "All 9", and people believe it. A strip of views shows whole ones only, always the one that is on, and the others
// with their full counts behind a More button. Drawn on a page without real widths, so here a letter is ten wide and the strip as wide as we say.
import { act, createElement as h } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { setLocale } from '@siso-blocks/ui'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { whole } from '../workspace/src/base/use-whole.ts'
import { Views } from '../workspace/src/base/views.tsx'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { HOUSE } from '../workspace/src/bare.ts'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
let room = 300, tell: (() => void)[] = []
vi.stubGlobal('ResizeObserver', class { private readonly call: () => void; constructor(call: () => void) { this.call = call } observe() { tell.push(this.call) } unobserve() {} disconnect() {} })
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => room)
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) { return { width: (this.textContent ?? '').length * 10, height: 44, x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, toJSON: () => ({}) } as DOMRect })
})
let root: Root | null = null, host: HTMLElement | null = null
afterEach(() => { act(() => { root?.unmount() }); host?.remove(); document.body.innerHTML = ''; root = null; host = null; room = 300; tell = []; vi.restoreAllMocks() })
const OPTIONS = [['todo', 'To do 22'], ['owe', 'Not paid 25'], ['all', 'All 906'], ['off', 'Cancelled 14']].map(([value, label]) => ({ value: value!, label: label! }))
async function strip(on: string, lang: 'en' | 'vi' = 'en') {
  setLocale(lang); host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host)
  const box = new Box(memorySource(), { house: [{ ...HOUSE, lang }] }), picked = vi.fn()
  const draw = (value: string) => act(async () => { root!.render(h(BoxContext.Provider, { value: box }, h(Views, { label: 'State', options: OPTIONS, value, onValueChange: (next: string) => { picked(next); void draw(next) } }))) })
  await draw(on); return { picked }
}
const views = () => [...host!.querySelectorAll<HTMLElement>('.kit-segmented button')], seen = () => views().filter((one) => !one.hasAttribute('data-over')).map((one) => one.textContent)
const more = () => host!.querySelector<HTMLElement>('[data-more-menu]')
async function menu() { await act(async () => { more()!.click(); await new Promise((ok) => setTimeout(ok, 60)) }); return [...document.querySelectorAll<HTMLElement>('[role^="menuitem"]')] }

describe('which views stand whole', () => {
  it('is all of them where there is room, else the first ones beside the one that is on', () => {
    expect(whole([80, 110, 70, 120], 0, 380)).toEqual([0, 1, 2, 3]); expect(whole([80, 110, 70, 120], 0, 379)).toEqual([0, 1, 2])
    expect(whole([80, 110, 70, 120], 0, 300)).toEqual([0, 1]); expect(whole([80, 110, 70, 120], 3, 300)).toEqual([0, 3])
    // The gaps and the frame take room too, and in no room at all there is still the one that is on.
    expect(whole([80, 110, 70, 120], 0, 380, 2, 8)).toEqual([0, 1, 2]); expect(whole([80, 110, 70, 120], 1, 20)).toEqual([1]); expect(whole([], -1, 300)).toEqual([])
  })
})

describe('a strip of views in little room', () => {
  it('cuts none of them, and has the others with their full counts behind More', async () => {
    const { picked } = await strip('todo'); expect(seen()).toEqual(['To do 22', 'Not paid 25']); expect(more()?.getAttribute('aria-label')).toBe('More views')
    const items = await menu(); expect(items.map((one) => one.textContent)).toEqual(['All 906', 'Cancelled 14'])
    await act(async () => { items[1]!.click() }); expect(picked).toHaveBeenCalledWith('off'); expect(seen()).toEqual(['To do 22', 'Cancelled 14'])
  })
  it('has no More button once there is room for all, and gets it back when there is not', async () => {
    room = 600; await strip('all'); expect(seen()).toHaveLength(4); expect(more()).toBeNull()
    room = 200; await act(async () => { for (const one of tell) one() }); expect(seen()).toEqual(['To do 22', 'All 906']); expect(more()).not.toBeNull()
  })
  it('takes the focus along when the arrow keys come to a view that was not seen', async () => {
    await strip('owe'); const at = views()[1]!; at.focus(); await act(async () => { at.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })) })
    expect(document.activeElement?.textContent).toBe('All 906'); expect(seen()).toContain('All 906')
  })
  it('says More in the language of the house', async () => { await strip('todo', 'vi'); expect(more()?.getAttribute('aria-label')).toBe('Mục khác') })
})
