// @vitest-environment jsdom
// origin: siso build. Core finish flows hand staff a NextStep summary card with the primary next action focused:
//   - Cash Write: after posting an entry, shows NextStep with amount + "Write another" / "Close"
//   - Customers Collect: after taking payment, shows NextStep with amount + receipts + "Close" / "Take more"
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { ToastProvider, setLocale } from '@siso-blocks/ui'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Order, Row, Table } from '../workspace/src/base/model.ts'
import { Write } from '../workspace/src/cash/write.tsx'
import { Collect } from '../workspace/src/customers/collect.tsx'

let cleanups: (() => void)[] = []

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  setLocale('en')
})

afterEach(() => {
  for (const fn of cleanups) fn()
  cleanups = []
  document.body.replaceChildren()
  setLocale('en')
})

function setInput(input: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
  input.dispatchEvent(new Event('change', { bubbles: true }))
}

async function mount(box: Box, element: ReturnType<typeof createElement>) {
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  cleanups.push(() => { act(() => root.unmount()); host.remove() })
  await act(async () => {
    root.render(createElement(ToastProvider, null, createElement(BoxContext.Provider, { value: box }, element)))
  })
  return { host }
}

describe('NextStep on core finish flows', () => {
  it('Cash Write renders NextStep after saving, lets staff write another or close', async () => {
    const base = bare({ name: 'Shop', currency: 'VND', lang: 'vi' }, { id: 'ann', name: 'Ann' })
    setLocale('vi')
    const box = new Box(memorySource(), base)
    box.me = 'ann'
    const onClose = vi.fn()
    const { host } = await mount(box, createElement(Write, { onClose }))

    // Fill VND amount via MoneyBox (auto-groups to 250.000) and pick a category heap
    const moneyInput = host.querySelector<HTMLInputElement>('.ws-buy-money input')!
    await act(async () => { setInput(moneyInput, '250000') })
    expect(moneyInput.value).toBe('250.000')

    // Open SearchSelect for category and pick the first available option
    const combo = host.querySelector<HTMLInputElement>('input[role="combobox"]')!
    await act(async () => { combo.focus(); combo.click() })
    const firstOption = document.querySelector<HTMLElement>('[role="option"]')
    expect(firstOption).toBeTruthy()
    await act(async () => { firstOption!.click() })

    const submit = host.querySelector<HTMLButtonElement>('button[type="submit"]')!
    expect(submit.disabled).toBe(false)
    await act(async () => { submit.click() })

    // NextStep appears instead of immediately slamming the drawer shut
    expect(onClose).not.toHaveBeenCalled()
    const next = host.querySelector('.ds-next')
    expect(next).toBeTruthy()
    expect(next!.textContent).toContain('Đã ghi')
    expect(next!.textContent).toContain('250.000')

    // Clicking "Ghi thêm" resets for another entry; clicking "Đóng" calls onClose
    const anotherBtn = [...next!.querySelectorAll('button')].find((b) => b.textContent?.includes('Ghi thêm'))!
    const closeBtn = [...next!.querySelectorAll('button')].find((b) => b.textContent?.includes('Đóng'))!
    expect(anotherBtn).toBeTruthy()
    expect(closeBtn).toBeTruthy()

    await act(async () => { closeBtn.click() })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('Customers Collect formats VND via MoneyBox and renders NextStep after recording payment', async () => {
    setLocale('vi')
    const buyers: Table = {
      id: 'buyers', name: 'Customers', one: 'Customer', icon: 'Users', order: 1, by: 'ann', at: 1, views: [],
      fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'phone', name: 'Phone', type: 'phone' }],
    } as unknown as Table
    const buyer: Row = { id: 'cust1', table: 'buyers', order: 1, values: { name: 'Lan', phone: '0901234567' }, by: 'ann', at: 1, made: 1 }
    const order: Order = {
      id: 'ord1', number: 'DH-101', who: 'Lan', row: 'cust1', state: 'confirmed', currency: 'VND', steps: [],
      lines: [{ id: 'l1', words: 'Chair', count: 1, price: 1_500_000, tax: '0' }], by: 'ann', at: 1,
    }
    const base = bare({ name: 'Shop', currency: 'VND', lang: 'vi' }, { id: 'ann', name: 'Ann' })
    const box = new Box(memorySource(), { ...base, table: [buyers], row: [buyer], order: [order] })
    box.me = 'ann'

    const onClose = vi.fn()
    const { host } = await mount(box, createElement(Collect, { row: 'cust1', name: 'Lan', onClose }))

    const moneyInput = host.querySelector<HTMLInputElement>('.ws-buy-money input')!
    await act(async () => { setInput(moneyInput, '500000') })
    expect(moneyInput.value).toBe('500.000')

    const submit = host.querySelector<HTMLButtonElement>('button[type="submit"]')!
    await act(async () => { submit.click() })

    const next = host.querySelector('.ds-next')
    expect(next).toBeTruthy()
    expect(next!.textContent).toContain('500.000')
    expect(host.textContent).toContain('DH-101')
    expect(onClose).not.toHaveBeenCalled()

    const closeBtn = [...next!.querySelectorAll('button')].find((b) => b.textContent?.includes('Đóng'))!
    await act(async () => { closeBtn.click() })
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
