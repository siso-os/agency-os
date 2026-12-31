// @vitest-environment jsdom
// Wave 2 W2-PR10 proof suite:
// 1. Offline PWA shell service worker (versioned Cache Storage, /app/ caching, /api/ & mutation bypass, old cache eviction)
// 2. Unconditional /app/sw.js registration & navigator.storage.persist() on boot + viewport-fit=cover
// 3. Elimination of inline base64 SQLite image bloat in base/shots.tsx (bounded <= 500 KB shrink + keepFile reference)
// 4. Canonical deduplication of bos/src/desk/parts/scanner into bos/src/parts/ with 720p ROI + torch toggle support
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import vm from 'node:vm'
import { act, createElement as h } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@siso-blocks/bos/ui'
import { bare } from '../workspace/src/bare.ts'
import { bootApp, dressApp, useApp } from '../workspace/src/base/app.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { isInlineImage, keepShot, MAX_SHOT_BYTES, Shots, shrinkShot, storedShots } from '../workspace/src/base/shots.tsx'
import { openApps } from '../workspace/src/server/apps.ts'
import { stopPage } from '../workspace/src/server/stop-page.ts'
import { WORKER } from '../workspace/src/server/worker.ts'
import * as canonicalScanner from '../src/parts/scanner.tsx'
import { SCAN_ROI, SCAN_VIDEO_CONSTRAINTS } from '../src/parts/use-camera.ts'
import * as deskScanner from '../src/desk/parts/scanner.tsx'
import * as deskIndex from '../src/desk/index.ts'

const BOS = resolve(import.meta.dirname, '..')
let root: Root | null = null
let host: HTMLDivElement | null = null

async function render(node: ReturnType<typeof h>) {
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  await act(async () => { root!.render(node) })
  return host
}

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

afterEach(async () => {
  if (root) {
    await act(async () => { root!.unmount() })
    root = null
  }
  host?.remove()
  host = null
  document.head.innerHTML = ''
  vi.restoreAllMocks()
})

interface MockResponse {
  ok: boolean
  status: number
  type: string
  body: string
  headers: Map<string, string>
  clone(): MockResponse
}

function makeRes(body: string, { status = 200, type = 'basic', headers = {} as Record<string, string> } = {}): MockResponse {
  const map = new Map(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]))
  const res: MockResponse = {
    ok: status >= 200 && status < 300,
    status,
    type,
    body,
    headers: map,
    clone: () => makeRes(body, { status, type, headers: Object.fromEntries(map) }),
  }
  return res
}

function bootWorker(network: (req: { url: string; method?: string }) => Promise<MockResponse>, seedCaches: Record<string, Record<string, MockResponse>> = {}) {
  const ears: Record<string, (event: Record<string, unknown>) => void> = {}
  const stores = new Map<string, Map<string, MockResponse>>()
  for (const [name, entries] of Object.entries(seedCaches)) {
    stores.set(name, new Map(Object.entries(entries)))
  }
  const keyOf = (req: string | { url: string }) => {
    const raw = typeof req === 'string' ? req : req.url
    return new URL(raw, 'https://shop.example').pathname
  }
  const caches = {
    async open(name: string) {
      let map = stores.get(name)
      if (!map) { map = new Map(); stores.set(name, map) }
      return {
        async addAll(urls: string[]) {
          for (const url of urls) {
            const res = await network({ url: new URL(url, 'https://shop.example').href, method: 'GET' })
            if (!res.ok) throw new Error('bad status')
            map!.set(keyOf(url), res)
          }
        },
        async match(req: string | { url: string }) { return map!.get(keyOf(req)) },
        async put(req: string | { url: string }, res: MockResponse) { map!.set(keyOf(req), res) },
      }
    },
    async keys() { return [...stores.keys()] },
    async delete(name: string) { return stores.delete(name) },
  }
  let skipped = false
  let claimed = false
  const self = {
    location: { origin: 'https://shop.example' },
    skipWaiting: async () => { skipped = true },
    clients: {
      claim: async () => { claimed = true },
      matchAll: async () => [],
      openWindow: async () => {},
    },
    navigator: {},
    registration: { showNotification: async () => {}, getNotifications: async () => [] },
    addEventListener: (name: string, fn: (event: Record<string, unknown>) => void) => { ears[name] = fn },
  }
  class FakeResponse {
    status: number
    ok: boolean
    type = 'basic'
    body: string
    headers: Map<string, string>
    constructor(body: string, init?: { status?: number; headers?: Record<string, string> }) {
      this.body = body
      this.status = init?.status ?? 200
      this.ok = this.status >= 200 && this.status < 300
      this.headers = new Map(Object.entries(init?.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v]))
    }
    clone() { return new FakeResponse(this.body, { status: this.status, headers: Object.fromEntries(this.headers) }) }
  }
  new vm.Script(WORKER)
  vm.runInNewContext(WORKER, {
    self,
    caches,
    URL,
    Response: FakeResponse,
    setTimeout: (fn: () => void) => { fn() },
    fetch: (req: string | { url: string; method?: string }) => network(typeof req === 'string' ? { url: req, method: 'GET' } : req),
  })

  const fire = async (name: string, event: Record<string, unknown> = {}) => {
    const waits: Promise<unknown>[] = []
    let responded: Promise<unknown> | undefined
    ears[name]?.({
      ...event,
      waitUntil: (p: Promise<unknown>) => { waits.push(p) },
      respondWith: (p: Promise<unknown>) => { responded = Promise.resolve(p) },
    })
    const response = responded ? await responded : undefined
    await Promise.all(waits)
    return { responded: Boolean(responded), response }
  }

  return { fire, stores, get skipped() { return skipped }, get claimed() { return claimed } }
}

describe('W2-PR10: offline PWA shell service worker (server/worker.ts)', () => {
  it('compiles cleanly, precaches shell assets on install, and evicts stale caches on activate', async () => {
    const sw = bootWorker(
      async (req) => {
        const path = new URL(req.url, 'https://shop.example').pathname
        if (path === '/') return makeRes('<!doctype html><div id="app"></div>')
        if (path === '/app/manifest.webmanifest') return makeRes('{"name":"Shop"}')
        return makeRes('not found', { status: 404 })
      },
      { 'app-shell-v0': { '/': makeRes('old') }, 'legacy-cache': { '/a': makeRes('old') } },
    )

    await sw.fire('install')
    expect(sw.skipped).toBe(true)
    expect(sw.stores.get('app-shell-v1')?.has('/')).toBe(true)
    expect(sw.stores.get('app-shell-v1')?.has('/app/manifest.webmanifest')).toBe(true)

    await sw.fire('activate')
    expect(sw.claimed).toBe(true)
    expect([...sw.stores.keys()]).toEqual(['app-shell-v1'])
  })

  it('caches static /app/ & /assets/ files via stale-while-revalidate and serves cached shell on offline navigation', async () => {
    let online = true
    let assetVersion = 1
    const sw = bootWorker(async (req) => {
      if (!online) throw new Error('offline')
      const path = new URL(req.url, 'https://shop.example').pathname
      if (path === '/') return makeRes('<!doctype html><main>shell-v1</main>')
      if (path === '/app/manifest.webmanifest') return makeRes(`{"v":${assetVersion}}`)
      if (path === '/assets/app.js') return makeRes(`console.log(${assetVersion})`)
      return makeRes('ok')
    })

    await sw.fire('install')
    // Populate asset cache while online
    const first = await sw.fire('fetch', { request: { url: 'https://shop.example/assets/app.js', method: 'GET', mode: 'cors' } })
    expect(first.responded).toBe(true)
    expect((first.response as MockResponse).body).toBe('console.log(1)')

    // Stale-while-revalidate: returns v1 immediately while refreshing to v2 in background
    assetVersion = 2
    const second = await sw.fire('fetch', { request: { url: 'https://shop.example/assets/app.js', method: 'GET', mode: 'cors' } })
    expect((second.response as MockResponse).body).toBe('console.log(1)')
    expect(sw.stores.get('app-shell-v1')?.get('/assets/app.js')?.body).toBe('console.log(2)')

    // Offline: cached asset & cached navigation shell both boot cleanly
    online = false
    const offlineAsset = await sw.fire('fetch', { request: { url: 'https://shop.example/assets/app.js', method: 'GET', mode: 'cors' } })
    expect((offlineAsset.response as MockResponse).body).toBe('console.log(2)')

    const offlineNav = await sw.fire('fetch', { request: { url: 'https://shop.example/orders', method: 'GET', mode: 'navigate' } })
    expect(offlineNav.responded).toBe(true)
    expect((offlineNav.response as MockResponse).body).toContain('shell-v1')
  })

  it('never intercepts or caches /api/ responses, /files/ reads, /app/sw.js, or POST/PUT/DELETE mutations', async () => {
    const sw = bootWorker(async () => makeRes('{"secret":true}'))
    await sw.fire('install')

    const bypassCases = [
      { url: 'https://shop.example/api/me', method: 'GET', mode: 'cors' },
      { url: 'https://shop.example/api/orders', method: 'POST', mode: 'cors' },
      { url: 'https://shop.example/api/orders/1', method: 'PUT', mode: 'cors' },
      { url: 'https://shop.example/api/orders/1', method: 'DELETE', mode: 'cors' },
      { url: 'https://shop.example/files/photo-1', method: 'GET', mode: 'cors' },
      { url: 'https://shop.example/app/sw.js', method: 'GET', mode: 'same-origin' },
      { url: 'https://shop.example/assets/app.js', method: 'POST', mode: 'cors' },
    ]
    for (const request of bypassCases) {
      const res = await sw.fire('fetch', { request })
      expect(res.responded, `${request.method} ${request.url}`).toBe(false)
    }
    expect(sw.stores.get('app-shell-v1')?.has('/api/me')).toBe(false)
    expect(sw.stores.get('app-shell-v1')?.has('/files/photo-1')).toBe(false)
    expect(sw.stores.get('app-shell-v1')?.has('/app/sw.js')).toBe(false)
  })
})

describe('W2-PR10: unconditional SW registration, storage.persist(), and viewport-fit=cover', () => {
  it('registers /app/sw.js on boot even when Notification.permission is default or denied, and calls navigator.storage.persist()', async () => {
    const register = vi.fn(async () => ({}))
    const persist = vi.fn(async () => true)
    const addEventListener = vi.fn()
    const removeEventListener = vi.fn()
    const getRegistration = vi.fn(async () => undefined)
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { register, addEventListener, removeEventListener, getRegistration },
    })
    Object.defineProperty(navigator, 'storage', {
      configurable: true,
      value: { persist },
    })
    Object.defineProperty(globalThis, 'Notification', {
      configurable: true,
      value: { permission: 'default' },
    })

    await bootApp()
    expect(register).toHaveBeenCalledWith('/app/sw.js', { scope: '/' })
    expect(persist).toHaveBeenCalledTimes(1)

    // Also verify via useApp hook with Notification.permission === 'denied'
    register.mockClear()
    persist.mockClear()
    Object.defineProperty(globalThis, 'Notification', {
      configurable: true,
      value: { permission: 'denied' },
    })
    const box = new Box(memorySource(), bare({ name: 'Quay' }))
    function Shell() {
      useApp(box, 'Home', 0)
      return h('div', null, 'ok')
    }
    await render(h(Shell))
    expect(register).toHaveBeenCalledWith('/app/sw.js', { scope: '/' })
    expect(persist).toHaveBeenCalledTimes(1)
  })

  it('adds viewport-fit=cover in dressApp, server/stop-page.ts, and server/apps.ts', async () => {
    const house = bare({ name: 'Harbour' }).house![0]!
    dressApp(house, '#ffffff', true)
    expect(document.head.querySelector('meta[name="viewport"]')?.getAttribute('content')).toContain('viewport-fit=cover')

    const stopRes = await stopPage(
      new Request('https://shop.example/stop/invalid'),
      { asked: async () => null, stop: async () => {} },
      'invalid',
      house,
      async () => '',
    )
    expect(await stopRes.text()).toContain('viewport-fit=cover')

    const secrets = { get: async () => null, put: async () => {}, take: async () => null, list: async () => [] as [string, string][] }
    const box = new Box(memorySource(), bare({ name: 'Harbour' }))
    const apps = await openApps({
      keep: { secrets },
      here: box,
      off: true,
      tell: () => {},
      body: async () => null,
    })
    const authRes = await apps.open(new Request('https://shop.example/letin/authorize'), '/letin/authorize', '127.0.0.1')
    expect(authRes).not.toBeNull()
    expect(await authRes!.text()).toContain('viewport-fit=cover')
  })
})

describe('W2-PR10: base/shots.tsx eliminates inline base64 SQLite bloat', () => {
  it('shrinks images <= 500 KB, stores via keepFile as kept:<id>, and never returns or persists data:image/*;base64', async () => {
    const kept = new Map<string, Blob>()
    const source = {
      async keepFile(id: string, file: Blob) { kept.set(id, file) },
    }
    const small = new Blob([new Uint8Array(1024)], { type: 'image/webp' })
    const ref = await keepShot(source, small)
    expect(ref).toMatch(/^kept:/)
    expect(isInlineImage(ref)).toBe(false)
    expect(kept.get(ref.slice(5))?.size).toBeLessThanOrEqual(MAX_SHOT_BYTES)

    // Oversized unshrinkable file (> 500 KB) is rejected instead of saved inline
    const huge = new Blob([new Uint8Array(MAX_SHOT_BYTES + 1024)], { type: 'image/jpeg' })
    await expect(shrinkShot(huge)).rejects.toThrow(/500 KB/)

    // Missing file storage throws rather than falling back to inline base64
    await expect(keepShot({}, small)).rejects.toThrow(/storage/i)

    // Sanitizer strips inline base64 strings while preserving kept: references and URLs
    expect(storedShots([
      'kept:abc123',
      'data:image/webp;base64,UklGRh4AAABXRUJQVlA4',
      'data:image/png;base64,iVBORw0KGgo=',
      '/files/photo-1',
    ])).toEqual(['kept:abc123', '/files/photo-1'])
  })

  it('Shots component routes uploaded files through box.source.keepFile and never emits data:image/*;base64 to onChange', async () => {
    const src = memorySource()
    const keepSpy = vi.spyOn(src, 'keepFile')
    const box = new Box(src, bare({ name: 'Quay' }))
    const onChange = vi.fn()
    const origCreate = URL.createObjectURL
    const origRevoke = URL.revokeObjectURL
    const revokeSpy = vi.fn()
    URL.createObjectURL = vi.fn(() => 'blob:transient-preview')
    URL.revokeObjectURL = revokeSpy

    try {
      const el = await render(
        h(BoxContext.Provider, { value: box },
          h(ToastProvider, null,
            h(Shots, {
              shots: ['kept:existing-1', 'data:image/jpeg;base64,/9j/legacy'],
              onChange,
              label: 'Photos',
            }),
          ),
        ),
      )

      const input = el.querySelector('input[type="file"]') as HTMLInputElement
      const file = new File([new Uint8Array(2048)], 'parcel.jpg', { type: 'image/jpeg' })
      Object.defineProperty(input, 'files', { value: [file], configurable: true })

      await act(async () => {
        input.dispatchEvent(new Event('change', { bubbles: true }))
        await Promise.resolve()
        await Promise.resolve()
      })

      expect(keepSpy).toHaveBeenCalledTimes(1)
      expect(onChange).toHaveBeenCalledTimes(1)
      const saved = onChange.mock.calls[0]![0] as string[]
      expect(saved).toHaveLength(2)
      expect(saved[0]).toBe('kept:existing-1')
      expect(saved[1]).toMatch(/^kept:/)
      expect(saved.some((one) => isInlineImage(one))).toBe(false)
      expect(revokeSpy).toHaveBeenCalledWith('blob:transient-preview')
    } finally {
      URL.createObjectURL = origCreate
      URL.revokeObjectURL = origRevoke
    }
  })
})

describe('W2-PR10: canonical scanner & use-camera deduplication with 720p ROI + torch toggle', () => {
  it('removes duplicated desk/parts scanner forks and re-exports canonical bos/src/parts/scanner', () => {
    const deskFile = readFileSync(resolve(BOS, 'src/desk/parts/scanner.tsx'), 'utf8')
    const codeLines = deskFile.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('//'))
    expect(codeLines).toHaveLength(1)
    const canonicalReExport = ['..', '..', 'parts', 'index.ts'].join('/')
    expect(codeLines[0]).toContain(canonicalReExport)
    expect(existsSync(resolve(BOS, 'src/desk/parts/use-camera.ts'))).toBe(false)
    expect(existsSync(resolve(BOS, 'src/desk/parts/scanner.css'))).toBe(false)

    // Exports from desk match canonical parts/scanner by reference
    expect(deskScanner.Scanner).toBe(canonicalScanner.Scanner)
    expect(deskScanner.ScanMany).toBe(canonicalScanner.ScanMany)
    expect(deskScanner.scanSound).toBe(canonicalScanner.scanSound)
    expect(deskIndex.Scanner).toBe(canonicalScanner.Scanner)
    expect(deskIndex.ScanMany).toBe(canonicalScanner.ScanMany)
    expect(deskIndex.scanSound).toBe(canonicalScanner.scanSound)
  })

  it('requests 720p rear camera, renders centered ROI hint, and toggles torch when track supports it', async () => {
    expect(SCAN_VIDEO_CONSTRAINTS).toEqual({
      facingMode: { ideal: 'environment' },
      width: { ideal: 1280 },
      height: { ideal: 720 },
    })
    expect(SCAN_ROI).toEqual({ x: 0.1, y: 0.28, width: 0.8, height: 0.44 })

    const applyConstraints = vi.fn(async () => {})
    const stop = vi.fn()
    const track = {
      getCapabilities: () => ({ torch: true }),
      applyConstraints,
      stop,
    }
    const stream = {
      getVideoTracks: () => [track],
      getTracks: () => [track],
    }
    const getUserMedia = vi.fn(async () => stream)
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia },
    })
    Object.defineProperty(window, 'BarcodeDetector', {
      configurable: true,
      value: class {
        static async getSupportedFormats() { return ['ean_13', 'qr_code'] }
        async detect() { return [] }
      },
    })
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)

    const el = await render(h(canonicalScanner.Scanner, { onScan: async () => 'Widget' }))

    await vi.waitFor(() => {
      expect(el.querySelector('.ds-scan')?.getAttribute('data-camera')).toBe('on')
    })

    expect(getUserMedia).toHaveBeenCalledWith({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false,
    })
    expect(el.querySelector('.ds-scan-see > i[data-roi="center"]')).not.toBeNull()

    const torchBtn = el.querySelector('button.ds-scan-torch') as HTMLButtonElement | null
    expect(torchBtn).not.toBeNull()
    expect(torchBtn!.getAttribute('aria-pressed')).toBe('false')

    await act(async () => { torchBtn!.click(); await Promise.resolve() })
    expect(applyConstraints).toHaveBeenLastCalledWith({ advanced: [{ torch: true }] })
    expect(torchBtn!.getAttribute('aria-pressed')).toBe('true')

    await act(async () => { torchBtn!.click(); await Promise.resolve() })
    expect(applyConstraints).toHaveBeenLastCalledWith({ advanced: [{ torch: false }] })
    expect(torchBtn!.getAttribute('aria-pressed')).toBe('false')
  })
})
