// @vitest-environment jsdom
// The studio (workspace/src/dress): rest on a choice and the page shows it, press and it is picked, and nobody else sees any of it until
// it is kept. Somebody who does not own the place changes only what is theirs.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale, ToastProvider } from '@siso-blocks/bos/ui'
import { modulesFor } from '../workspace/src/all.tsx'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { triedOn } from '../workspace/src/base/trying.ts'
import Dress from '../workspace/src/dress/host.tsx'
import { closeDress, openDress } from '../workspace/src/dress/index.ts'
import type { MenuLook } from '../workspace/src/dress/menu-lines.ts'
import Home from '../workspace/src/home/home.tsx'
import { EveryModule, ModulesContext } from '../workspace/src/modules.tsx'
import { sample } from '../workspace/src/sample.ts'

const ends: (() => Promise<void>)[] = [], MENU = { usual: [], front: 0, under: true }
beforeEach(() => { location.hash = '#/settings'; setLocale('en') })
afterEach(async () => { await act(async () => { closeDress() }); for (const end of ends.splice(0)) await end(); setLocale('en') })

async function studio(as?: 'staff', lang: 'en' | 'vi' = 'en', menu: MenuLook = MENU) {
  setLocale(lang)
  const held = sample({ lang })
  if (as) held.house = [{ ...held.house![0]!, me: held.person!.find((one) => one.access !== 'owner' && one.access !== 'guest')!.id }]
  const box = new Box(memorySource(), held)
  const mods = modulesFor(lang), root = createRoot(document.body.appendChild(document.createElement('div')))
  ends.push(async () => { await act(async () => root.unmount()); document.body.replaceChildren() })
  await act(async () => { root.render(h(BoxContext, { value: box }, h(EveryModule, { value: mods }, h(ModulesContext, { value: mods }, h(ToastProvider, { children: h(Dress, { menu }) }))))) })
  await act(async () => { openDress() })
  await vi.waitFor(async () => { await act(async () => {}); if (!document.querySelector('.ws-dp-cut')) throw new Error('not open yet') }, 10_000)
  return box
}
/** The tray's code is here by now, and it does not say again what stands over it. */
const saidOnce = async () => { await act(async () => { await import('../workspace/src/home-board/arrange.tsx') }); await act(async () => {}); expect(document.querySelector('.ws-tray-later')).toBeNull() }
/** `of`: the group it stands in, where the same word stands in two. */
const button = (name: string, of?: string) => { const found = [...document.querySelectorAll<HTMLButtonElement>(of ? `.ws-dp [role=group][aria-label="${of}"] button` : '.ws-dp button')].find((one) => (one.getAttribute('aria-label') ?? [...one.childNodes].filter((part) => !(part instanceof Element && part.getAttribute('aria-hidden') === 'true')).map((part) => part.textContent).join('')).trim() === name); if (!found) throw new Error(`no button "${name}"`); return found }
const press = (name: string, of?: string) => act(async () => button(name, of).click())
const mouse = (name: string, kind: 'pointerover' | 'pointerout') => act(async () => { const event = new MouseEvent(kind, { bubbles: true }); Object.defineProperty(event, 'pointerType', { value: 'mouse' }); button(name).dispatchEvent(event); await new Promise((done) => setTimeout(done, 160)) })
const house = (box: Box) => box.one('house', 'house')!

describe('the studio', () => {
  it('shows a choice while the hand rests on it, and lets go of it again', async () => {
    const box = await studio(), was = house(box)
    await mouse('Sharp', 'pointerover'); expect(triedOn(box)).toEqual({ corners: 'sharp' }); expect(house(box)).toBe(was)
    await mouse('Sharp', 'pointerout'); expect(triedOn(box)).toBeUndefined(); expect(house(box)).toBe(was)
  })
  it('puts one pick beside the other, takes them back one by one, and keeps them in one step', async () => {
    const box = await studio(), was = house(box)
    expect(button('Undo').disabled).toBe(true)
    await press('Round', 'Corners'); await press('Bookish'); await press('Airy'); expect(triedOn(box)).toEqual({ corners: 'round', letters: 'bookish', spacing: 'open' }); expect(button('Bookish').getAttribute('aria-pressed')).toBe('true')
    await press('Undo'); expect(triedOn(box)).toEqual({ corners: 'round', letters: 'bookish' }); expect(house(box)).toBe(was)
    await press('Keep'); expect(triedOn(box)).toBeUndefined(); expect(house(box)).toMatchObject({ corners: 'round', letters: 'bookish' })
    await act(async () => { box.undo() }); expect(house(box).corners).toBe(was.corners); expect(house(box).letters).toBe(was.letters)
  })
  it('picks the second colour of a business that has two, and does without it again', async () => {
    const box = await studio()
    await act(async () => { box.patch('house', 'house', { look: '#9147ff', logo: { url: 'x.svg', wide: 1, reads: 'any', colours: ['#9147ff', '#b5760a'] } }) })
    await press('Second colour #b5760a'); expect(triedOn(box)).toEqual({ second: '#b5760a' }); expect(house(box).second).toBeUndefined()
    await press('Keep'); expect(house(box)).toMatchObject({ look: '#9147ff', second: '#b5760a' })
    await press('Do without a second colour'); await press('Keep'); expect(house(box).second).toBeUndefined(); expect(house(box).look).toBe('#9147ff')
  })
  it('has day, night and auto side by side, auto when nothing was chosen, and none of them needs a reset to come back', async () => {
    const box = await studio(), light = 'Day or night, for you', kept = () => box.one('person', box.me!)!.personal?.['app.mode']?.value
    const on = () => [...document.querySelectorAll(`.ws-dp [role=group][aria-label="${light}"] [aria-pressed=true]`)].map((one) => one.textContent)
    await act(async () => { box.quietly(() => box.patch('house', 'house', { mode: 'system' })) })
    expect(on()).toEqual(['Auto']); expect(kept()).toBeUndefined()
    for (const [name, value] of [['Night', 'dark'], ['Day', 'light'], ['Auto', 'system']] as const) { await press(name, light); expect(on()).toEqual([name]); expect(kept()).toBe(value) }
  })
  it('says the name of a page once in its row of the menu: what the switch does is for the screen reader alone', async () => {
    const page = (id: string, label: string, badge?: number) => ({ id, label, icon: null, href: `#/${id}`, badge })
    for (const [lang, menu, does] of [['en', 'Menu', 'Shows in the menu'], ['vi', 'Các mục', 'Shows trong thanh mục']] as const) {
      await studio(undefined, lang, { usual: [page('home', 'Home'), page('client-desk', 'Client page'), page('shows', 'Shows'), page('yes', 'Approvals', 3)], front: 2, under: false })
      await press(menu); const rows = await vi.waitFor(async () => { await act(async () => {}); const all = [...document.querySelectorAll('.ws-mn li:not(.ws-mn-head)')]; if (all.length !== 4) throw new Error(`${all.length} rows`); return all }, 10_000)
      const seen = (row: Element) => { const copy = row.cloneNode(true) as Element; for (const one of copy.querySelectorAll('.sr-only, [aria-hidden=true]')) one.remove(); return copy.textContent }
      expect(rows.slice(1).map(seen)).toEqual(['Client page', 'Shows', 'Approvals'])
      expect(rows.slice(1).every((row) => row.querySelectorAll('[role=switch]').length === 1)).toBe(true)
      expect(rows[2]!.querySelector('[role=switch]')!.closest('label')!.textContent).toBe(does)
      await act(async () => { closeDress() }); for (const end of ends.splice(0)) await end()
    }
  })
  it('lands a page where it was seen to lie when the hand let go, on the first drag and with a hand that shakes on the edge of two places', async () => {
    // Rows of 40 lying from 100 down, in a window that is high enough not to roll.
    const nth = (one: HTMLElement) => [...one.parentElement!.children].indexOf(one), row = (one: HTMLElement) => one.matches('.ws-mn [data-line]'), box = (top: number, height: number) => ({ x: 0, y: top, left: 0, right: 200, width: 200, top, height, bottom: top + height }) as DOMRect
    const spies = [
      vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (this: HTMLElement) { return row(this) ? nth(this) * 40 : 0 }),
      vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) { return row(this) ? 40 : this.matches('.ws-mn > ol') ? this.children.length * 40 : 0 }),
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) { return row(this) ? box(100 + nth(this) * 40, 40) : this.matches('.ws-mn > ol') ? box(100, 280) : box(0, 900) }),
    ]
    const names = () => [...document.querySelectorAll('.ws-mn li b')].map((one) => one.getAttribute('title')), hand = (on: EventTarget, kind: string, clientY: number) => act(async () => { on.dispatchEvent(Object.assign(new MouseEvent(kind, { bubbles: true, clientY }), { pointerId: 1, pointerType: 'mouse' })) })
    try {
      const all = ['Home', 'Client page', 'Shows', 'Studio', 'Talent', 'Shift desk', 'Inbox']
      for (const [way, lands] of [[[340, 260, 180, 160], 2], [[340, 260, 179, 181, 179, 182], 2], [[340, 260, 179, 181, 190], 3], [[340, 158, 178, 182], 2]] as const) {
        await studio(undefined, 'en', { usual: all.map((label) => ({ id: label.toLowerCase().replace(' ', '-'), label, icon: null, href: '#/' })), front: all.length, under: false })
        await press('Menu'); await vi.waitFor(async () => { await act(async () => {}); expect(names()).toEqual(all) }, 10_000)
        await hand(document.querySelector('.ws-mn li:last-child .ws-mn-grip')!, 'pointerdown', 360)
        for (const y of way) await hand(window, 'pointermove', y)
        const seen = names(); await hand(window, 'pointerup', way.at(-1)!)
        expect(names().indexOf('Inbox') + 1, way.join(' ')).toBe(lands); expect(names(), 'as it was seen to lie').toEqual(seen)
        await act(async () => { closeDress() }); for (const end of ends.splice(0)) await end()
      }
    } finally { for (const one of spies) one.mockRestore() }
  })
  it('is all gone with Back', async () => {
    const box = await studio(), was = house(box)
    await press('Colour claret'); expect(triedOn(box)?.look).toBe('claret'); await press('Back'); expect(triedOn(box)).toBeUndefined(); expect(house(box)).toBe(was)
  })
  it('stays on the side somebody chose and keeps what they try on, even when a new look draws the whole frame anew', async () => {
    const box = await studio(); await press('Home'); await press('Look'); await press('Colour claret')
    // Gone from the page and back, as when the frame is another one.
    await act(async () => { closeDress() }); await act(async () => { openDress('look') }); expect(document.querySelector('.ws-dp')!.getAttribute('data-side')).toBe('look')
    await press('Home'); expect(document.querySelector('.ws-dp')!.getAttribute('data-side')).toBe('home'); expect(triedOn(box)?.look).toBe('claret')
    await press('Keep the look'); expect(triedOn(box)).toBeUndefined(); expect(house(box).look).toBe('claret')
  })
  it('takes one step back with the keys, and the app behind it does not take another', async () => {
    const box = await studio(); await press('Colour claret'); let heard = 0; const app = () => { heard++ }; addEventListener('keydown', app)
    const keys = () => act(async () => { document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true })) })
    await keys(); expect(triedOn(box)?.look).toBeUndefined(); expect(heard).toBe(0)
    // Nothing to take back here: then it is the app's.
    await keys(); expect(heard).toBe(1); removeEventListener('keydown', app)
  })
  it('gives somebody who does not own the place only what is theirs', async () => {
    const box = await studio('staff'), was = house(box)
    for (const name of ['Sharp', 'Bookish', 'Choose a logo']) expect(() => button(name)).toThrow()
    await press('Tight'); await press('Keep'); expect(house(box).spacing).toBe(was.spacing); expect(box.one('person', box.me!)!.personal?.['app.spacing']?.value).toBe('close')
  })
  const firstPage = async (held: ConstructorParameters<typeof Box>[1]) => {
    location.hash = '#/home'
    const box = new Box(memorySource(), held), mods = modulesFor('en'), root = createRoot(document.body.appendChild(document.createElement('div')))
    ends.push(async () => { await act(async () => root.unmount()); document.body.replaceChildren() })
    await act(async () => { root.render(h(BoxContext, { value: box }, h(EveryModule, { value: mods }, h(ModulesContext, { value: mods }, h(ToastProvider, { children: [h(Home, { key: 'home' }), h(Dress, { key: 'dress', menu: MENU })] }))))) })
  }
  it('opens from the first page of a shop too, where the day stands in place of cards, and on the menu', async () => {
    await firstPage(sample({ lang: 'en', frame: 'side' }))
    const mark = await vi.waitFor(async () => { await act(async () => {}); const found = document.querySelector<HTMLElement>('.ws-today [data-home-board-toggle]'); if (!found) throw new Error('no mark on the day'); return found }, 10_000)
    // One way in, not two: no button of its own stands alone over the first thing to do.
    expect(document.querySelectorAll('.ws-today [aria-controls=ws-dress]').length).toBe(1); expect(mark.getAttribute('aria-expanded')).toBe('false')
    await act(async () => { mark.click() })
    await vi.waitFor(async () => { await act(async () => {}); expect(document.querySelector('.ws-dp')?.getAttribute('data-side')).toBe('menu') }, 10_000)
    expect(mark.getAttribute('aria-expanded')).toBe('true')
    await press('Home'); expect(document.querySelector('.ws-dp-in')!.textContent).toContain('This first page has no cards to arrange.'); await saidOnce()
    await act(async () => { mark.click() }); expect(document.querySelector('.ws-dp')).toBeNull()
  })
  it('opens from the first page of a business with nothing in it yet', async () => {
    await firstPage(bare({ lang: 'en' }, { id: 'ana', name: 'Ana' }))
    const mark = await vi.waitFor(async () => { await act(async () => {}); const found = document.querySelector<HTMLElement>('.ws-trade-here [data-home-board-toggle]'); if (!found) throw new Error('no mark on the first page'); return found }, 10_000)
    expect(document.querySelectorAll('[aria-controls=ws-dress]').length).toBe(1)
    await act(async () => { mark.click() }); await vi.waitFor(async () => { await act(async () => {}); expect(document.querySelector('.ws-dp')?.getAttribute('data-side')).toBe('menu') }, 10_000)
    await press('Home'); expect(document.querySelector('.ws-dp-in')!.textContent).toContain('This first page has no cards to arrange.'); await saidOnce(); expect(document.querySelector('.ws-arr-grip')).toBeNull()
  })
  it('speaks Vietnamese', async () => {
    await studio(undefined, 'vi'); const said = document.querySelector('.ws-dp')!.textContent
    for (const word of ['Tùy chỉnh', 'Giao diện', 'Màu', 'Phía sau lời chào', 'Tiêu đề', 'Góc', 'Các dòng', 'Ngày', 'Đêm', 'Tự động']) expect(said).toContain(word)
  })
})
