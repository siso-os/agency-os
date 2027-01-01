// @vitest-environment jsdom
// origin: siso build. The "How to do this" / "Cách làm việc này" drawer in SideFrame:
//   - pages stay prose-free while the drawer is shut (<HelpNote> and <HelpField> render nothing on the page),
//   - clicking "How to do this" / "Cách làm việc này" opens the screen guide in EN or VI and portals the page's notes inside,
//   - switching screens closes the drawer cleanly.
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { setLocale } from '@siso-blocks/ui'
import { HelpField, HelpNote } from '@siso-blocks/bos/desk'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Lang } from '../workspace/src/base/model.ts'
import SideFrame from '../workspace/src/shell/side.tsx'

let cleanups: (() => void)[] = []

function stubMatchMedia(mobile = false) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: query.includes('max-width: 767') ? mobile : false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  })
}

function stubDialog() {
  const proto = HTMLDialogElement.prototype as unknown as {
    showModal?: () => void
    close?: () => void
  }
  if (!proto.showModal) {
    proto.showModal = function showModal(this: HTMLDialogElement) {
      this.setAttribute('open', '')
    }
  }
  if (!proto.close) {
    proto.close = function close(this: HTMLDialogElement) {
      this.removeAttribute('open')
    }
  }
}

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  setLocale('en')
  stubMatchMedia(false)
  stubDialog()
})

afterEach(() => {
  for (const fn of cleanups) fn()
  cleanups = []
  document.body.replaceChildren()
  setLocale('en')
})

const PLACES = [
  { id: 'orders', label: 'Orders', href: '#/orders', icon: createElement('span', null, 'O') },
  { id: 'cash', label: 'Cash book', href: '#/cash', icon: createElement('span', null, 'C') },
]

function frameProps(current: string) {
  return {
    brand: { name: 'Atelier', href: '#/' },
    places: PLACES,
    current,
    account: { person: { name: 'Linh', line: 'Owner' }, items: [] },
    onFind: () => {},
    onWrong: () => {},
    ask: { open: false, onToggle: () => {} },
  }
}

function makeBox(lang: Lang) {
  const box = new Box(memorySource(), bare({ name: 'Atelier', lang }, { id: 'ann', name: 'Linh' }))
  box.me = 'ann'
  return box
}

async function mount(box: Box, element: ReturnType<typeof createElement>) {
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  cleanups.push(() => { act(() => root.unmount()); host.remove() })
  await act(async () => { root.render(createElement(BoxContext.Provider, { value: box }, element)) })
  return { host, root, rerender: async (next: ReturnType<typeof createElement>) => { await act(async () => { root.render(createElement(BoxContext.Provider, { value: box }, next)) }) } }
}

/** The steps and drawer come once the lazy LearnDrawer opens. */
const drawerOf = () => vi.waitFor(async () => {
  await act(async () => {})
  const dialog = document.querySelector<HTMLElement>('[role="dialog"], dialog[open]')
  expect(dialog).toBeTruthy()
  expect(dialog!.querySelectorAll('.ln-steps li').length).toBeGreaterThanOrEqual(3)
  return dialog!
}, { timeout: 5_000 })

describe('SideFrame "How to do this" / "Cách làm việc này" drawer and HelpNote portal', () => {
  it('keeps HelpNote and HelpField off the page while shut, then portals them alongside the guide when opened', async () => {
    const box = makeBox('en')
    const page = createElement(
      'div',
      null,
      createElement(HelpNote, { children: 'Orders are sorted longest-waiting first.' }),
      createElement(HelpField, { name: 'Status', children: 'Shows what needs action next.' }),
      createElement('p', null, 'Live order work'),
    )
    const { host, rerender } = await mount(box, createElement(SideFrame, { ...frameProps('orders'), children: page }))

    expect(host.textContent).toContain('Live order work')
    expect(document.body.textContent).not.toContain('Orders are sorted longest-waiting first.')
    expect(document.body.textContent).not.toContain('Shows what needs action next.')

    const helpBtn = [...host.querySelectorAll('button')].find((b) => b.textContent?.includes('How to do this'))
    expect(helpBtn).toBeTruthy()
    expect(helpBtn!.getAttribute('aria-expanded')).toBe('false')

    await act(async () => { helpBtn!.click() })
    expect(helpBtn!.getAttribute('aria-expanded')).toBe('true')
    const dialog = await drawerOf()
    expect(dialog.textContent).toContain('How to do this · Orders')
    await vi.waitFor(() => {
      expect(dialog.textContent).toContain('Orders are sorted longest-waiting first.')
      expect(dialog.textContent).toContain('Status Shows what needs action next.')
    })

    // Switching screens closes the guide drawer automatically so prose never lingers.
    await rerender(createElement(SideFrame, { ...frameProps('cash'), children: page }))
    expect(helpBtn!.getAttribute('aria-expanded')).toBe('false')
    expect(document.body.textContent).not.toContain('Orders are sorted longest-waiting first.')
  })

  it('speaks Vietnamese ("Cách làm việc này") and renders the phone top-bar help trigger', async () => {
    setLocale('vi')
    stubMatchMedia(true)
    const box = makeBox('vi')
    const { host } = await mount(
      box,
      createElement(
        SideFrame,
        {
          ...frameProps('cash'),
          children: createElement(HelpNote, { children: 'Dòng đã ghi không bị xoá mất.' }),
        },
      ),
    )
    const helpBtn = host.querySelector<HTMLButtonElement>('button[aria-label="Cách làm việc này"]')
    expect(helpBtn).toBeTruthy()
    expect(document.body.textContent).not.toContain('Dòng đã ghi không bị xoá mất.')

    await act(async () => { helpBtn!.click() })
    const dialog = await drawerOf()
    expect(dialog.textContent).toContain('Cách làm việc này')
    await vi.waitFor(() => {
      expect(dialog.textContent).toContain('Dòng đã ghi không bị xoá mất.')
    })
  })
})
