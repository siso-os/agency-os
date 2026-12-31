// @vitest-environment jsdom
// Reusable PhoneCardList part: renders desktop tables untouched, converts to 20-item paged single-column cards on phones,
// gives first 3 items eager priority, preserves inner button clicks, and lets users toggle back to the table.
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PhoneCardList, setLocale } from './desk-all.ts'

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

interface Item { id: string; name: string; price: string; state: string }
const ITEMS: Item[] = Array.from({ length: 25 }, (_, i) => ({
  id: `p-${i + 1}`,
  name: `Product ${i + 1}`,
  price: `${(i + 1) * 1000}`,
  state: i % 3 === 0 ? 'Low' : 'In stock',
}))

let host: HTMLDivElement
let root: Root
beforeEach(() => {
  setLocale('en')
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

const render = async (node: ReturnType<typeof createElement>) => {
  await act(async () => { root.render(node) })
}

describe('PhoneCardList (Item 5)', () => {
  it('renders the desktop table untouched when not on a phone', async () => {
    await render(
      createElement(PhoneCardList<Item>, {
        items: ITEMS,
        label: 'Products',
        phone: false,
        table: createElement('table', { 'data-desk-table': '' }, createElement('tbody')),
        renderCard: (item) => ({ key: item.id, title: item.name }),
      }),
    )
    expect(host.querySelector('table[data-desk-table]')).not.toBeNull()
    expect(host.querySelector('.ds-cards')).toBeNull()
  })

  it('renders 20-item paged cards on a phone, marks first 3 eager, and loads the rest on tap', async () => {
    const eagerFlags: boolean[] = []
    await render(
      createElement(PhoneCardList<Item>, {
        items: ITEMS,
        label: 'Products',
        phone: true,
        table: createElement('table', { 'data-desk-table': '' }),
        renderCard: (item, { eager }) => {
          eagerFlags.push(eager)
          return {
            key: item.id,
            title: item.name,
            aside: item.price,
            fields: [{ id: 'state', label: 'Status', value: item.state }],
          }
        },
      }),
    )
    expect(host.querySelector('table[data-desk-table]')).toBeNull()
    expect(host.querySelectorAll('.ds-card')).toHaveLength(20)
    expect(eagerFlags.slice(0, 5)).toEqual([true, true, true, false, false])

    const more = host.querySelector<HTMLButtonElement>('.ds-cards-more')!
    expect(more.textContent).toContain('Load 5 more (5 left)')
    await act(async () => { more.click() })
    expect(host.querySelectorAll('.ds-card')).toHaveLength(25)
    expect(host.querySelector('.ds-cards-more')).toBeNull()
  })

  it('toggles between cards and table view on a phone, and works in Vietnamese', async () => {
    setLocale('vi')
    await render(
      createElement(PhoneCardList<Item>, {
        items: ITEMS.slice(0, 3),
        label: 'Sản phẩm',
        phone: true,
        table: createElement('table', { 'data-desk-table': '' }),
        renderCard: (item) => ({ key: item.id, title: item.name }),
      }),
    )
    const toTable = host.querySelector<HTMLButtonElement>('.ds-cards-toggle')!
    expect(toTable.textContent).toContain('Mở dạng bảng')
    await act(async () => { toTable.click() })
    expect(host.querySelector('table[data-desk-table]')).not.toBeNull()
    const toCards = host.querySelector<HTMLButtonElement>('.ds-cards-toggle')!
    expect(toCards.textContent).toContain('Xem dạng thẻ')
    await act(async () => { toCards.click() })
    expect(host.querySelectorAll('.ds-card')).toHaveLength(3)
  })

  it('triggers onOpen on card tap without firing when an inner action button is pressed', async () => {
    const opened = vi.fn(), acted = vi.fn()
    await render(
      createElement(PhoneCardList<Item>, {
        items: ITEMS.slice(0, 1),
        label: 'Products',
        phone: true,
        table: createElement('table'),
        renderCard: (item) => ({
          key: item.id,
          title: item.name,
          onOpen: () => opened(item.id),
          actions: createElement('button', { type: 'button', 'data-act': '', onClick: () => acted(item.id) }, 'Act'),
        }),
      }),
    )
    await act(async () => { host.querySelector<HTMLButtonElement>('button[data-act]')!.click() })
    expect(acted).toHaveBeenCalledWith('p-1')
    expect(opened).not.toHaveBeenCalled()
    await act(async () => { host.querySelector<HTMLElement>('.ds-card-title')!.click() })
    expect(opened).toHaveBeenCalledWith('p-1')
  })
})
