// A page of the real app drawn over a real server: what is pressed goes through the door, what is read came back from it. For the screens that write money.
import { page } from './in-a-page.ts'
import { act, createElement, type ReactElement } from 'react'
import { createRoot } from 'react-dom/client'
import { ToastProvider, setLocale } from '@siso-blocks/ui'
import { vi } from 'vitest'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { serverSource } from '../workspace/src/base/server.ts'
import type { Order } from '../workspace/src/base/model.ts'
import { newId } from '../workspace/src/base/model.ts'
import { came, open, type Browser, type Os } from './workspace-ways-kit.ts'

/** Every asked address, so a test can count how often something was written. */
export interface Desk { box: Box; asked: { method: string; path: string; body?: Record<string, unknown> }[]; shut(): void }
/** What the server says as it happens, read from its own stream: jsdom has no EventSource. */
const follows = (browser: Browser, open: { all: Set<() => void>; over: boolean }) => class extends page.EventTarget {
  readyState = 0; onopen?: () => void; onerror?: () => void; onmessage?: (event: MessageEvent) => void
  private gone = false; private reader: ReadableStreamDefaultReader<Uint8Array> | undefined
  constructor(url: string) { super(); open.all.add(() => this.close()); if (open.over) this.close(); else void this.run(url) }
  close() { this.gone = true; this.readyState = 2; void this.reader?.cancel().catch(() => undefined) }
  private async run(url: string) {
    const answer = await browser.ask('GET', url), words = new TextDecoder(); if (!answer.ok || !answer.body || this.gone) { await answer.body?.cancel(); this.readyState = 2; if (!this.gone) this.onerror?.(); return }
    this.reader = answer.body.getReader(); this.readyState = 1; this.onopen?.()
    for (let left = ''; !this.gone;) {
      const { done, value } = await this.reader.read().catch(() => ({ done: true, value: undefined })); if (done || this.gone) return
      const all = (left + words.decode(value, { stream: true })).split(/\r?\n\r?\n/); left = all.pop()!
      for (const one of all) {
        const of = (name: string) => one.split(/\r?\n/).filter((line) => line.startsWith(`${name}:`)).map((line) => line.slice(name.length + 1).replace(/^ /, '')).join('\n'), id = of('id'), type = of('event') || 'message', data = of('data')
        if (id) this.last = id
        if (!data) continue
        const event = new page.MessageEvent(type, { data, lastEventId: this.last }); if (type === 'message') this.onmessage?.(event); else this.dispatchEvent(event)
      }
    }
  }
  private last = ''
}
/** Somebody's own workspace in their browser, with everything they may see. */
export async function deskOf(os: Os, browser: Browser, slow = 0): Promise<Desk> {
  const asked: Desk['asked'] = [], streams = { all: new Set<() => void>(), over: false }
  const ask = async (path: string, how: RequestInit = {}) => {
    if (streams.over) throw new TypeError('This browser is shut')
    const body = how.body ? JSON.parse(how.body as string) as Record<string, unknown> : undefined
    asked.push({ method: how.method ?? 'GET', path, ...(body ? { body } : {}) })
    if (slow && how.method === 'POST') await new Promise((done) => { setTimeout(done, slow) })
    return browser.ask(how.method ?? 'GET', path, body)
  }
  vi.stubGlobal('fetch', ask); vi.stubGlobal('EventSource', follows(browser, streams))
  const source = serverSource('/api', { doors: true, who: await browser.who() }), box = await Box.open(source, () => { throw new Error('It is there already') })
  return { box, asked, shut: () => { streams.over = true; for (const one of streams.all) one(); box.dispose(); vi.unstubAllGlobals() } }
}

const labelOf = (one: Element) => (one.getAttribute('aria-label') ?? one.textContent ?? '').replace(/\s+/g, ' ').trim()
/** Drawn, and used by the names people read on it. */
export async function draw(box: Box, what: () => ReactElement) {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  setLocale(box.one('house', 'house')?.lang ?? 'en')
  const main = document.body.appendChild(document.createElement('div')), root = createRoot(main)
  await act(async () => { root.render(createElement(BoxContext.Provider, { value: box }, createElement(ToastProvider, null, what()))) })
  const button = (name: string) => [...document.querySelectorAll('button')].filter((one) => labelOf(one) === name).at(-1)
  const field = (name: string) => { const label = [...document.querySelectorAll('label')].filter((one) => (one.textContent ?? '').replace(/\s+/g, ' ').replace(/\s*(\*|required|bắt buộc)$/i, '').trim() === name).at(-1), at = label?.htmlFor ? document.getElementById(label.htmlFor) : label?.querySelector('input, select, textarea'); if (!at) throw new Error(`no field ${name}; there is ${[...document.querySelectorAll('label')].map((one) => one.textContent).join(' | ')}`); return at as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement }
  const type = async (at: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement, value: string) => { await act(async () => { Object.getOwnPropertyDescriptor(Object.getPrototypeOf(at), 'value')!.set!.call(at, value); at.dispatchEvent(new page.Event(at instanceof page.HTMLSelectElement ? 'change' : 'input', { bubbles: true })) }) }
  return {
    text: () => (document.body.textContent ?? '').replace(/\s+/g, ' '), button, field,
    fill: (name: string, value: string) => type(field(name), value),
    press: async (name: string, times = 1) => { const one = button(name); if (!one) throw new Error(`no button ${name}; there is ${[...document.querySelectorAll('button')].map(labelOf).join(' | ')}`); await act(async () => { for (let n = 0; n < times; n++) one.click() }) },
    /** Until it is there. Says what stands there instead when it never comes. */
    until: async (is: () => unknown, what_ = 'it') => { const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }; env.IS_REACT_ACT_ENVIRONMENT = false; try { for (let n = 0; n < 250; n++) { if (is()) return; await new Promise((done) => { setTimeout(done, 20) }) } } finally { env.IS_REACT_ACT_ENVIRONMENT = true } throw new Error(`${what_} never came. There is: ${(document.body.textContent ?? '').slice(0, 900)}`) },
    shut: () => { act(() => root.unmount()); main.remove() },
  }
}

/** A shop with one thing that costs 70 and is listed at 100, sold by Bob, with two owners above him. */
export async function shop(policy: Record<string, unknown> = {}) {
  const os = await open(), house = os.box.one('house', 'house')!, table = os.box.all('table')[0]!, currency = house.currency
  os.box.put('table', { ...table, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'left', name: 'Left', type: 'number' }, { id: 'price', name: 'Price', type: 'money' }, { id: 'cost', name: 'Cost', type: 'money' }], sell: { price: 'price' }, stock: { field: 'left', cost: 'cost', moves: [] } })
  os.box.put('row', { id: 'item1', table: table.id, order: 1, by: 'ann', at: 1, made: 1, lots: { by: 'first', at: 0, on: '2026-12-01' }, values: { name: 'Mixer', left: 10, price: 100, cost: 70 } })
  os.box.put('batch', { id: 'lot1', row: 'item1', code: 'L1', came: '2026-12-01', cents: 7000, by: 'ann', at: 1 })
  os.box.put('trip', { id: 't1', row: 'item1', batch: 'lot1', do: 'in', n: 10, on: '2026-12-01', cents: 7000, by: 'ann', at: 1 })
  os.box.put('role', { id: 'senior', name: 'Senior Seller', icon: 'Tag', order: 1, opens: ['orders'], parts: { orders: { sees: 'all', add: true, change: true } }, tables: { [table.id]: { sees: 'all', add: true, change: true } }, cuts: true, by: 'ann', at: 1 })
  os.box.put('person', { ...os.box.one('person', 'bob')!, roles: ['senior'] })
  os.box.put('house', { ...house, sellingPolicy: { ...house.sellingPolicy, ...policy }, till: { ...house.till, selling: { caps: { senior: 5000 }, band: 1000, sellZero: true } } })
  await os.box.settled()
  const order = (id: string, price: number, more: Partial<Order> = {}): Order => ({ id, number: `O-${id}`, who: 'Mai Tran', lines: [{ id: `${id}-1`, stock: 'item1', words: 'Mixer', count: 1, price, tax: '0' }], currency, state: 'draft', steps: [], by: 'bob', at: Date.now(), ...more })
  const lay = async (...all: Order[]) => { for (const one of all) os.box.put('order', one); await os.box.settled() }
  return { os, table, currency, order, lay, newId, ann: await came(os, 'ann'), olga: await came(os, 'olga'), bob: await came(os, 'bob'), gus: await came(os, 'gus') }
}
