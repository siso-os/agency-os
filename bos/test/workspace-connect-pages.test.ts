// @vitest-environment jsdom
// Tests for the three connect pages (WhatsApp, Client page, Task board), Inbox settings side-by-side WhatsApp ways,
// added status figures, pretend stand-in, and house-style rules.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { setLocale, ToastProvider } from '@siso-blocks/ui'
import { modulesFor } from '../workspace/src/all.tsx'
import { bare } from '../workspace/src/bare.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import type { Held, Person, Source } from '../workspace/src/base/model.ts'
import { InboxSettings } from '../workspace/src/inbox/settings.tsx'
import { EveryModule, ModulesContext } from '../workspace/src/modules.tsx'
import { isOn } from '../workspace/src/own/block.ts'
import { pretendConnect } from '../workspace/connect/pretend.ts'
import { agency } from '../workspace/src/sample/agency/open.ts'
import { fetchClientDeskStatus } from '../workspace/connect/client-desk/client.ts'
import ClientDeskPanel from '../workspace/connect/client-desk/page.tsx'
import { clientDeskPhase, stageChoice, summarizeClientItems } from '../workspace/connect/client-desk/view.ts'
import { fetchTaskOsStatus } from '../workspace/connect/task-os/client.ts'
import TaskOsPanel from '../workspace/connect/task-os/page.tsx'
import { isMineTask, isTaskLate, organizeTasks, priorityChoice, taskOsPhase, taskStateChoice } from '../workspace/connect/task-os/view.ts'
import WhatsappConnectPage from '../workspace/connect/whatsapp/page.tsx'
import { toneForPhase, whatsappPhase } from '../workspace/connect/whatsapp/view.ts'
import { jidFor, openWhatsappLink } from '../workspace/connect/whatsapp/wire.ts'

/** The address WhatsApp gives a number nobody has. */
const MINA = jidFor({ who: { phone: '442079460131', name: 'Mina' } })!

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
class Watch { observe() {} unobserve() {} disconnect() {} takeRecords() { return [] } }
beforeAll(() => {
  vi.stubGlobal('ResizeObserver', Watch)
  vi.stubGlobal('IntersectionObserver', Watch)
  vi.stubGlobal('matchMedia', (media: string) => ({ matches: false, media, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }))
})

let cleanups: Array<() => Promise<void>> = []
afterEach(async () => {
  for (const stop of cleanups.splice(0)) await stop()
  location.hash = ''
  setLocale('en')
  vi.restoreAllMocks()
})

function makeBox(opts: { lang?: 'en' | 'vi'; access?: Person['access']; places?: string[]; own?: Source['own']; held?: Held } = {}) {
  const lang = opts.lang ?? 'en'
  setLocale(lang)
  const held = opts.held ?? bare({ name: 'Paper Moon', lang, places: opts.places ?? ['+whatsapp', '+client-desk', '+task-os'] }, { id: 'iris', name: 'Iris Calloway' })
  if (opts.access && held.person?.[0]) held.person[0] = { ...held.person[0], access: opts.access }
  const source = memorySource(held)
  if (opts.own) source.own = opts.own
  const box = new Box(source, held)
  if (!opts.own) Object.assign(box.source, pretendConnect(box))
  return box
}

async function mount(box: Box, node: ReturnType<typeof h>) {
  const lang = box.one('house', 'house')?.lang ?? 'en'
  const all = modulesFor(lang)
  const el = document.body.appendChild(document.createElement('div'))
  const root = createRoot(el)
  cleanups.push(async () => { await act(async () => root.unmount()); el.remove() })
  await act(async () => {
    root.render(h(BoxContext, { value: box }, h(EveryModule, { value: all }, h(ModulesContext, { value: all }, h(ToastProvider, null, node)))))
  })
  await act(async () => {})
  return el
}

describe('connect pure view models', () => {
  it('classifies all five WhatsApp owner states and tones', () => {
    expect(whatsappPhase(undefined, false)).toBe('loading')
    expect(whatsappPhase(undefined, true)).toBe('unreachable')
    expect(whatsappPhase({ configured: false, enabled: true, reachable: false, state: 'unconfigured', loggedIn: false, connected: false, sendEnabled: false, syncedCount: 0 })).toBe('unconfigured')
    expect(whatsappPhase({ configured: true, enabled: true, reachable: false, state: 'unreachable', loggedIn: false, connected: false, sendEnabled: false, syncedCount: 0 })).toBe('unreachable')
    expect(whatsappPhase({ configured: true, enabled: true, reachable: true, state: 'needs_qr', loggedIn: false, connected: false, sendEnabled: false, syncedCount: 0 })).toBe('scan')
    expect(whatsappPhase({ configured: true, enabled: true, reachable: true, state: 'connected', loggedIn: true, connected: true, sendEnabled: true, syncedCount: 4 })).toBe('connected')
    expect(whatsappPhase({ configured: true, enabled: true, reachable: true, state: 'connected', loggedIn: true, connected: true, sendEnabled: false, syncedCount: 4 })).toBe('readonly')
    expect(toneForPhase('connected')).toBe('ok')
    expect(toneForPhase('readonly')).toBe('warn')
    expect(toneForPhase('scan')).toBe('warn')
    expect(toneForPhase('unreachable')).toBe('crit')
  })

  it('turns Client page stage codes into plain words with colours and orders waiting first and finished newest first', () => {
    expect(clientDeskPhase(undefined, false)).toBe('loading')
    expect(stageChoice('you', 'en')).toEqual({ id: 'you', label: 'Waiting on you', tone: 'warn' })
    expect(stageChoice('check', 'vi')).toEqual({ id: 'check', label: 'Sẵn sàng để xem', tone: 'action' })
    expect(stageChoice('done', 'en')).toEqual({ id: 'done', label: 'Finished', tone: 'ok' })

    const sum = summarizeClientItems([
      { id: '1', title: 'Old done', stage: 'done', updatedAt: 1000 },
      { id: '2', title: 'Check me', stage: 'check' },
      { id: '3', title: 'Needs you', stage: 'you' },
      { id: '4', title: 'Building', stage: 'doing' },
      { id: '5', title: 'Recent done', stage: 'done', updatedAt: 5000 },
    ])
    expect(sum.done).toBe(2)
    expect(sum.total).toBe(5)
    expect(sum.waiting.map((one) => one.id)).toEqual(['3', '2'])
    expect(sum.active.map((one) => one.id)).toEqual(['4'])
    expect(sum.finished.map((one) => one.id)).toEqual(['5', '1'])
  })

  it('orders Task board items with late work first, grouped by state, and filters mine vs all', () => {
    const now = Date.parse('2026-12-25T12:00:00Z')
    expect(taskOsPhase(undefined, true)).toBe('unreachable')
    expect(taskStateChoice('you', 'en').label).toBe('Waiting on you')
    expect(priorityChoice('P1', 'vi')?.label).toBe('Cao')
    expect(isTaskLate({ due: '2026-12-23', state: 'moving' }, now)).toBe(true)
    expect(isTaskLate({ due: '2026-12-27', state: 'moving' }, now)).toBe(false)
    expect(isTaskLate({ state: 'lost' }, now)).toBe(true)
    expect(isMineTask({ state: 'moving', who: 'Iris Calloway' }, { id: 'iris', name: 'Iris Calloway' })).toBe(true)
    expect(isMineTask({ state: 'moving', who: 'Mateo Rossi' }, { id: 'iris', name: 'Iris Calloway' })).toBe(false)

    const organized = organizeTasks(
      [
        { id: 'T-1', title: 'Future ready', state: 'ready', due: '2026-12-29', who: 'Iris Calloway' },
        { id: 'T-2', title: 'Very late', state: 'moving', due: '2026-12-21', who: 'Iris Calloway' },
        { id: 'T-3', title: 'Yesterday late', state: 'review', due: '2026-12-24', who: 'Iris Calloway' },
        { id: 'T-4', title: 'Other person', state: 'moving', due: '2026-12-26', who: 'Mateo Rossi' },
        { id: 'T-5', title: 'Wait on me', state: 'you', due: '2026-12-27', who: 'Iris Calloway' },
      ],
      { id: 'iris', name: 'Iris Calloway' },
      'mine',
      now,
    )
    expect(organized.mineCount).toBe(4)
    expect(organized.allCount).toBe(5)
    expect(organized.late.map((one) => one.id)).toEqual(['T-2', 'T-3'])
    expect(organized.groups.map((one) => one.state)).toEqual(['you', 'ready'])
  })
})

describe('added figures from connect server clients', () => {
  it('exposes phone, since, todayCount, lastMessageAt, unreachableSince and sanitized address in whatsapp wire status without leaking token', async () => {
    const now = Date.now()
    const held = bare({ name: 'Quay Test', places: ['+whatsapp'] }, { id: 'ann', name: 'Ann Lee' })
    held.thread = [{ id: 'th-1', wire: 'whatsapp', who: { name: 'Mina', phone: '442079460131', user: MINA }, state: 'open', at: now - 120_000, made: now - 120_000, read: {} }]
    held.turn = [
      { id: 'tu-1', thread: 'th-1', way: 'in', by: '', at: now - 120_000, words: 'Hi there', state: 'sent' },
      { id: 'tu-2', thread: 'th-1', way: 'in', by: '', at: now - 60_000, words: 'Are you open?', state: 'sent' },
    ]
    const box = new Box(memorySource(held), held)
    let online = true
    const secretToken = 'super-secret-wa-token-never-shown'
    const fakeFetch: typeof fetch = async () => {
      if (!online) throw new Error('ECONNREFUSED')
      return new Response(JSON.stringify({
        link: { state: 'connected', loggedIn: true, connected: true, since: Math.floor((now - 3_600_000) / 1000), phone: '+1 555 0142' },
        counts: { chats: 4, messages: 19, unread: 1 },
        sendEnabled: true,
      }), { status: 200, headers: { 'content-type': 'application/json' } })
    }
    const bridge = openWhatsappLink({
      box,
      inTurn: async (run) => run(),
      getConfig: async () => ({ url: 'http://127.0.0.1:5480', token: secretToken, chats: [MINA] }),
      isEnabled: () => true,
      fetch: fakeFetch,
      sse: false,
      pollMs: 0,
    })

    const up = await bridge.status()
    expect(JSON.stringify(up)).not.toContain(secretToken)
    expect(up.phone).toBe('+1 555 0142')
    expect(up.since).toBeGreaterThan(now - 3_700_000)
    expect(up.todayCount).toBe(2)
    expect(up.lastMessageAt).toBe(now - 60_000)
    expect(up.address).toBe('http://127.0.0.1:5480')
    expect(up.chatLimit).toBe(1)
    expect(up.unreachableSince).toBeUndefined()

    online = false
    const down = await bridge.status()
    expect(down.reachable).toBe(false)
    expect(down.unreachableSince).toBeTypeOf('number')
    expect(JSON.stringify(down)).not.toContain(secretToken)
  })

  it('parses updatedAt on client-desk items and preserves due/who/yours/why/address on task-os items', async () => {
    const desk = await fetchClientDeskStatus({ url: 'https://status.example.com' }, true, async () =>
      new Response(JSON.stringify({
        title: 'Quay Status',
        items: [{ id: 'c1', title: 'Dock lighting', stage: 'done', updatedAt: '2026-12-24T10:00:00Z' }],
      }), { status: 200, headers: { 'content-type': 'application/json' } }),
    )
    expect(desk.items?.[0]?.updatedAt).toBe(Date.parse('2026-12-24T10:00:00Z'))

    const tasks = await fetchTaskOsStatus({ url: 'http://127.0.0.1:5495', house: 'quay' }, true, async () =>
      new Response(JSON.stringify({
        houses: [{
          id: 'quay',
          name: 'Quay',
          counts: { you: 1 },
          work: [{ id: 'T-9', title: 'Check moorings', state: 'you', priority: 'P1', due: '2026-12-22', who: 'Ann Lee', yours: 'Confirm berth 4', why: 'Storm forecast' }],
        }],
      }), { status: 200, headers: { 'content-type': 'application/json' } }),
    )
    expect(tasks.address).toBe('http://127.0.0.1:5495')
    expect(tasks.items?.[0]).toMatchObject({ id: 'T-9', due: '2026-12-22', who: 'Ann Lee', yours: 'Confirm berth 4', why: 'Storm forecast' })
  })

  it('parses real task-os API RPC work lines (including WA- ids, spaced states, priority, owner, blocker and score) without leaking token', async () => {
    const secret = 'task-os-secret-token-never-shown'
    const rpcText = [
      '4 in all',
      'T-7    Moving       [P1] Fix the stock import · Nora · ★84 · 2 h ago',
      'WA-12  Waits on you Check supplier list · Ana · waits for T-4 · ★90 · just now',
      'T-104  To check     [P2] Ship phone fast-open · 3 d ago',
      'T-9    Blocked      Review payroll · Đức · waits for T-8 · 1 d ago',
      'T-50   Done         Old closed task · Nora · 4 d ago',
    ].join('\n')

    const status = await fetchTaskOsStatus(
      { url: 'http://127.0.0.1:5495', house: 'mill-lane', token: secret },
      true,
      async () =>
        new Response(JSON.stringify({ result: { content: [{ text: rpcText }] } }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
    )
    expect(JSON.stringify(status)).not.toContain(secret)
    expect(status.reachable).toBe(true)
    expect(status.mode).toBe('api')
    expect(status.items).toEqual([
      { id: 'T-7', title: 'Fix the stock import', state: 'moving', priority: 'P1', score: 84, who: 'Nora' },
      { id: 'WA-12', title: 'Check supplier list', state: 'you', score: 90, who: 'Ana', why: 'waits for T-4' },
      { id: 'T-104', title: 'Ship phone fast-open', state: 'review', priority: 'P2' },
      { id: 'T-9', title: 'Review payroll', state: 'blocked', who: 'Đức', why: 'waits for T-8' },
    ])

    const empty = await fetchTaskOsStatus(
      { url: 'http://127.0.0.1:5495', house: 'mill-lane', token: secret },
      true,
      async () =>
        new Response(JSON.stringify({ result: { content: [{ text: 'Nothing like that is open.' }] } }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
    )
    expect(empty.items).toEqual([])

    const legacy = await fetchTaskOsStatus(
      { url: 'http://127.0.0.1:5495', house: 'mill-lane', token: secret },
      true,
      async () =>
        new Response(JSON.stringify({ result: { content: [{ text: 'T-12 · [P1] Legacy item (moving)' }] } }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
    )
    expect(legacy.items).toEqual([{ id: 'T-12', priority: 'P1', title: 'Legacy item', state: 'moving' }])

    // UI never says "Nothing open right now" when API tasks are parsed or when unparsed open summary text is shown.
    const box = makeBox({
      own: async () => status,
    })
    const el = await mount(box, h(TaskOsPanel))
    expect(el.textContent).toContain('1 open')
    expect(el.textContent).toContain('My tasks (1)')
    expect(el.textContent).toContain('Whole house (4)')
    expect(el.textContent).toContain('Check supplier list')
    expect(el.textContent).not.toContain('Nothing open right now')

    const wholeBtn = [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('Whole house (4)'))!
    expect(wholeBtn).toBeTruthy()
    await act(async () => { wholeBtn.click() })
    await act(async () => {})
    expect(el.textContent).toContain('4 open')
    expect(el.textContent).toContain('Fix the stock import')
    expect(el.textContent).toContain('Ship phone fast-open')
    expect(el.textContent).toContain('Review payroll')

    const fallbackBox = makeBox({
      own: async () => ({
        configured: true,
        enabled: true,
        reachable: true,
        mode: 'api',
        houseId: 'mill-lane',
        houseName: 'Mill Lane',
        items: [],
        summary: '2 in all\nCUSTOM-99 something unexpected',
      }),
    })
    const elFallback = await mount(fallbackBox, h(TaskOsPanel))
    expect(elFallback.textContent).not.toContain('Nothing open right now')
    expect(elFallback.textContent).toContain('Open work from task board')
    expect(elFallback.textContent).toContain('CUSTOM-99 something unexpected')
  })
})

describe('connect pages UI and Inbox settings', () => {
  it('shows the team-visibility warning BEFORE the QR code in scan state, and shows the QR + 3 steps after confirmation', async () => {
    location.hash = '#/whatsapp?state=scan'
    const box = makeBox()
    const el = await mount(box, h(WhatsappConnectPage))

    expect(el.textContent).toContain('Everyone on the team will see every chat on this phone')
    expect(el.querySelector('.ws-cwa-qr-svg')).toBeNull()
    expect(el.querySelector('details')?.open).toBe(false)

    const btn = [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('I understand, show the code'))!
    expect(btn).toBeTruthy()
    await act(async () => { btn.click() })
    await act(async () => {})

    expect(el.querySelector('.ws-cwa-qr-svg')).not.toBeNull()
    expect(el.querySelectorAll('.ws-cwa-step')).toHaveLength(3)
  })

  it('shows plain owner language for connected, readonly, unconfigured and unreachable states, keeping WA_SEND=1 inside closed details', async () => {
    for (const [state, expectText] of [
      ['connected', 'Messages to +1 555 0142 arrive in the Inbox'],
      ['readonly', 'reading only'],
      ['unconfigured', 'WhatsApp is not set up yet'],
      ['unreachable', 'WhatsApp has not answered since'],
    ] as const) {
      location.hash = `#/whatsapp?state=${state}`
      const el = await mount(makeBox(), h(WhatsappConnectPage))
      expect(el.textContent).toContain(expectText)
      const details = el.querySelector('details')!
      expect(details.open).toBe(false)
      // Remove the closed <details> from visible text check: programmer terms never appear outside it.
      const clone = el.cloneNode(true) as HTMLElement
      clone.querySelector('details')?.remove()
      expect(clone.textContent).not.toContain('WA_SEND=1')
      expect(clone.textContent).not.toContain('WA_LINK_URL')
    }
  })

  it('renders Client page with human stage words (never raw codes) and Vietnamese copy', async () => {
    location.hash = '#/client-desk'
    const elEn = await mount(makeBox({ lang: 'en' }), h(ClientDeskPanel))
    expect(elEn.textContent).toContain('Waiting on the client')
    expect(elEn.textContent).toContain('Last things done')
    expect(elEn.textContent).toContain('Waiting on you')
    expect(elEn.textContent).toContain('Finished')
    expect(elEn.querySelector('progress')).not.toBeNull()

    const elVi = await mount(makeBox({ lang: 'vi' }), h(ClientDeskPanel))
    expect(elVi.textContent).toContain('Đang chờ khách hàng')
    expect(elVi.textContent).toContain('Các mục vừa hoàn thành')
    expect(elVi.textContent).toContain('Đang chờ bạn')
  })

  it('renders Task board with late work first and says "only this house’s tasks" exactly once', async () => {
    location.hash = '#/task-os'
    const held = agency()
    const box = makeBox({ held })
    const el = await mount(box, h(TaskOsPanel))
    const text = el.textContent ?? ''
    const matches = text.match(/Only Paper Moon’s tasks appear here\./g) ?? []
    expect(matches).toHaveLength(1)
    const heads = [...el.querySelectorAll('.ws-cto-section-head')].map((one) => one.textContent ?? '')
    expect(heads[0]).toContain('Late')
    expect(el.querySelector('details')?.open).toBe(false)
  })

  it('shows both WhatsApp ways side by side in Inbox settings and lets only owners turn on the phone block when off', async () => {
    // Owner with whatsapp block OFF: clicking Turn on turns it on.
    const ownerBox = makeBox({ access: 'owner', places: [] })
    expect(isOn(ownerBox.one('house', 'house')!, 'whatsapp')).toBe(false)
    const elOwner = await mount(ownerBox, h(InboxSettings))
    expect(elOwner.textContent).toContain('Official WhatsApp service')
    expect(elOwner.textContent).toContain('Your own phone with a code')
    const turnOnBtn = [...elOwner.querySelectorAll('button')].find((b) => b.textContent?.includes('Turn on and open'))!
    expect(turnOnBtn).toBeTruthy()
    await act(async () => { turnOnBtn.click() })
    expect(isOn(ownerBox.one('house', 'house')!, 'whatsapp')).toBe(true)

    // Non-owner with whatsapp block OFF: cannot turn it on.
    const memberBox = makeBox({ access: 'member', places: [] })
    const elMember = await mount(memberBox, h(InboxSettings))
    expect([...elMember.querySelectorAll('button')].find((b) => b.textContent?.includes('Turn on and open'))).toBeUndefined()
    expect(elMember.textContent).toContain('An owner sets this')
  })
})

describe('connect pages house-style and scale hygiene', () => {
  const connectDir = resolve(import.meta.dirname, '../workspace/connect')

  it('keeps all connect CSS and TSX strictly on the design scale', () => {
    const out = spawnSync(process.execPath, [resolve(import.meta.dirname, '../bin/one-scale.mjs'), connectDir], { encoding: 'utf8' })
    expect(out.status, out.stdout + out.stderr).toBe(0)
  })

  it('sends nobody from the demo to an address that does not exist', () => {
    expect(readFileSync(resolve(connectDir, 'pretend.ts'), 'utf8')).not.toMatch(/https?:\/\/[\w.-]*example\.|127\.0\.0\.1|localhost/)
  })

  it('uses no inline style props, no uppercase text-transform, and enforces 44px phone targets', () => {
    for (const name of ['whatsapp', 'client-desk', 'task-os'] as const) {
      const tsx = readFileSync(resolve(connectDir, name, 'page.tsx'), 'utf8')
      const css = readFileSync(resolve(connectDir, name, 'page.css'), 'utf8')
      expect(tsx, `${name}/page.tsx inline style`).not.toMatch(/\bstyle=\{\{/)
      expect(css, `${name}/page.css uppercase`).not.toMatch(/text-transform\s*:\s*uppercase/i)
      expect(css, `${name}/page.css @layer app`).toContain('@layer app')
      expect(css, `${name}/page.css 44px touch`).toContain('44px')
    }
  })
})
