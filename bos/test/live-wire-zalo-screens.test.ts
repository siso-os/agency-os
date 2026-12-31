// @vitest-environment jsdom
// What the settings show of a card that goes to Zalo: how it looks there, where nothing can be pressed, and what it is called in the list of what went.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { setLocale, ToastProvider } from '@siso-blocks/ui'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import type { Source } from '../workspace/src/base/model.ts'
import { Chats } from '../workspace/src/chat/chats.tsx'
import type { ChatWay } from '../workspace/src/chat/names.ts'
import { USUAL, type Sending, type SendRow, type SendWay } from '../workspace/src/send/names.ts'
import Outlet from '../workspace/src/send/send.tsx'

let at: HTMLElement, root: ReturnType<typeof createRoot>
beforeEach(() => { Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true); setLocale('vi'); at = document.body.appendChild(document.createElement('div')); root = createRoot(at) })
afterEach(async () => { await act(async () => { root.unmount() }); at.remove() })
async function show(page: () => unknown, more: Partial<Source>, from: ChatWay[] = []) {
  const held = bare({}, { id: 'ann', name: 'Ann' }), box = new Box(Object.assign(memorySource(), more) as Source, { ...held, house: held.house!.map((one) => ({ ...one, lang: 'vi' as const, currency: 'VND', chats: { from } })) })
  await act(async () => { root.render(h(ToastProvider, null, h(BoxContext, { value: box }, h(page as () => null)))) })
}
const shown = () => at.querySelector('.ws-chats-shown')!, chats = { list: async () => ({ ways: [], mine: [] }) } as unknown as Source['chats']

it('shows a card with numbers where Zalo is the only chat, and with buttons where another one draws them, in the money of the house', async () => {
  await show(Chats, { chats }, ['zalo'])
  expect(shown().textContent).toContain('Trả lời bằng số:\n101 = Duyệt\n102 = Không'); expect(shown().querySelectorAll('footer')).toHaveLength(0)
  expect(shown().textContent).toMatch(/1\.200\.000/); expect(shown().textContent).not.toMatch(/The Mill|€/)
  await show(Chats, { chats }, ['zalo', 'telegram'])
  expect(shown().textContent).not.toContain('101 ='); expect([...shown().querySelectorAll('footer span')].map((one) => one.textContent)).toEqual(['Duyệt', 'Không'])
})
it('calls a card by the chat it went to', async () => {
  const row = (way: SendWay): SendRow => ({ id: way, way, kind: 'card', to: '', state: 'sent', at: Date.now(), went: Date.now(), tries: 1 }), now: Sending = { rules: USUAL, ways: [], waits: 0, needs: [], last: (['zalo', 'whatsapp', 'telegram'] as const).map(row), stopped: 0 }
  await show(Outlet, { sending: { list: async () => now } as unknown as Source['sending'] })
  expect([...at.querySelectorAll('ol li span:first-of-type small')].map((one) => one.textContent)).toEqual(['Zalo, gửi cho người của bạn', 'WhatsApp', 'Telegram, gửi cho bạn'])
})
