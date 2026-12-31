// @vitest-environment jsdom
// Personal reminders, keyboard and refusal. The rows are real workspace notices.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ToastProvider } from '@siso-blocks/bos'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { ModulesContext } from '../workspace/src/modules.tsx'
import Panel from '../workspace/src/bell/panel.tsx'

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => { queueMicrotask(() => run(0)); return 1 })
  vi.stubGlobal('cancelAnimationFrame', () => {})
  setLocale('en')
})
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

it('keeps the News end separate from Needs you and withholds both for incomplete reads', async () => {
  const box = new Box(memorySource(), bare({ name: 'Test' }))
  const host = document.body.appendChild(document.createElement('div')), root = createRoot(host)
  const draw = (is: 'here' | 'lost') => act(async () => root.render(h(ToastProvider, null, h(BoxContext, { value: box }, h(ModulesContext, { value: [] }, h(Panel, { needs: { yours: [], agents: [], unread: [], is, said: '' }, onClose: () => {} }))))))
  try {
    await draw('lost')
    expect(host.querySelector('.lv-end')).toBeNull()
    await draw('here')
    expect(host.querySelector('[data-place="needs"]')).toBeTruthy()
    await act(async () => host.querySelectorAll<HTMLButtonElement>('header button')[1]!.click())
    expect(host.querySelector('[data-place="bell"]')?.textContent).toContain('No news yet.')
    await draw('lost')
    expect(host.querySelector('.lv-end')).toBeNull()
  } finally { await act(async () => root.unmount()); host.remove() }
})
