// Two independent sessions on the actual SQLite server. Render the queue from what the recipient got.
// Node's own modules answer and a page draws: the page is made here, for a file marked jsdom has no node:sqlite on every Node.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import { ToastProvider } from '@siso-blocks/ui'
import { bare, HOUSE } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { newId, type Held, type Order, type Person, type Role } from '../workspace/src/base/model.ts'
import { dayIn } from '../workspace/src/calendar/clock.ts'
import { List } from '../workspace/src/orders/list.tsx'
import { pickups, place, resolve, type Choices, type Question } from '../workspace/src/yours/choices.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'

await vi.hoisted(async () => { const { builtinEnvironments } = await import('vitest/runtime'); await builtinEnvironments.jsdom.setup(globalThis, {}) })
const role: Role = { id: 'packing', name: 'Packing', icon: 'Boxes', order: 1, opens: ['orders'], parts: { orders: { sees: 'all' } }, tables: {}, by: 'owner', at: 1 }
const staff: Person = { id: 'counter', name: 'Counter', role: '', team: '', email: '', access: 'member', roles: [role.id] }
const rule: Question = { show: 'all', q: '', heap: '', before: '16:00', view: 'tickets' }
const mine: Choices = { 'app.mode': { v: 1, value: 'dark' }, 'app.spacing': { v: 1, value: 'close' }, 'home.pin.a': { v: 1, value: rule }, 'home.order.desk': { v: 1, value: ['pin-a', 'needs'] } }
const order: Order = { id: 'a', who: 'Green Lane', number: 'P12', lines: [{ id: '1', words: 'Tea', count: 1, price: 732891, tax: '0' }], at: 1, by: 'owner', currency: 'USD', steps: [], state: 'confirmed', day: dayIn(Date.now(), 'UTC'), time: '15:59', placed: { way: '', pickup: true, pay: 'delivery', phone: '', thread: '', lang: 'en' } }
const first = (): Held => {
  const initial = bare({ mode: 'light', zone: 'UTC' }, { id: 'owner' })
  return { ...initial, person: [...initial.person!, staff], role: [role], order: [order], bill: [{ id: 'bill', way: 'in', number: 'PRIVATE-BILL', who: 'Shop', lines: [], tax: '0', currency: 'USD', sent: '2026-01-01', due: '2026-01-02', state: 'draft', by: 'owner', at: 1 }] }
}
const folders: string[] = [], servers: Served[] = []
afterEach(async () => {
  vi.unstubAllGlobals()
  for (const server of servers.splice(0)) await server.close()
  for (const dir of folders.splice(0)) rmSync(dir, { recursive: true, force: true })
})
async function open(locked = false) {
  const folder = mkdtempSync(join(tmpdir(), 'personal-')); folders.push(folder)
  const os = await serve({ keep: sqliteKeep(folder), first, ...(locked ? { style: { keeps: 'Studio' } } : {}) })
  servers.push(os)
  return os
}
async function login(os: Served, id: string) {
  const origin = 'http://shop.test'
  let cookie = ''
  const ask = async (path: string, body?: unknown) => {
    const res = await os.fetch(new Request(origin + path, { method: body ? 'POST' : 'GET', headers: { cookie, origin }, body: JSON.stringify(body) }))
    cookie = res.headers.get('set-cookie')?.split(';')[0] ?? cookie
    return res
  }
  expect((await ask('/api/door', { link: (await os.link(id)).split('/').at(-1) })).status).toBe(200)
  const read = async () => {
    const { held } = await (await ask('/api/all')).json() as { held: Held }
    return { held, ...resolve(held.house![0]!, held.person!.find((one) => one.id === id), held.role ?? []) }
  }
  async function put(of: 'person' | 'role' | 'house', item: string, personal?: unknown) {
    const was = (await read()).held[of]?.find((one) => one.id === item)
    return (await ask('/api/changes', { changes: [{ of, item, id: newId(), by: id, at: 1, was, now: { ...was, personal } }] })).status
  }
  return { read, put }
}

it('keeps a private pin, separate screen orders and a personal night across sign-ins, then layers defaults', async () => {
  const os = await open(), owner = await login(os, 'owner'), other = await login(os, staff.id)
  expect(await owner.put('person', 'owner', mine)).toBe(200)
  const before = await other.read()
  expect(before.mode).toBe('light'); expect(before.pins).toEqual([])
  expect(before.held.person!.find((one) => one.id === 'owner')).not.toHaveProperty('personal')
  const phone = await login(os, 'owner'), signed = await phone.read()
  expect(signed.mode).toBe('dark'); expect(signed.pins).toEqual([{ id: 'a', rule }])
  expect(place(['needs', 'pin-a'], signed.active['home.order.phone']?.value)).toEqual(['needs', 'pin-a'])
  const both: Choices = { ...signed.active, 'home.order.phone': { v: 1, value: ['needs', 'pin-a'] } }
  expect(await phone.put('person', 'owner', both)).toBe(200)
  expect((await owner.read()).active).toEqual(both)
  const own = { 'app.mode': { v: 1, value: 'light' }, 'orders.view.phone': { v: 1, value: 'timeline' } }
  expect(await other.put('person', staff.id, own)).toBe(200)
  expect(await owner.put('house', 'house', both)).toBe(200)
  expect(await owner.put('role', role.id, { 'app.spacing': { v: 1, value: 'open' } })).toBe(200)
  const after = await other.read()
  expect(after.mode).toBe('light'); expect(after.spacing).toBe('open'); expect(after.pins).toEqual(signed.pins)
  expect(after.held.bill).toEqual([]); expect((await owner.read()).held.bill?.[0]?.number).toBe('PRIVATE-BILL')
  expect(await other.put('person', staff.id, { 'orders.view.phone': own['orders.view.phone'] })).toBe(200)
  const reset = await other.read()
  expect(reset.mode).toBe('dark'); expect(reset.active['orders.view.phone']?.value).toBe('timeline')
  expect(await other.put('person', staff.id)).toBe(200)
  expect((await other.read()).active['orders.view.phone']).toBeUndefined()
  expect(await other.put('house', 'house', {})).toBe(403)
  expect(await other.put('role', role.id, mine)).toBe(403)
  expect(await other.put('person', 'owner', mine)).toBe(404)
  expect(await owner.put('person', staff.id, mine)).toBe(403)
})

it('draws the allowed pickup in all three views without the amount or another person’s selection', async () => {
  const os = await open(), owner = await login(os, 'owner'), other = await login(os, staff.id)
  expect(await owner.put('house', 'house', mine)).toBe(200)
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.body.appendChild(document.createElement('div')), root = createRoot(host)
  try {
    for (const user of [owner, other]) {
      const { held, pins } = await user.read(), box = new Box(memorySource(), held)
      await act(async () => root.render(h(BoxContext, { value: box, key: box.me }, h(ToastProvider, { children: h(List, { pin: pins[0] }) }))))
      const check = () => {
        expect(host.textContent).toContain('Green Lane')
        expect(host.textContent?.replaceAll(',', '').replaceAll('.', '').includes('732891')).toBe(user === owner)
      }
      check()
      expect(host.querySelector('input[type=checkbox]')).toBeNull()
      const menu = async (action: string) => {
        await act(async () => host.querySelector<HTMLButtonElement>('[data-more-menu]')!.click())
        await act(async () => document.querySelector<HTMLElement>(`[data-action="${action}"]`)!.click())
      }
      await menu('select')
      const tick = host.querySelector<HTMLInputElement>('input[type=checkbox]')!
      expect(tick.checked).toBe(false)
      act(() => tick.click())
      const action = host.querySelector('.ws-sale-do')?.textContent, warning = host.querySelector('.ws-sale-at')?.textContent
      expect(action).toBeTruthy(); expect(warning).toBeTruthy()
      for (const view of ['cards', 'open']) {
        await menu(view)
        check()
        const article = host.querySelector('.kit-thing')
        expect(article?.getAttribute('data-size')).toBe(view === 'cards' ? 'card' : 'open')
        expect(article?.querySelector('input[type=checkbox]:checked')).toBeTruthy()
        expect(!!article?.querySelector('.kit-thing-sum')).toBe(user === owner)
        expect(article?.querySelector('.kit-thing-acts button')?.textContent).toBe(action)
      }
      for (const view of ['timeline', 'list', 'tickets']) {
        await menu(view)
        expect(view === 'list' ? host.querySelector('table') : host.querySelector(`[data-view="${view}"]`)).toBeTruthy()
        check()
        expect(host.querySelector('input[type=checkbox]:checked')).toBeTruthy()
        expect(host.querySelector('.ws-sale-do')?.textContent).toBe(action)
        expect(host.querySelector('.ws-sale-at')?.textContent).toBe(warning)
      }
    }
  } finally { act(() => root.unmount()); host.remove() }
})

it('honours house locks and rejects extra data on a pin at the write boundary', async () => {
  const os = await open(true), other = await login(os, staff.id)
  expect(await other.put('person', staff.id, mine)).toBe(403)
  expect(await other.put('person', staff.id, { 'home.pin.a': { v: 1, value: { ...rule, amount: 123 } } })).toBe(403)
  expect(await other.put('person', staff.id, { 'home.pin.a': mine['home.pin.a'] })).toBe(200)
  expect(resolve({ ...HOUSE, keeps: 'Studio' }, { ...staff, personal: mine }, []).mode).toBe(HOUSE.mode)
})
it('migrates an older view, reports a retired one and bypasses customizations without deleting them', () => {
  const house = { ...HOUSE, personal: mine }, me = { ...staff, personal: { 'orders.view.desk': { v: 0, value: 'cards' }, 'orders.view.phone': { v: 9, value: 'retired' } } as unknown as Choices }
  const retired = { 'home.pin.a': { v: 1, value: { ...rule, view: 'retired' } } } as unknown as Choices
  const plain = resolve(house, { ...me, personal: retired }, [])
  expect(plain.failed).toEqual(['home.pin.a']); expect(plain.pins[0]?.rule).toEqual({ ...rule, view: 'list' })
  const result = resolve(house, me, [])
  expect(result.active['orders.view.desk']).toEqual({ v: 1, value: 'tickets' })
  expect(result.failed).toEqual(['orders.view.phone']); expect(result.active['orders.view.phone']).toBeUndefined()
  expect(resolve(house, me, [], true).active).toEqual({}); expect(resolve(house, me, []).pins).toHaveLength(1)
})
it('recomputes the rule on the shop day, with a strict cutoff and visible exceptions', () => {
  const today = dayIn(Date.parse('2026-12-25T23:30Z'), 'Asia/Ho_Chi_Minh')
  const rows = [{}, { time: '16:00' }, { day: undefined }, { time: '' }, { state: 'over' }, { state: 'cancelled' }, { placed: undefined }, { day: '2026-12-27' }].map((part) => ({ order: { ...order, day: today, ...part } }))
  expect(pickups(rows, today, '16:00')).toEqual({ matches: [rows[0]], missing: 2 })
  expect(pickups(rows, '2026-12-27', '16:00').matches).toEqual([rows[7]])
})
