// @vitest-environment jsdom
// Settings, Data and Server health UI for off-server backups: quiet on OK, red with guidance on faults, calm with setup lines on NO_TARGET,
// English and Vietnamese, and hidden from non-owners.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { setLocale, ToastProvider } from '@siso-blocks/ui'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Person, Source } from '../workspace/src/base/model.ts'
import { SettingsPage } from '../workspace/src/settings/settings.tsx'
import type { Watching } from '../workspace/src/watch/names.ts'
import type { OffsiteCode, OffsiteSaid } from '../workspace/src/watch/offsite.ts'
import { OffsiteRow } from '../workspace/src/watch/offsite-row.tsx'
import { pretendWatch } from '../workspace/src/watch/pretend.ts'

let host: HTMLElement
let root: ReturnType<typeof createRoot>
const MINUTE = 60_000

beforeEach(() => {
  setLocale('en')
  sessionStorage.clear()
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
})

afterEach(async () => {
  await act(async () => { root.unmount() })
  host.remove()
})

function makeBox({ lang = 'en', access = 'owner', watch }: { lang?: 'en' | 'vi'; access?: Person['access']; watch?: Source['watch'] } = {}) {
  setLocale(lang)
  const held = bare({ lang }, { id: 'ann', name: 'Ann' })
  if (access !== 'owner') {
    held.person!.push({ id: 'bob', name: 'Bob', access, role: 'Staff', team: 'Ops', email: 'bob@example.com' })
    held.house![0]!.me = 'bob'
  }
  const source = Object.assign(memorySource(), watch ? { watch } : {}) as Source
  const box = new Box(source, held)
  if (access !== 'owner') box.me = 'bob'
  return box
}

const watchOf = (offsite: OffsiteSaid, now = Date.now()): NonNullable<Source['watch']> => {
  const said = async (): Promise<Watching> => ({
    now,
    looked: now - MINUTE,
    wrong: [],
    things: [],
    copies: { looked: 0, many: 0 },
    offsite,
    outside: { can: true, on: false },
  })
  return { look: said, copy: said, outside: said, try: said, add: said, end: said, seen: said }
}

describe('OffsiteRow and Settings, Data', () => {
  it('shows quiet arrived time in English and Vietnamese, and matches showroom pretendWatch (40s ago)', async () => {
    const enBox = makeBox({ lang: 'en' })
    Object.assign(enBox.source, pretendWatch(enBox))
    await act(async () => { root.render(h(ToastProvider, null, h(BoxContext, { value: enBox }, h(OffsiteRow)))) })
    expect(host.textContent).toContain('Copy in another place')
    expect(host.textContent).toMatch(/40 seconds ago|41 seconds ago/)
    expect(host.querySelector('[role="alert"]')).toBeNull()

    const viBox = makeBox({ lang: 'vi' })
    Object.assign(viBox.source, pretendWatch(viBox))
    await act(async () => { root.render(h(ToastProvider, null, h(BoxContext, { value: viBox }, h(OffsiteRow)))) })
    expect(host.textContent).toContain('Bản sao ngoài máy chủ')
    expect(host.textContent).toMatch(/40 giây trước|41 giây trước/)
    expect(host.querySelector('[role="alert"]')).toBeNull()
  })

  it.each(['STALE', 'CHECK_STOPPED', 'STATUS_UNREADABLE', 'UNREACHABLE', 'PRUNE_OVERDUE', 'DISK_FULL', 'WRONG_KEY', 'DAMAGED', 'ERROR'] as OffsiteCode[])('renders %s in red with plain words and what to do in both languages', async (code) => {
    const now = Date.UTC(2026, 11, 1, 10)
    const enBox = makeBox({ lang: 'en', watch: watchOf({ code, at: now - 10 * MINUTE }, now) })
    await act(async () => { root.render(h(ToastProvider, null, h(BoxContext, { value: enBox }, h(OffsiteRow)))) })
    const alertEn = host.querySelector('[role="alert"]')
    expect(alertEn).not.toBeNull()
    expect(alertEn!.className).toContain('ws-watch-offsite-bad')
    const enText = alertEn!.textContent!
    expect(enText.length).toBeGreaterThan(25)

    const viBox = makeBox({ lang: 'vi', watch: watchOf({ code, at: now - 10 * MINUTE }, now) })
    await act(async () => { root.render(h(ToastProvider, null, h(BoxContext, { value: viBox }, h(OffsiteRow, { key: 'vi' })))) })
    const alertVi = host.querySelector('[role="alert"]')
    expect(alertVi).not.toBeNull()
    expect(alertVi!.textContent).not.toBe(enText)
  })

  it('shows a calm sentence on NO_TARGET and opens the two setup lines on "How to turn it on" (EN and VI)', async () => {
    for (const [lang, calm, btnLabel] of [
      ['en', 'All copies lie on this same server.', 'How to turn it on'],
      ['vi', 'Mọi bản sao đang nằm trên cùng máy chủ này.', 'Cách bật'],
    ] as const) {
      const box = makeBox({ lang, watch: watchOf({ code: 'NO_TARGET' }) })
      await act(async () => { root.render(h(ToastProvider, null, h(BoxContext, { value: box }, h(OffsiteRow, { key: lang })))) })
      expect(host.textContent).toContain(calm)
      expect(host.querySelector('[role="alert"]')).toBeNull()
      expect(host.textContent).not.toContain('offsite-init.mjs')

      const btn = [...host.querySelectorAll('button')].find((one) => one.textContent?.includes(btnLabel))!
      expect(btn).toBeTruthy()
      await act(async () => { btn.click() })
      expect(host.textContent).toContain('sudo node ops/restore/offsite-init.mjs')
      expect(host.textContent).toContain('sudo node ops/restore/install-systemd.mjs')
      expect(host.textContent).toContain('<sftp:user@host:/path|s3:https://endpoint/bucket/prefix>')
    }
  })

  it('never renders the off-server row or calls watch.look for a non-owner on Settings, Data', async () => {
    let calls = 0
    const watch = watchOf({ code: 'OK', at: Date.now() - 40_000 })
    const countedWatch: NonNullable<Source['watch']> = {
      ...watch,
      look: async () => { calls += 1; return watch.look() },
    }
    const memberBox = makeBox({ access: 'member', watch: countedWatch })
    await act(async () => { root.render(h(ToastProvider, null, h(BoxContext, { value: memberBox }, h(SettingsPage, { path: ['data'], modules: [] })))) })
    expect(calls).toBe(0)
    expect(host.textContent).not.toContain('Copy in another place')

    const ownerBox = makeBox({ access: 'owner', watch: countedWatch })
    await act(async () => { root.render(h(ToastProvider, null, h(BoxContext, { value: ownerBox }, h(SettingsPage, { path: ['data'], modules: [] })))) })
    expect(calls).toBeGreaterThan(0)
    expect(host.textContent).toContain('Copy in another place')
  })
})

it('puts proven recovery beside the latest off-server copy without inferring it from freshness', async () => {
  const now = Date.now()
  for (const [lang, phrase] of [['en', 'Last proven recovery'], ['vi', 'Lần khôi phục đã xác minh']] as const) {
    const box = makeBox({ lang, watch: watchOf({ code: 'OK', at: now - MINUTE, restored: now - 2 * MINUTE }, now) })
    await act(async () => { root.render(h(ToastProvider, null, h(BoxContext, { value: box }, h(OffsiteRow, { key: lang })))) })
    expect(host.textContent).toContain(phrase)
    expect(host.textContent).toContain('2 ')
  }
})
