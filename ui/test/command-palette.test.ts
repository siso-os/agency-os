// The command palette by its keys (ui/src/command/arc.tsx): the best row is lit from the start, an answer is given on the row and only on purpose,
// and the way on (`last`) can always be reached.
// @vitest-environment jsdom
import { act, createElement as h } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CommandPalette, type CommandItem, type CommandPaletteProps } from '../src/command/arc.tsx'

let host: HTMLDivElement, root: Root
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })))
  vi.useFakeTimers()
  host = document.createElement('div'); document.body.append(host); root = createRoot(host)
})
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.useRealTimers(); vi.unstubAllGlobals() })

const show = (props: CommandPaletteProps) => act(async () => root.render(h(CommandPalette, props)))
const field = () => host.querySelector<HTMLInputElement>('[role=combobox]')!
const key = (name: string, more: KeyboardEventInit = {}, on: Element = field()) => act(async () => { on.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...more })) })
const lit = () => host.querySelector('[role=option][aria-selected=true] strong')?.textContent
const rows = () => [...host.querySelectorAll('[role=option]:not([aria-hidden])')].map((one) => one.querySelector('strong')!.textContent)
const ITEMS: CommandItem[] = [{ id: 'a', label: 'Orders', group: 'Open' }, { id: 'b', label: 'New order', group: 'Open' }, { id: 'c', label: 'Lena · 1033', group: 'Orders' }]

describe('the lit row', () => {
  it('is the first one from the start, and Enter opens what is lit', async () => {
    const onSelect = vi.fn(); await show({ items: ITEMS, given: true, onSelect })
    expect(lit()).toBe('Orders'); expect(field().getAttribute('aria-activedescendant')).toBe(host.querySelector('[aria-selected=true]')!.id)
    await key('ArrowDown'); await key('Enter')
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(ITEMS[1])
  })
  it('goes round at both ends', async () => { await show({ items: ITEMS, given: true }); await key('ArrowUp'); expect(lit()).toBe('Lena · 1033'); await key('ArrowDown'); expect(lit()).toBe('Orders') })
  it('is the first one again after other words', async () => {
    await show({ items: ITEMS, given: true, query: 'o' }); await key('ArrowDown')
    const type = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!, onQueryChange = vi.fn()
    await show({ items: ITEMS, given: true, query: 'o', onQueryChange }); await act(async () => { type.call(field(), 'or'); field().dispatchEvent(new Event('input', { bubbles: true })) })
    expect(onQueryChange).toHaveBeenCalledWith('or'); expect(lit()).toBe('Orders')
  })
  it('leaves the keys to a word that is still being put together', async () => { const onSelect = vi.fn(); await show({ items: ITEMS, given: true, onSelect }); await key('Enter', { isComposing: true }); await key('ArrowDown', { isComposing: true }); expect(onSelect).not.toHaveBeenCalled(); expect(lit()).toBe('Orders') })
  it('passes faces beside each other in one step, and goes along them with left and right', async () => {
    const faces = ['Ana', 'Ben', 'Cho'].map((label) => ({ id: label, label, group: 'People' }))
    await show({ items: [ITEMS[0]!, ...faces, ITEMS[2]!], given: true, groups: { People: { look: 'faces' } } })
    await key('ArrowDown'); expect(lit()).toBe('Ana'); await key('ArrowRight'); expect(lit()).toBe('Ben'); await key('ArrowDown'); expect(lit()).toBe('Lena · 1033'); await key('ArrowUp'); expect(lit()).toBe('Ana')
  })
})

describe('answers on the row', () => {
  const asks = (yes: (id: string) => void, no: (id: string) => void, ids: string[]): CommandItem[] => ids.map((id) => ({ id, label: `Ask ${id}`, group: 'Needs you', actions: [{ id: 'no', label: 'No', run: () => no(id) }, { id: 'yes', label: 'Yes', yes: true, run: () => yes(id) }] }))
  it('say yes with Ctrl Enter; the row folds, the next one is lit, and cannot be answered by the same press', async () => {
    let left = ['1', '2', '3']; const yes = vi.fn((id: string) => { left = left.filter((one) => one !== id) }), no = vi.fn()
    await show({ items: asks(yes, no, left), given: true }); await key('Enter', { ctrlKey: true }); await show({ items: asks(yes, no, left), given: true })
    expect(yes).toHaveBeenCalledExactlyOnceWith('1'); expect(lit()).toBe('Ask 2'); expect(rows()).toEqual(['Ask 2', 'Ask 3']); expect(host.querySelectorAll('[aria-hidden=true][role=option]')).toHaveLength(1)
    await key('Enter', { ctrlKey: true }); expect(yes).toHaveBeenCalledTimes(1)
    await act(async () => { vi.advanceTimersByTime(500) }); expect(host.querySelectorAll('[role=option]')).toHaveLength(2)
    await key('Enter', { ctrlKey: true }); expect(yes).toHaveBeenLastCalledWith('2'); expect(no).not.toHaveBeenCalled()
  })
  it('say no only from its own button, one key to the right', async () => {
    const yes = vi.fn(), no = vi.fn(); await show({ items: asks(yes, no, ['1']), given: true })
    for (const one of ['n', 'N', 'Backspace', 'Delete']) await key(one)
    expect(no).not.toHaveBeenCalled()
    await key('ArrowRight'); expect(document.activeElement?.textContent).toBe('No'); expect(document.activeElement?.getAttribute('aria-label')).toBe('No: Ask 1')
    await act(async () => { (document.activeElement as HTMLButtonElement).click() }); expect(no).toHaveBeenCalledExactlyOnceWith('1')
  })
  it('a second press of the same yes opens nothing: the row that moved up waits a moment', async () => {
    const onSelect = vi.fn(), yes = vi.fn(); await show({ items: asks(yes, () => {}, ['1', '2']), given: true, onSelect })
    await key('Enter', { ctrlKey: true }); await show({ items: asks(yes, () => {}, ['2']), given: true, onSelect }); await key('Enter')
    await act(async () => { (host.querySelector('[role=option]:not([aria-hidden=true])') as HTMLButtonElement).click() }); expect(onSelect).not.toHaveBeenCalled()
    await act(async () => { vi.advanceTimersByTime(500) }); await key('Enter'); expect(onSelect).toHaveBeenCalledOnce()
  })
  it('a row that has to be read first is opened by its button, and does not fold', async () => {
    const onSelect = vi.fn(), run = vi.fn()
    await show({ items: [{ id: '1', label: 'Read me', actions: [{ id: 'open', label: 'Open', opens: true, run }] }], given: true, onSelect })
    const button = [...host.querySelectorAll('button')].find((one) => one.getAttribute('aria-label') === 'Open: Read me')!
    await act(async () => { button.click() }); expect(onSelect).toHaveBeenCalledOnce(); expect(run).not.toHaveBeenCalled(); expect(host.querySelectorAll('[role=option][aria-hidden=true]')).toHaveLength(0)
  })
  it('stand outside the list, which holds nothing but what can be opened', async () => { await show({ items: asks(() => {}, () => {}, ['1']), given: true }); expect(host.querySelector('[role=listbox] [role=group] [data-yes]')).toBeNull(); expect(host.querySelector('[data-yes]')).not.toBeNull() })
})

describe('the way on', () => {
  const last: CommandItem = { id: 'ask', plain: true, label: 'Ask “order”' }
  it('stands last, whatever is found, and Shift Enter takes it from anywhere', async () => {
    const onSelect = vi.fn(); await show({ items: ITEMS, given: true, last, onSelect, query: 'order' }); expect(rows().at(-1)).toBe('Ask “order”')
    await key('Enter', { shiftKey: true }); expect(onSelect).toHaveBeenCalledExactlyOnceWith(last)
  })
  it('is lit where nothing is found, so Enter is never an end', async () => { const onSelect = vi.fn(); await show({ items: [], given: true, last, onSelect, query: 'order' }); expect(lit()).toBe('Ask “order”'); await key('Enter'); expect(onSelect).toHaveBeenCalledWith(last) })
  it('marks the letters in what was found, and not in the asker’s own words', async () => { await show({ items: ITEMS, given: true, last, query: 'order' }); expect([...host.querySelectorAll('mark')].map((one) => one.textContent)).toEqual(['Order', 'order']) })
})

describe('actions that keep the result', () => {
  it('cannot run on the next match if the selected record disappears', async () => {
    const run = vi.fn(), onSelect = vi.fn(), actionsFor = (item: CommandItem) => [{ id: 'take', label: 'Take', yes: true, run: () => run(item.id) }]
    const props = { given: true, query: 'order', actionsFor, onSelect }
    await show({ ...props, items: ITEMS })
    await key('ArrowDown')
    await show({ ...props, items: [ITEMS[0]!, ITEMS[2]!] })
    expect(lit()).toBeUndefined()
    await key('Enter', { ctrlKey: true })
    await key('Enter')
    expect(run).not.toHaveBeenCalled()
    expect(onSelect).not.toHaveBeenCalled()
    await key('ArrowDown')
    await key('Enter', { ctrlKey: true })
    expect(run).toHaveBeenCalledExactlyOnceWith('a')
    expect(lit()).toBe('Orders')
    expect(field().value).toBe('order')
  })
})
