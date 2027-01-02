// @vitest-environment jsdom
// UI tests for Marketing clickable channel funnel counters, zero-as-plain-text rule,
// single-source drill-down drawers, safe/linkless/XSS link rendering, and inline paste-to-record.
import { act, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale, ToastProvider } from '@siso-blocks/ui'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Role } from '../workspace/src/base/model.ts'
import { ChannelFunnel } from '../workspace/src/marketing/channel-funnel.tsx'
import { recordPostLinks } from '../workspace/src/marketing/post-links.ts'
import { spanOf } from '../workspace/src/marketing/post.ts'
import { sample } from '../workspace/src/sample.ts'
import { goodsOf } from '../workspace/src/till/goods.ts'

let box: Box, host: HTMLDivElement, root: ReturnType<typeof createRoot>
let origShowModal: PropertyDescriptor | undefined
let origClose: PropertyDescriptor | undefined

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  origShowModal = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'showModal')
  origClose = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'close')
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value(this: HTMLDialogElement) { this.open = true } })
  Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value(this: HTMLDialogElement) { this.open = false } })
  setLocale('en')
  box = new Box(memorySource(), sample())
  // Clear seeded stints/pitches so counts start deterministic for funnel assertions.
  for (const s of box.all('stint')) box.drop('stint', s.id)
  for (const p of box.all('pitch')) box.drop('pitch', p.id)
  for (const c of box.all('copy')) box.drop('copy', c.id)
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  if (origShowModal) Object.defineProperty(HTMLDialogElement.prototype, 'showModal', origShowModal)
  else Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal')
  if (origClose) Object.defineProperty(HTMLDialogElement.prototype, 'close', origClose)
  else Reflect.deleteProperty(HTMLDialogElement.prototype, 'close')
  vi.unstubAllGlobals()
})

async function show(view: ReactNode) {
  await act(async () => {
    root.render(<ToastProvider><BoxContext value={box}>{view}</BoxContext></ToastProvider>)
  })
}

async function typeInto(input: HTMLInputElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

describe('Marketing ChannelFunnel clickable counters, drawers, and inline paste', () => {
  it('renders 0 counts as plain non-button text and >0 counts as clickable buttons opening exact single-source drawers', async () => {
    const today = '2026-12-24'
    const period = spanOf(today, 'week')
    const goods = goodsOf(box)
    expect(goods.length).toBeGreaterThan(0)
    const firstGood = goods[0]!
    const now = Date.parse('2026-12-24T10:00:00Z')
    const me = box.one('person', box.me)!

    const seeded = recordPostLinks(box, me, {
      items: [
        { goodId: firstGood.id, url: 'https://facebook.com/example/posts/1' },
        { goodId: firstGood.id, channel: 'tiktok' }, // linkless post
      ],
    }, now)
    expect(seeded.ok).toBe(true)
    if (seeded.ok) box.take(seeded.changes)

    // Inject a raw stint with an unsafe javascript: URL directly to prove UI NEVER renders unsafe <a href>.
    box.put('stint', {
      id: 'stint-xss',
      did: 'post',
      net: 'instagram',
      postChannel: 'instagram',
      words: 'Unsafe test',
      url: 'javascript:alert(1)',
      by: me.id,
      at: now,
    })

    await show(<ChannelFunnel period={period} goods={goods} may />)

    // 0 counts MUST be plain <span> (NOT <button>).
    const youtubeEl = host.querySelector('[data-funnel-channel="youtube"]')!
    expect(youtubeEl.tagName).toBe('SPAN')
    expect(youtubeEl.textContent).toContain('0')

    // >0 counts MUST be clickable <button>.
    const fbBtn = host.querySelector('[data-funnel-channel="facebook"]')!
    expect(fbBtn.tagName).toBe('BUTTON')
    expect(fbBtn.textContent).toContain('1')

    const personBtn = host.querySelector(`[data-funnel-person="${me.id}"]`)!
    expect(personBtn.tagName).toBe('BUTTON')
    expect(personBtn.textContent).toContain('3')

    const missingFbBtn = host.querySelector('[data-funnel-missing="facebook"]')!
    expect(missingFbBtn.tagName).toBe('BUTTON')
    expect(missingFbBtn.textContent).toContain(String(goods.length - 1))

    // Open Facebook channel drawer -> lists exact 1 post with safe clickable <a href>.
    await act(async () => { (fbBtn as HTMLButtonElement).click() })
    const fbLinks = document.body.querySelectorAll<HTMLAnchorElement>('.ws-mk-drawer-link')
    expect(fbLinks).toHaveLength(1)
    expect(fbLinks[0]!.getAttribute('href')).toBe('https://facebook.com/example/posts/1')

    // Open TikTok channel drawer -> linkless post renders lit non-clickable label with ZERO <a> tags.
    const ttBtn = host.querySelector<HTMLButtonElement>('[data-funnel-channel="tiktok"]')!
    await act(async () => { ttBtn.click() })
    expect(document.body.querySelectorAll('.ws-mk-drawer-link')).toHaveLength(0)
    expect(document.body.querySelectorAll('.ws-mk-linkless')).toHaveLength(1)

    // Open Instagram channel drawer -> injected javascript: URL NEVER renders as <a href>.
    const igBtn = host.querySelector<HTMLButtonElement>('[data-funnel-channel="instagram"]')!
    await act(async () => { igBtn.click() })
    expect(document.body.querySelectorAll('a[href^="javascript:"]')).toHaveLength(0)
    expect(document.body.querySelectorAll('.ws-mk-drawer-link')).toHaveLength(0)

    // Open missing products drawer -> exact list length equals counter (`goods.length - 1`).
    await act(async () => { (missingFbBtn as HTMLButtonElement).click() })
    expect(document.body.querySelectorAll('.ws-mk-drawer-row')).toHaveLength(goods.length - 1)
  })

  it('supports inline URL paste-to-record with live channel detection, duplicate notice, invalid URL rejection, and hides form for read-only users', async () => {
    const today = new Date().toISOString().slice(0, 10)
    const period = spanOf(today, 'week')
    const goods = goodsOf(box)

    await show(<ChannelFunnel period={period} goods={goods} may />)

    // Uses kit <Select> (never a raw non-kit <select>).
    expect(host.querySelector('select.kit-select')).toBeTruthy()
    expect(host.querySelectorAll('select:not(.kit-select)')).toHaveLength(0)

    const input = host.querySelector<HTMLInputElement>('.ws-mk-paste-url input, input.ws-mk-paste-url')!
    const form = host.querySelector<HTMLFormElement>('.ws-mk-paste')!

    // 1. Reject javascript: XSS URL
    await typeInto(input, 'javascript:alert(1)')
    expect(host.textContent).toContain('Invalid link')
    await act(async () => { form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })) })
    expect(box.all('stint')).toHaveLength(0)

    // 2. Paste valid Facebook URL -> live channel badge + records cleanly
    await typeInto(input, 'https://facebook.com/example/posts/42')
    expect(host.textContent).toContain('Detected: Facebook')
    await act(async () => { form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })) })
    expect(box.all('stint')).toHaveLength(1)
    expect(host.querySelector('[data-funnel-channel="facebook"]')?.tagName).toBe('BUTTON')

    // 3. Re-paste same URL -> idempotent duplicate notice, still only 1 stint!
    await typeInto(input, 'https://www.facebook.com/example/posts/42/?fbclid=dup')
    await act(async () => { form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })) })
    expect(box.all('stint')).toHaveLength(1)
    expect(host.textContent).toContain('Already recorded')

    // 4. Read-only role cannot see or submit inline paste form
    const viewerRole: Role = {
      id: 'viewer-only', name: 'Viewer', icon: 'Eye:info', order: 50, opens: ['marketing'], by: box.me, at: Date.now(),
      tables: {}, rest: { sees: 'all' },
      parts: { marketing: { sees: 'all' } },
    }
    box.put('role', viewerRole)
    box.patch('person', box.me, { access: 'member', roles: ['viewer-only'] })
    await show(<ChannelFunnel period={period} goods={goods} />)
    expect(host.querySelector('.ws-mk-paste')).toBeNull()
  })
})
