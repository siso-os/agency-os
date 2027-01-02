// @vitest-environment jsdom
// UI verification for read-only specialist lane & human-escalation routing badges in DraftBar.
// Ensures idiomatic VI + EN copy, zero raw <select>, and strict draft-only / zero auto-send behavior.
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { ToastProvider, setLocale } from '@siso-blocks/ui'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Lang, Thread, Turn } from '../workspace/src/base/model.ts'
import { ACTION_LABELS, LANE_LABELS } from '../workspace/src/inbox/agent-router.ts'
import { DraftBar } from '../workspace/src/inbox/draft-bar.tsx'

const NOW_MS = 1_767_340_800_000
let cleanups: Array<() => void> = []

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  setLocale('vi')
})

afterEach(() => {
  for (const fn of cleanups.splice(0)) fn()
})

async function renderDraftBar(lang: Lang, messageText: string) {
  const box = new Box(memorySource(), bare({ name: 'Tiệm Mẫu', lang, currency: 'VND' }))
  const thread: Thread = {
    id: `th-ui-${lang}`,
    wire: 'messenger',
    who: { name: 'Khách Thử', user: 'u-test-ui' },
    state: 'open',
    read: {},
    at: NOW_MS,
    made: NOW_MS,
  }
  const turns: Turn[] = [{ id: `t-ui-${lang}`, thread: thread.id, way: 'in', by: '', at: NOW_MS, words: messageText }]
  box.put('thread', thread)
  box.put('turn', turns[0]!)

  let usedText = ''
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  cleanups.push(() => {
    act(() => root.unmount())
    host.remove()
  })

  await act(async () => {
    root.render(
      createElement(
        BoxContext.Provider,
        { value: box },
        createElement(
          ToastProvider,
          null,
          createElement(DraftBar, {
            thread,
            turns,
            hasOrders: false,
            onUse: (txt) => {
              usedText = txt
            },
          }),
        ),
      ),
    )
  })

  return { host, getUsedText: () => usedText, box }
}

describe('DraftBar read-only routing badge UI', () => {
  it('renders idiomatic Vietnamese wholesale escalation badge with zero raw <select> and zero auto-send', async () => {
    const { host, getUsedText, box } = await renderDraftBar(
      'vi',
      'Mình muốn nhập sỉ 100 bộ làm đại lý, chiết khấu thêm được không?',
    )

    const badge = host.querySelector('.ws-route-badge')
    expect(badge).not.toBeNull()
    expect(badge?.getAttribute('data-lane')).toBe('wholesale_vip')
    expect(badge?.getAttribute('data-escalate')).toBe('true')
    expect(badge?.textContent).toContain(LANE_LABELS.wholesale_vip.vi)
    expect(badge?.textContent).toContain(ACTION_LABELS.escalate_owner_approval.vi)
    expect(host.querySelectorAll('select').length).toBe(0)
    expect(getUsedText()).toBe('')
    expect(box.all('turn').filter((t) => t.way === 'out').length).toBe(0)
  })

  it('renders calm non-escalated English sales badge for standard stock inquiry', async () => {
    setLocale('en')
    const { host, getUsedText } = await renderDraftBar(
      'en',
      'Is the pendant lamp DT-01 in stock and what is the price?',
    )

    const badge = host.querySelector('.ws-route-badge')
    expect(badge).not.toBeNull()
    expect(badge?.getAttribute('data-lane')).toBe('sales_catalog')
    expect(badge?.hasAttribute('data-escalate')).toBe(false)
    expect(badge?.textContent).toContain(LANE_LABELS.sales_catalog.en)
    expect(host.querySelectorAll('select').length).toBe(0)
    expect(getUsedText()).toBe('')
  })
})
