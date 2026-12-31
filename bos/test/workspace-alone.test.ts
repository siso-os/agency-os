// @vitest-environment jsdom
// A page whose server is not there. Two phones must never each keep a book of their own without anybody having chosen it.
import { act } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { mayStandAlone, served } from '../workspace/src/base/alone.ts'
import { begin } from '../workspace/src/begin.tsx'

const notHere = () => new Response('<!doctype html>', { headers: { 'content-type': 'text/html' } })
const button = (root: HTMLElement, words: string) => [...root.querySelectorAll('button')].find((one) => one.textContent === words)!
let root: HTMLElement
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); vi.stubGlobal('fetch', vi.fn(async () => notHere()))
  document.documentElement.lang = 'en'; localStorage.clear(); root = document.body.appendChild(document.createElement('div'))
})
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); root.remove() })

it('asks before it opens in one browser only, and asks once', async () => {
  const browser = vi.fn(async () => memorySource()), first = () => bare({}, { id: 'me' })
  await act(async () => { void begin(root, browser, first) })
  await vi.waitFor(() => expect(root.textContent).toContain('No server answers at this address'))
  expect(browser).not.toHaveBeenCalled(); expect(root.textContent).toContain('no backup'); expect(mayStandAlone()).toBe('ask')
  await act(async () => button(root, 'Use this browser only').click())
  expect(mayStandAlone()).toBe('yes'); await vi.waitFor(() => expect(browser).toHaveBeenCalledOnce())
})

it('a page that had a server waits for it, whatever answers in its place', async () => {
  served(); localStorage.setItem('ws-alone', '1')
  const browser = vi.fn(async () => memorySource())
  await act(async () => { void begin(root, browser, () => bare({}, { id: 'me' })) })
  await vi.waitFor(() => expect(root.textContent).toContain('The server does not answer. Trying again.'))
  expect(root.querySelector('button')).toBeNull(); expect(browser).not.toHaveBeenCalled(); expect(mayStandAlone()).toBe('no')
})
