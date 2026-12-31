// @vitest-environment jsdom
// A sweep must never acknowledge an alarm. The phone retries failed deliveries only while it is unread.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import { ToastProvider } from '@siso-blocks/bos'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { ModulesContext } from '../workspace/src/modules.tsx'
import Panel from '../workspace/src/bell/panel.tsx'

afterEach(() => vi.unstubAllGlobals())
it('marks only the shown routine news, leaving alarms and the next page unread', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  setLocale('en')
  const box = new Box(memorySource(), bare({ name: 'Test' })), now = Date.now()
  for (let i = 0; i <= 32; i++) box.put('notice', { id: String(i), to: box.me, by: box.me, words: 'Update ' + i, at: now - i, alarm: i === 1 || i === 32 ? 'now' : undefined })
  const host = document.body.appendChild(document.createElement('div')), root = createRoot(host)
  try {
    await act(async () => root.render(h(ToastProvider, null, h(BoxContext, { value: box }, h(ModulesContext, { value: [] }, h(Panel, { needs: { yours: [], agents: [], unread: [], is: 'here', said: '' }, onClose: () => {} }))))))
    const press = async (selector: string) => { await act(async () => host.querySelector<HTMLButtonElement>(selector)!.click()) }
    expect(host.querySelectorAll('[data-news]')).toHaveLength(30)
    expect(host.querySelector('[data-news]')?.getAttribute('data-news')).toBe('1')
    expect(host.querySelector('[data-news="32"] .bos-swipe')).toBeNull()
    await press('.ws-news-tools button:last-child')
    expect(host.querySelector('[data-news="1"] input')).toBeNull()
    await press('[data-news="0"] input')
    await press('[data-news="3"] input')
    await act(async () => { box.put('notice', { id: 'arrival', to: box.me, by: box.me, at: now + 1, words: 'New arrival' }) })
    const mark = [...host.querySelectorAll('button')].find((button) => /Mark .*read/i.test(button.textContent!))!
    expect(mark.textContent).toContain('2')
    await act(async () => mark.click())
    expect(box.one('notice', 'arrival')?.read).toBeFalsy()
    expect(box.one('notice', '2')?.read).toBeFalsy()
    expect(box.one('notice', '3')?.read).toBe(true)
    expect(box.one('notice', '0')?.read).toBe(true)
    expect.soft(box.one('notice', '31')?.read, 'beyond the first 30').toBeFalsy()
    expect.soft(box.one('notice', '1')?.read, 'visible alarm').toBeFalsy()
    expect.soft(box.one('notice', '32')?.read, 'older failed alarm').toBeFalsy()
    await act(async () => { box.patch('notice', '3', { words: 'Changed elsewhere' }) })
    await press('.ws-news-status button')
    expect(box.one('notice', '0')?.read).toBeFalsy()
    expect(box.one('notice', '3')?.read).toBe(true)
    await press('.bos-more button')
    expect(host.querySelector('[data-news="31"]')).toBeTruthy()
  } finally { await act(async () => root.unmount()); host.remove() }
})
