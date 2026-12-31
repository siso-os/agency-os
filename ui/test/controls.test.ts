// @vitest-environment jsdom
// The kit's drop-down, tips, date and time: what a page and a person rely on. The browser's own <select> stays under the kit's list, so the real event comes.
import { act, createElement as h, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { centreRow } from '../src/pick/centre.ts'
import { ahead, found, lit } from '../src/pick/find.ts'
import { Select } from '../src/select/select.tsx'
import { ActionMenu, RightMenu } from '../src/menu/action-menu.tsx'
import { hasOpenPopup } from '../src/top-layer.ts'
import { DateBox } from '../src/date/date-box.tsx'
import { TimeBox } from '../src/date/time-box.tsx'
import { dayText } from '../src/date/day-text.ts'
import { sayDay } from '../src/date/say-date.ts'
import { setLocale } from '../src/i18n/i18n.ts'
import { configureRegion, getRegion } from '../src/region/region.ts'
import { SearchSelect } from '../src/search-select/search-select.tsx'
import { keysOf, placeTip, watchTips } from '../src/tooltip/tips.ts'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
let host: HTMLElement, root: Root
beforeEach(() => { host = document.createElement('div'); document.body.append(host); root = createRoot(host) })
afterEach(async () => { await act(async () => root.unmount()); document.body.replaceChildren(); vi.useRealTimers() })
const draw = (node: ReturnType<typeof h>) => act(async () => root.render(node))
const press = (on: Element, key: string) => act(async () => { on.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })) })
const type = (on: HTMLInputElement, words: string) => act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(on, words); on.dispatchEvent(new Event('input', { bubbles: true })) })
const rows = () => [...document.querySelectorAll('.kit-pick-row')]

describe('finding a row', () => {
  const towns = ['Hà Nội', 'Đà Nẵng', 'Đà Lạt', 'Nha Trang'].map((label) => ({ label }))
  it('forgives accents, asks for every word, and puts the name that starts with them first', () => {
    expect(found(towns, 'da n').map((one) => one.label)).toEqual(['Đà Nẵng'])
    expect(found([{ label: 'Lan Anh' }, { label: 'Anh Tú' }], 'anh').map((one) => one.label)).toEqual(['Anh Tú', 'Lan Anh'])
    expect(found([{ label: 'Kho 2', hint: 'Quận Bảy' }], 'quan bay')).toHaveLength(1)
  })
  it('marks the typed letters in the name as it is written', () => { expect(lit('Đà Nẵng', 'da')).toEqual([['Đà', true], [' Nẵng', false]]) })
  it('goes on to the next at the same letter again', () => { expect(ahead(towns, 'd', 0)).toBe(1); expect(ahead(towns, 'dd', 1)).toBe(2) })
})

describe('Select', () => {
  const Page = ({ heard, many = 3 }: { heard: (value: string) => void; many?: number }) => { const [value, set] = useState('2'); return h('label', null, 'Seller', h(Select, { value, onChange: (event) => { set(event.target.value); heard(event.target.value) } }, Array.from({ length: many }, (_, n) => h('option', { key: n, value: String(n) }, `Person ${n}`)))) }
  it('opens on the chosen row, moves by the keys, and the page hears a real change', async () => {
    const heard = vi.fn(); await draw(h(Page, { heard }))
    const select = host.querySelector('select')!; await press(select, 'ArrowDown')
    expect(rows().map((row) => row.textContent)).toEqual(['Person 0', 'Person 1', 'Person 2'])
    expect(document.querySelector('[data-now]')?.textContent).toBe('Person 2'); expect(document.querySelector('[aria-selected=true]')?.textContent).toBe('Person 2')
    const list = document.querySelector('[role=listbox]')!; expect(list.getAttribute('aria-label')).toBe('Seller')
    await press(list, 'Home'); await press(list, 'ArrowDown'); await press(list, 'Enter')
    expect(heard.mock.calls).toEqual([['1']]); expect(select.value).toBe('1')
  })
  it('has a search over eight rows and none under', async () => {
    await draw(h(Page, { heard: () => {}, many: 9 })); await press(host.querySelector('select')!, 'Enter')
    const field = document.querySelector<HTMLInputElement>('.kit-pick-find input')!; await type(field, '7'); expect(rows().map((row) => row.textContent)).toEqual(['Person 7'])
  })
  it('stays a select to a form and to a test', async () => {
    const heard = vi.fn(); await draw(h(Page, { heard })); const select = host.querySelector('select')!
    await act(async () => { select.value = '0'; select.dispatchEvent(new Event('change', { bubbles: true })) }); expect(heard).toHaveBeenCalledWith('0')
  })
  it('does not open when it is off', async () => { await draw(h(Select, { disabled: true, 'aria-label': 'Off' }, h('option', null, 'One'))); await press(host.querySelector('select')!, 'ArrowDown'); expect(rows()).toEqual([]) })
})

describe('the chosen row in the middle', () => {
  it('is placed however late the list gets its size, and left alone once a hand moves the list', () => {
    let sized = () => {}; vi.stubGlobal('ResizeObserver', class { constructor(tell: () => void) { sized = tell } observe() {} disconnect() { sized = () => {} } })
    try {
      const list = document.createElement('div'); let high = 0; list.innerHTML = '<i></i><i data-now></i>'; const row = list.querySelector<HTMLElement>('[data-now]')!
      Object.defineProperty(list, 'clientHeight', { get: () => high }); Object.defineProperty(row, 'offsetTop', { value: 2000 }); Object.defineProperty(row, 'offsetHeight', { value: 40 })
      const start = Date.now(), clock = vi.spyOn(Date, 'now').mockReturnValue(start); centreRow(list); expect(list.scrollTop).toBe(0)
      clock.mockReturnValue(start + 5000); high = 300; sized(); expect(list.scrollTop).toBe(1870); high = 200; sized(); expect(list.scrollTop).toBe(1920); clock.mockRestore()
      list.dispatchEvent(new Event('wheel')); list.scrollTop = 10; high = 300; sized(); expect(list.scrollTop).toBe(10)
    } finally { vi.unstubAllGlobals() }
  })
})

describe('on a phone', () => {
  // The browser's own click comes too late there: the field took the focus, the page moved, and the click landed beside it.
  beforeEach(() => { vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('max-width'), addEventListener() {}, removeEventListener() {} })) }); afterEach(() => vi.unstubAllGlobals())
  const FIELDS = { SearchSelect: h(SearchSelect, { label: 'Who', options: [{ value: 'a', label: 'Lan' }, { value: 'b', label: 'Minh' }] }), DateBox: h(DateBox, { value: '' }), TimeBox: h(TimeBox, { value: '' }), Select: h(Select, { options: [{ value: 'a', label: 'Lan' }] }) }
  it.each(Object.keys(FIELDS) as (keyof typeof FIELDS)[])('%s opens at a press of the mouse, and at a tap that did not travel, without a click', async (name) => {
    await draw(FIELDS[name]); const field = host.querySelector('input, select')!
    const touch = (kind: string, y: number) => act(async () => { const event = new Event(kind, { bubbles: true, cancelable: true }), one = [{ clientX: 5, clientY: y }]; Object.assign(event, { touches: kind === 'touchend' ? [] : one, changedTouches: one }); field.dispatchEvent(event) })
    await touch('touchstart', 5); await touch('touchend', 60); expect(document.querySelector('.kit-pick')).toBeNull()
    await touch('touchstart', 5); await touch('touchend', 7); expect(document.querySelector('.kit-pick')).not.toBeNull()
    await act(async () => root.unmount()); root = createRoot(host); await draw(FIELDS[name])
    await act(async () => { host.querySelector('input, select')!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 })) }); expect(document.querySelector('.kit-pick')).not.toBeNull()
  })
})
describe('DateBox and TimeBox', () => {
  beforeEach(() => { vi.useFakeTimers({ now: new Date('2026-12-30T05:00:00Z'), toFake: ['Date'] }); setLocale('en') }); afterEach(() => setLocale('vi'))
  it('speaks the language of the person', async () => { setLocale('vi'); await draw(h(DateBox, { value: '2026-12-30' })); const field = host.querySelector('input')!; expect(field.value).toBe('T4, 30/12'); await type(field, 'thu 6 toi'); expect(document.querySelector('.kit-date-heard b')?.textContent).toBe('T6, 1/1/2027') })
  it('takes a day as it is said and tells it as YYYY-MM-DD', async () => {
    const heard = vi.fn(); await draw(h(DateBox, { defaultValue: '2026-12-30', name: 'due', onChange: (event) => heard(event.target.value) }))
    const field = host.querySelector<HTMLInputElement>('input[role=combobox]')!; expect(field.value).toBe('Wed 30 Dec')
    await type(field, 'next friday'); expect([...document.querySelectorAll('.kit-date-heard b')].map((one) => one.textContent)).toEqual(['Fri 8 Jan 2027', 'Fri 1 Jan 2027'])
    expect(heard).not.toHaveBeenCalled(); await press(field, 'Enter')
    expect(heard.mock.calls).toEqual([['2027-01-08']]); expect(host.querySelector<HTMLInputElement>('input[type=hidden]')!.value).toBe('2027-01-08')
  })
  it('takes a whole date at once, as a test or a paste gives it', async () => { const heard = vi.fn(); await draw(h(DateBox, { value: '', onChange: (event) => heard(event.target.value) })); await type(host.querySelector('input')!, '2027-02-03'); expect(heard).toHaveBeenCalledWith('2027-02-03') })
  it('keeps what it does not understand in sight and says so', async () => { const heard = vi.fn(); await draw(h(DateBox, { value: '2026-12-30', onChange: heard })); const field = host.querySelector('input')!; await type(field, 'soonish'); await press(field, 'Enter'); expect(field.value).toBe('soonish'); expect(field.getAttribute('aria-invalid')).toBe('true'); await press(field, 'Escape'); expect(field.value).toBe('Wed 30 Dec'); expect(heard).not.toHaveBeenCalled() })
  it('gives a shop in the US 3:00 PM, a week from Sunday and the month first, and still tells HH:MM', async () => {
    const { timeZone } = getRegion(); configureRegion({ timeZone: 'America/New_York' })
    try {
      const heard = vi.fn(); await draw(h(TimeBox, { value: '15:00', onValueChange: heard })); const field = host.querySelector('input')!; expect(field.value).toBe('3:00 PM')
      await act(async () => field.click()); expect(rows().map((one) => one.textContent).slice(0, 2)).toEqual(['12:00 AM', '12:15 AM']); expect(document.querySelector('[aria-selected=true]')!.textContent).toBe('3:00 PM')
      await type(field, '4:30 PM'); await press(field, 'Enter'); expect(heard).toHaveBeenCalledWith('16:30')
      await draw(h(DateBox, { key: 'day', value: '2026-12-30' })); await act(async () => host.querySelector('input')!.click()); expect(document.querySelector('[role=gridcell]')!.getAttribute('data-date')).toBe('2026-11-29') // a Sunday
      await type(host.querySelector('input')!, '3/4'); expect([...document.querySelectorAll('.kit-date-heard b')].map((one) => one.textContent)).toEqual(['Thu 4 Mar 2027', 'Sat 3 Apr 2027'])
    } finally { configureRegion({ timeZone }) }
  })
  it('offers no day outside its limits', async () => { await draw(h(DateBox, { value: '2026-12-30', min: '2027-01-05' })); await type(host.querySelector('input')!, 'next friday'); expect([...document.querySelectorAll('.kit-date-heard b')].map((one) => one.textContent)).toEqual(['Fri 8 Jan 2027']) })
  it('writes every day so that it reads it back', () => { for (const key of ['2026-12-30', '2027-01-01', '2027-06-15', '2025-02-28']) expect(sayDay(dayText(key, '2026-12-30'), { today: '2026-12-30' })).toBe(key) })
  it('looks like every other field when a page gives it no class, and only like its class when one is given', async () => {
    const looks = () => host.querySelector('input[role=combobox]')!.getAttribute('data-slot')
    await draw(h(DateBox, { value: '' })); expect(looks()).toBe('input'); await draw(h(TimeBox, { value: '' })); expect(looks()).toBe('input')
    await draw(h(DateBox, { value: '', className: 'mine' })); expect(looks()).toBeNull(); expect(host.querySelector('input[role=combobox]')!.className).toBe('mine')
    await draw(h(Select, { 'aria-label': 'x' }, h('option', null, 'One'))); expect(host.querySelector('select')!.hasAttribute('data-plain')).toBe(true); await draw(h(Select, { 'aria-label': 'x', className: 'mine' }, h('option', null, 'One'))); expect(host.querySelector('select')!.hasAttribute('data-plain')).toBe(false)
  })
  it('a time box is as wide as the words that stand there while there is no time', async () => {
    const wide = () => Number(host.querySelector('input')!.getAttribute('size'))
    await draw(h(TimeBox, { value: '' })); const least = wide(); expect(least).toBeGreaterThanOrEqual(7)
    await draw(h(TimeBox, { value: '', placeholder: 'Add a time to it' })); expect(wide()).toBe('Add a time to it'.length + 1)
    await draw(h(TimeBox, { value: '', placeholder: 'Time' })); expect(wide()).toBe(least)
  })
  it('takes a time as it is said', async () => { const heard = vi.fn(); await draw(h(TimeBox, { value: '14:00', from: '14:00', onChange: (event) => heard(event.target.value) })); const field = host.querySelector('input')!; await type(field, '3'); expect(rows()[0]?.textContent).toContain('15:00'); expect(rows()[0]?.textContent).toContain('1 h'); await press(field, 'Enter'); expect(heard).toHaveBeenCalledWith('15:00') })
})

describe('a menu', () => {
  const things = (onSelect = vi.fn()) => [{ id: 'copy', label: 'Make a copy', hint: 'With its rows', keys: 'Mod+D', onSelect }, false, { id: 'pin', label: 'Pinned', checked: true, onSelect }, { id: 'into', label: 'Move to', items: [{ id: 'north', label: 'North', onSelect }] }, { id: 'gone', label: 'Remove', danger: true, separated: true, onSelect }, { id: 'off', label: 'Print', hint: 'No printer yet', disabled: true, onSelect }] as const
  const click = (on: Element | null) => act(async () => { (on as HTMLElement).click() }), row = (id: string) => document.querySelector(`[data-action="${id}"]`)
  it('opens from its button, says what each thing does and which keys do the same', async () => {
    const heard = vi.fn(); await draw(h(ActionMenu, { items: things(heard), label: 'More', trigger: h('button', null, 'More') })); expect(row('copy')).toBeNull()
    await click(host.querySelector('button')); expect(row('copy')?.querySelector('small')?.textContent).toBe('With its rows'); expect(row('copy')?.querySelectorAll('kbd')).toHaveLength(2)
    expect(row('copy')?.closest('[data-over]')).not.toBeNull(); expect(row('gone')?.getAttribute('data-variant')).toBe('destructive'); expect(document.querySelectorAll('.kit-menu-line')).toHaveLength(1)
    await click(row('off')); expect(heard).not.toHaveBeenCalled(); await click(row('copy')); expect(heard).toHaveBeenCalledOnce()
  })
  it('keeps open while things are switched on and off in it', async () => { const heard = vi.fn(); await draw(h(ActionMenu, { items: things(heard), trigger: h('button', null, 'More') })); await click(host.querySelector('button')); expect(row('pin')?.getAttribute('aria-checked')).toBe('true'); await click(row('pin')); expect(heard).toHaveBeenCalledOnce(); expect(row('pin')).not.toBeNull() })
  it('opens on the page after the sheet it was first drawn under has shut', async () => {
    const sheet = document.createElement('dialog'); sheet.open = true; document.body.append(sheet) // the receipt of a sale, still open as the sale's own page comes
    await draw(h(ActionMenu, { items: things(), trigger: h('button', null, 'More') })); sheet.open = false; sheet.remove()
    await click(host.querySelector('button')); expect(row('copy')).not.toBeNull()
  })
  it('is nothing at all without things to do', async () => { await draw(h(ActionMenu, { items: [false, null], trigger: h('button', null, 'More') })); expect(host.innerHTML).toBe('') })
  it('opens under the right button, but leaves a field its own menu', async () => {
    await draw(h(RightMenu, { items: things(), children: [h('p', { key: 'p' }, 'A row'), h('input', { key: 'i' })] })); const right = async (on: Element) => { const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 50 }); await act(async () => { on.dispatchEvent(event) }); return event.defaultPrevented }
    expect(await right(host.querySelector('input')!)).toBe(false); expect(row('copy')).toBeNull(); expect(await right(host.querySelector('p')!)).toBe(true); expect(row('copy')).not.toBeNull()
  })
  it('a list open in a drawer keeps Escape to itself', async () => { const drawer = document.createElement('dialog'); drawer.innerHTML = '<div class="kit-pick"></div>'; expect(hasOpenPopup(drawer)).toBe(true); drawer.innerHTML = ''; expect(hasOpenPopup(drawer)).toBe(false) })
})

describe('tips', () => {
  const glass = { width: 1000, height: 600 }, size = { width: 100, height: 30 }
  it('stands beside what it speaks of and never on it', () => {
    for (const of of [{ left: 400, top: 300, right: 440, bottom: 330 }, { left: 0, top: 0, right: 40, bottom: 30 }, { left: 960, top: 570, right: 1000, bottom: 600 }, { left: 300, top: 5, right: 700, bottom: 595 }]) {
      const at = placeTip(of, size, glass); expect(at.left + size.width <= of.left || at.left >= of.right || at.top + size.height <= of.top || at.top >= of.bottom).toBe(true)
      expect(at.left).toBeGreaterThanOrEqual(0); expect(at.left + size.width).toBeLessThanOrEqual(glass.width); expect(at.top).toBeGreaterThanOrEqual(0); expect(at.top + size.height).toBeLessThanOrEqual(glass.height)
    }
  })
  it('writes keys as the machine has them', () => { expect(keysOf('Mod+K', true)).toEqual(['⌘', 'K']); expect(keysOf('Mod+Shift+k', false)).toEqual(['Ctrl', 'Shift', 'K']) })
  it('says the keys once, also where the title ends in them', () => {
    vi.useFakeTimers(); const stop = watchTips(); host.innerHTML = '<button aria-keyshortcuts="Control+K" title="Search (Ctrl K)"><svg></svg></button><button aria-keyshortcuts="E" title="Read (3 new)"><svg></svg></button>'
    const [search, read] = host.querySelectorAll('button'), tip = () => [...document.querySelector('.kit-tip[data-on]')!.childNodes].map((one) => one.textContent), over = (on: Element) => { on.dispatchEvent(new MouseEvent('pointerover', { bubbles: true })); vi.advanceTimersByTime(500) }
    over(search!); expect(tip()).toEqual(['Search', 'CtrlK']); over(read!); expect(tip()).toEqual(['Read (3 new)', 'E']); stop()
  })
  it('waits, then follows at once, and gives the page its title back', async () => {
    vi.useFakeTimers(); const stop = watchTips(); host.innerHTML = '<button title="Bold"><svg></svg></button><button title="Italic"><svg></svg></button><button title="Send">Send</button>'
    const buttons = host.querySelectorAll('button'), bold = buttons[0]!, italic = buttons[1]!, send = buttons[2]!, over = (on: Element) => on.dispatchEvent(new MouseEvent('pointerover', { bubbles: true })), tip = () => document.querySelector('.kit-tip[data-on]')?.textContent
    over(bold); expect(bold.hasAttribute('title')).toBe(false); expect(bold.getAttribute('aria-label')).toBe('Bold'); vi.advanceTimersByTime(390); expect(tip()).toBeUndefined(); vi.advanceTimersByTime(20); expect(tip()).toBe('Bold')
    over(italic); vi.advanceTimersByTime(1); expect(tip()).toBe('Italic'); expect(bold.getAttribute('title')).toBe('Bold'); expect(bold.hasAttribute('aria-label')).toBe(false)
    over(send); vi.advanceTimersByTime(500); expect(tip()).toBeUndefined() // the word is there already
    stop(); expect(send.getAttribute('title')).toBe('Send'); expect(document.querySelector('.kit-tip')).toBeNull()
  })
})
