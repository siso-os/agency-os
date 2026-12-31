// @vitest-environment jsdom
import { act, createElement as h, Fragment } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getLocale, LOCALE_STORAGE_KEY, setLocale, setLocaleStorageKey } from '../src/i18n/i18n.ts'
import { ArcMessagesProvider } from '../src/arc/lib/messages.ts'
import { Pagination } from '../src/arc/pagination/pagination.tsx'
import { AiAnswer } from '../src/ai-answer/ai-answer.tsx'
import { AgentRun } from '../src/agent-run/agent-run.tsx'
import { ChatThread } from '../src/chat-thread/chat-thread.tsx'
import { PeriodFilter } from '../src/period-filter/period-filter.tsx'
import { operatorLabel, periodLabel } from '../src/period-filter/period.ts'
import { registerStateMachines, StateChip } from '../src/state-chip/state-chip.tsx'
import { kitT } from '../src/i18n/kit.ts'
import { AskBox } from '../src/ask-box/ask-box.tsx'
import { SaveBar } from '../src/save-bar/save-bar.tsx'
import { ScanButton } from '../src/scan-button/scan-button.tsx'
import { NotificationBell } from '../src/notification-bell/notification-bell.tsx'
import { CommandPalette } from '../src/command/arc.tsx'

let host: HTMLDivElement, root: Root
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })))
  vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  Element.prototype.scrollIntoView = vi.fn()
  host = document.createElement('div'); document.body.append(host); root = createRoot(host)
  setLocale('vi')
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove(); setLocale('vi'); vi.unstubAllGlobals()
})
const switchTo = async (locale: 'vi' | 'en') => act(async () => setLocale(locale))
// A host's own state machine (the kit ships none): its words reuse the kit's state words.
registerStateMachines({ order: { done: { get label() { return kitT('state.completed') }, tone: 'ok', get means() { return kitT('state.completed') } } } })

describe('kit defaults follow the live locale without a provider', () => {
  it('switches visible defaults and accessible names while preserving caller words', async () => {
    const steps = [{ id: 'one', title: 'Caller step', status: 'waiting' as const }]
    const messages = [{ id: 'one', author: 'Caller', text: 'Caller message', at: new Date() }]
    await act(async () => root.render(h(Fragment, null,
      h(AiAnswer, { state: 'generating' }),
      h(AiAnswer, { state: 'complete', text: 'Caller answer', tools: [{ id: 'a', name: 'Caller tool' }], sources: [{ id: 'a', label: 'Caller source' }], onFeedback: () => {} }),
      h(AgentRun, { steps }),
      h(ChatThread, { messages, onSend: () => {}, typing: ['Caller'] }),
      h(PeriodFilter, { value: { grain: 'month', anchor: new Date(2026, 10, 9) }, onChange: () => {} }),
      h(StateChip, { machine: 'order', state: 'done' }),
      h(AskBox, { onAsk: () => {}, defaultOpen: true }),
      h(SaveBar, { dirty: true, onSave: () => {}, onReset: () => {} }),
      h(ScanButton, { onScan: () => {} }),
      h(NotificationBell, { items: [], label: 'Caller bell' }),
      h(CommandPalette, { items: [] }),
    )))
    expect(host.textContent).toContain('Đang soạn câu trả lời')
    expect(host.textContent).toContain('Tháng')
    await act(async () => (host.querySelector('.aa-chip') as HTMLButtonElement).click())
    await switchTo('en')
    for (const word of ['Preparing an answer', 'Used 1 tool', 'Steps', 'Month', 'Completed', 'Unsaved changes', 'Scan code', 'No results', 'Today', 'Caller typing']) expect(host.textContent, word).toContain(word)
    for (const word of ['Caller answer', 'Caller message', 'Caller tool', 'Caller source', 'Caller step']) expect(host.textContent).toContain(word)
    expect(host.querySelector('[aria-label="Helpful"]')).not.toBeNull()
    expect(host.querySelector('[aria-label="Caller bell"]')).not.toBeNull()
    expect(host.querySelector('textarea')?.placeholder).toBe('Write a message…')
    expect(host.querySelector('input[role="combobox"]')?.getAttribute('placeholder')).toBe('Search commands, pages or codes…')
    expect(host.querySelector('[data-state="done"]')?.getAttribute('title')).toBe('Completed')
    await switchTo('vi')
    expect(host.textContent).toContain('Đang soạn câu trả lời')
    expect(host.textContent).toContain('Hôm nay')
  })

  it('keeps overrides and updates Arc fallback words and module-level period labels', async () => {
    await act(async () => root.render(h(Fragment, null,
      h(AiAnswer, { state: 'generating', author: 'Custom author', generatingText: 'Custom wait' }),
      h(ScanButton, { onScan: () => {}, label: 'Custom scan' }),
      h(ArcMessagesProvider, { messages: { previousPage: 'Custom previous' }, children:
        h(Pagination, { page: 2, pageCount: 3, onPageChange: () => {} }),
      }),
    )))
    await switchTo('en')
    expect(host.textContent).toContain('Custom wait')
    expect(host.textContent).toContain('Custom author')
    expect(host.textContent).toContain('Custom scan')
    expect(host.querySelector('[aria-label="Custom previous"]')).not.toBeNull()
    expect(host.querySelector('[aria-label="Next page"]')).not.toBeNull()
    expect(host.querySelector('[aria-label="Page 3"]')).not.toBeNull()
    const period = { grain: 'quarter' as const, anchor: new Date(2026, 10, 9) }
    expect(periodLabel(period)).toBe('Q4/2026')
    expect(operatorLabel({ ...period, operator: 'before' })).toBe('Before Q4/2026')
    await switchTo('vi')
    expect(host.querySelector('[aria-label="Trang sau"]')).not.toBeNull()
    expect(periodLabel(period)).toBe('Quý 4/2026')
  })
})

describe('the language key is a host setting', () => {
  it('a host key: the language saved under it takes effect at once, and later choices are saved there', async () => {
    // A page's storage of its own: Node 25 and later own the global localStorage (undefined without
    // --localstorage-file), so jsdom's never reaches globalThis, where the kit reads it. afterEach unstubs it.
    const saved = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) => void saved.set(key, value),
      removeItem: (key: string) => void saved.delete(key),
    })
    localStorage.setItem('host.lang', 'en')
    await act(async () => setLocaleStorageKey('host.lang'))
    try {
      expect(getLocale()).toBe('en')
      await switchTo('vi')
      expect(localStorage.getItem('host.lang')).toBe('vi')
    } finally {
      setLocaleStorageKey(LOCALE_STORAGE_KEY)
      localStorage.removeItem('host.lang')
    }
  })
})
