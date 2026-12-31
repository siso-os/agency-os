// The face in the first card of Home. On a phone its frame shrinks from 132 to 44 px, and the face inside once kept its 132: a visitor saw one corner of a photo.
// Only a real browser knows how large a thing is, so the real app is opened at both widths and the two are measured, for every kind of face that can stand there.
import { existsSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import type { Browser } from 'playwright-core'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { chromePath, launch } from '../bin/look/run.mjs'
import { serve } from '../bin/see-app.mjs'
import { bare } from '../workspace/src/bare.ts'

const has = !!process.env.CI || existsSync(chromePath() ?? '')
let browser: Browser, server: { httpServer: { address: () => unknown } | null; close: () => Promise<void> }, at = ''
beforeAll(async () => {
  if (!has) return
  server = await serve(); browser = await launch()
  at = 'http://127.0.0.1:' + (server.httpServer!.address() as AddressInfo).port + '/see.html'
}, 120_000)
afterAll(async () => { await browser?.close(); await server?.close() })

const PHOTO = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="teal"/></svg>')
const person = (part: object) => ({ id: 'asks', name: 'Owen Hill', role: 'Joiner', team: '', email: '', access: 'member', presence: 'here', ...part })
const bill = { id: 'b1', number: 'INV-1', who: 'Greengate Ltd', state: 'sent', currency: 'GBP', made: 1, due: 9e12, lines: [{ id: 'l', words: 'Frame', count: 1, price: 100, tax: '0' }], by: 'me', at: 1 }
// Whoever asks, and what of theirs is drawn. Where one's own question waits, the firm on the paper stands there, with only its letters. Where nobody asks, a sign does.
const FACES = {
  photo: { who: person({ photo: PHOTO }), is: '.bos-face img[src^="data:image/svg"]' },
  drawn: { who: person({}), is: '.bos-face img[data-portrait]' },
  helper: { who: person({ name: 'Scout', icon: 'Search', agent: { does: [], may: [], runs: 0 } }), is: '.ws-agent' },
  letters: { who: undefined, is: '.bos-face[data-firm]' },
  warning: { who: undefined, is: 'svg' },
}

async function sizes(kind: keyof typeof FACES, width: number) {
  const phone = width < 600, page = await browser.newPage({ viewport: { width, height: 844 }, hasTouch: phone, isMobile: phone, reducedMotion: 'reduce' })
  try {
    page.setDefaultTimeout(12_000)
    await page.goto(at + '#/home', { timeout: 60_000 }); await page.waitForFunction(() => 'startSee' in window, undefined, { timeout: 60_000 })
    const { who, is } = FACES[kind], held = bare({ name: 'Studio', currency: 'GBP', lang: 'en' }, { name: 'Nora', toured: 1 }), change = who ? { of: 'person', item: 'me', was: held.person![0], now: { ...held.person![0], role: 'Lead' } } : { of: 'bill', item: 'b1', was: bill, now: { ...bill, number: 'INV-2' } }
    if (who) held.person!.push(who as never)
    const now = Date.now(), notice = kind === 'warning' ? [{ id: 'n', to: 'me', by: 'me', at: now, words: 'No good backup', backup: { since: now, wrong: 'never' } }] : []
    // With one task in it the business is past its start: a new one is asked what it does, where this card will stand.
    Object.assign(held, { row: [{ id: 't1', table: held.table![0]!.id, made: 1, at: 1, by: 'me', order: 1, values: { name: 'Order paper' } }], notice, deed: [{ id: 'q', by: who ? 'asks' : 'me', at: now - 3_600_000, tool: 'x', state: 'asks', told: 'Tidy up', changes: [{ id: 'c', by: 'asks', at: 1, ...change }] }], bill: [bill] })
    await page.evaluate((held) => (window as unknown as { startSee: (how: object) => Promise<void> }).startSee({ id: 'home', held }), held)
    const frame = page.locator('.ws-first-subject .ws-ask-face'); await frame.locator(is).first().waitFor()
    return await frame.evaluate((frame) => {
      const of = (el: Element) => { const { width, height } = el.getBoundingClientRect(); return [Math.round(width), Math.round(height)] }
      return { frame: of(frame), inside: [...frame.querySelectorAll('*')].filter((el) => !el.closest('svg') || el.tagName === 'svg').map(of), letters: parseFloat(getComputedStyle(frame.firstElementChild!).fontSize), corner: parseFloat(getComputedStyle(frame.firstElementChild!).borderTopLeftRadius), cuts: getComputedStyle(frame).overflowX !== 'visible' }
    })
  } finally { await page.close() }
}

describe.skipIf(!has)('the face in the first card', () => {
  it.each(Object.keys(FACES) as (keyof typeof FACES)[])('is as large as its frame, on a phone and on a wide screen: %s', async (kind) => {
    const [phone, wide] = await Promise.all([sizes(kind, 390), sizes(kind, 1280)])
    expect(phone.frame).toEqual([44, 44]); expect(wide.frame).toEqual([132, 132])
    for (const { frame, inside, letters, corner, cuts } of [phone, wide]) {
      // The sign keeps air around it: as large as its round, its corners would be cut off.
      if (kind === 'warning') expect(inside[0]![0]! / frame[0]!).toBeCloseTo(.56, 1); else expect(inside[0]).toEqual(frame)
      for (const [w, h] of inside) { expect(w).toBeLessThanOrEqual(frame[0]!); expect(h).toBeLessThanOrEqual(frame[1]!) }
      // A firm is a rounded square everywhere, a person a round: the round frame does not cut its corners off.
      if (kind === 'letters') { expect(letters / frame[0]!).toBeCloseTo(.4, 1); expect(corner / frame[0]!).toBeCloseTo(.26, 1); expect(cuts).toBe(false) }
    }
  }, 90_000)
})
