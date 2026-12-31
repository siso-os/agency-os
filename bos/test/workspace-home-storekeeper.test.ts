// @vitest-environment jsdom
// The two cards of the first page that are made of orders, as each job sees them: how many wait is for whoever makes them ready,
// what they are worth together is for whoever sells or keeps the books.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it } from 'vitest'
import { setLocale } from '@siso-blocks/bos/ui'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, Role } from '../workspace/src/base/model.ts'
import { Out, Sold } from '../workspace/src/orders/card.tsx'
import { draftOf } from '../workspace/src/roles/ready.ts'

const NOW = Date.now(), none = { all: () => [] } as unknown as Pick<Box, 'all'>
async function cards(job: 'warehouse' | 'desk') {
  const held: Held = {
    house: [{ id: 'house', name: 'Tiệm', mark: 'Store', look: 'moss', mode: 'light', currency: 'VND', zone: 'UTC', lang: 'vi', ground: '', places: [], me: 'hung' }],
    person: [{ id: 'owner', name: 'Trần Minh Đức', role: 'Chủ', team: '', email: '', access: 'owner', presence: 'here' }, { id: 'hung', name: 'Võ Hùng', role: 'Kho', team: '', email: '', access: 'member', roles: [job], presence: 'here' }],
    role: [{ ...draftOf(none, job, true), id: job, order: 1, by: 'owner', at: NOW } satisfies Role],
    order: [{ id: 'o1', number: 'o1', state: 'confirmed', currency: 'VND', who: 'Khách', by: 'owner', at: NOW, lines: [{ id: 'l1', words: 'Ghế', count: 1, price: 5_000_000, tax: '0' }], steps: [{ id: 's1', to: 'confirmed', by: 'owner', at: NOW }] }],
  }
  setLocale('vi')
  const box = new Box(memorySource(), held), host = document.body.appendChild(document.createElement('div')), root = createRoot(host)
  box.me = 'hung'
  await act(async () => root.render(h(BoxContext, { value: box }, h(Sold), h(Out))))
  const says = [...host.querySelectorAll('.ws-card')].map((one) => one.textContent ?? '')
  await act(async () => root.unmount()); host.remove()
  return { takings: says.some((one) => one.includes('bán hôm nay')), waiting: says.some((one) => one.includes('đơn cần gửi')) }
}

it('tells a storekeeper how many orders wait, and not what the shop took', async () => {
  expect(await cards('warehouse')).toEqual({ takings: false, waiting: true })
  expect(await cards('desk')).toEqual({ takings: true, waiting: true })
})
