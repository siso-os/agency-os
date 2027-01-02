// @vitest-environment jsdom
// Synthetic only: verifies bilingual (EN + VI) Approval Friction Meter UI inside the existing Approvals screen,
// kit <Select> window switching, empty state, and RBAC restriction for standard members.
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { setLocale, ToastProvider } from '@siso-blocks/ui'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import type { Deed, Gate, Held, Person, Role } from '../workspace/src/base/model.ts'
import { REVERSAL } from '../workspace/src/yes/gate.ts'
import Yes from '../workspace/src/yes/yes.tsx'

const glass = vi.hoisted(() => ({ wide: false }))
vi.mock('../workspace/src/yes/wide.ts', () => ({ useWide: () => glass.wide }))

const DAY_MS = 86_400_000
const HOUR_MS = 3_600_000

beforeEach(() => setLocale('en'))
afterEach(() => {
  document.body.innerHTML = ''
  setLocale('en')
})

function makeBox(who: string, lang: 'en' | 'vi', deeds: Deed[], gates: Gate[] = []): Box {
  const now = Date.now()
  const base = bare({ name: 'Sample Studio', currency: 'USD', lang }, { id: 'owner-1', name: 'Owner One' })
  const deputyRole: Role = {
    id: 'role-deputy',
    name: 'Deputy',
    icon: 'Shield',
    order: 1,
    deputy: true,
    opens: ['yes'],
    parts: {},
    tables: {},
    by: 'owner-1',
    at: now - 30 * DAY_MS,
  }
  const staffRole: Role = {
    id: 'role-staff',
    name: 'Staff',
    icon: 'User',
    order: 2,
    opens: ['yes'],
    parts: {},
    tables: {},
    by: 'owner-1',
    at: now - 30 * DAY_MS,
  }
  const people: Person[] = [
    { ...base.person![0]!, email: 'owner-1@example.com' },
    { id: 'deputy-1', name: 'Deputy One', role: 'Deputy', team: '', email: 'deputy-1@example.com', access: 'member', roles: ['role-deputy'] },
    { id: 'staff-1', name: 'Staff One', role: 'Staff', team: '', email: 'staff-1@example.com', access: 'member', roles: ['role-staff'] },
    { id: 'bot-1', name: 'Helper', role: 'Assistant', team: '', email: 'bot-1@example.com', access: 'member', agent: true, boss: 'owner-1' },
  ]
  const held: Held = {
    ...base,
    house: base.house!.map((h) => ({ ...h, lang, me: who })),
    role: [deputyRole, staffRole],
    person: people,
    gate: gates,
    deed: deeds,
  }
  setLocale(lang)
  return new Box(memorySource(), held)
}

function sampleDeeds(): Deed[] {
  const now = Date.now()
  return [
    ...Array.from({ length: 5 }, (_, i) => ({
      id: `lbl-${i}`,
      by: 'staff-1',
      at: now - (i + 1) * DAY_MS,
      tool: 'step',
      state: 'done' as const,
      changes: [],
      told: `Label ${i}`,
      labelProposal: { kind: 'brand' as const, code: `B${i}`, label: `Brand ${i}` },
      said: { by: 'owner-1', at: now - (i + 1) * DAY_MS + 2 * HOUR_MS },
    })),
    {
      id: 'dep-1',
      by: 'bot-1',
      at: now - 2 * DAY_MS,
      tool: 'step',
      state: 'done',
      changes: [],
      told: 'Deputy handled',
      labelProposal: { kind: 'brand', code: 'BD', label: 'Brand D' },
      said: { by: 'deputy-1', at: now - 2 * DAY_MS + HOUR_MS },
    },
    {
      id: 'rev-wait',
      by: 'staff-1',
      at: now - 30 * HOUR_MS,
      tool: 'step',
      state: 'asks',
      changes: [],
      told: 'Refund request',
      gates: [REVERSAL],
    },
    {
      id: 'old-40d',
      by: 'staff-1',
      at: now - 40 * DAY_MS,
      tool: 'step',
      state: 'done',
      changes: [],
      told: 'Older label',
      labelProposal: { kind: 'brand', code: 'BO', label: 'Brand Old' },
      said: { by: 'owner-1', at: now - 40 * DAY_MS + HOUR_MS },
    },
  ]
}

function renderYes(box: Box, path: string[]) {
  const into = document.body.appendChild(document.createElement('div'))
  const root = createRoot(into)
  act(() => {
    root.render(createElement(ToastProvider, null, createElement(BoxContext, { value: box }, createElement(Yes, { path }))))
  })
  return {
    into,
    unmount: () => {
      act(() => root.unmount())
      into.remove()
    },
  }
}

describe('Approval Friction Meter bilingual UI & RBAC', () => {
  it('renders KPI summary, per-kind friction breakdown, protected wall badge, weekly trend, and switches windows in EN', () => {
    const view = renderYes(makeBox('owner-1', 'en', sampleDeeds()), ['meter'])
    const html = view.into.innerHTML

    expect(html).toContain('Approval meter')
    expect(html).toContain('Waiting now')
    expect(html).toContain('over 24h')
    expect(html).toContain('Bottlenecks by approval type')
    expect(html).toContain('Protected gate')
    expect(html).toContain('Candidate to delegate or raise threshold')
    expect(html).toContain('Protected — keep owner guard')
    expect(html).toContain('Weekly trend')

    // Total in default 30d window is 7 (excludes 40d old deed)
    const kpiNumbers = [...view.into.querySelectorAll('[data-testid="approval-meter-kpis"] b')].map((el) => el.textContent)
    expect(kpiNumbers[0]).toBe('1') // waiting now
    expect(kpiNumbers[1]).toBe('7') // total in 30d

    // Switch window to 90d via Select -> total becomes 8
    const windowSelect = view.into.querySelector<HTMLSelectElement>('select[aria-label="Time range"]')!
    expect(windowSelect).toBeTruthy()
    act(() => {
      windowSelect.value = '90d'
      windowSelect.dispatchEvent(new Event('change', { bubbles: true }))
    })
    const kpiAfter = [...view.into.querySelectorAll('[data-testid="approval-meter-kpis"] b')].map((el) => el.textContent)
    expect(kpiAfter[1]).toBe('8')

    view.unmount()
  })

  it('renders natural Vietnamese copy in VI locale and empty state when no records exist', () => {
    const full = renderYes(makeBox('owner-1', 'vi', sampleDeeds()), ['meter'])
    expect(full.into.innerHTML).toContain('Đo lường duyệt')
    expect(full.into.innerHTML).toContain('7 ngày')
    expect(full.into.innerHTML).toContain('30 ngày')
    expect(full.into.innerHTML).toContain('90 ngày')
    expect(full.into.innerHTML).toContain('Tất cả')
    expect(full.into.innerHTML).toContain('Điểm nghẽn theo loại duyệt')
    expect(full.into.innerHTML).toContain('Cổng bảo vệ')
    expect(full.into.innerHTML).toContain('Có thể giao phó hoặc nới ngưỡng')
    expect(full.into.innerHTML).toContain('Xu hướng theo tuần')
    full.unmount()

    const empty = renderYes(makeBox('deputy-1', 'vi', []), ['meter'])
    expect(empty.into.innerHTML).toContain('Chưa có lượt duyệt trong khoảng này')
    expect(empty.into.querySelector('[data-testid="approval-meter-kpis"]')).toBeNull()
    empty.unmount()
  })

  it('hides the meter link from regular staff and renders restricted notice on direct navigation', () => {
    const staffQueue = renderYes(makeBox('staff-1', 'en', sampleDeeds()), [])
    expect(staffQueue.into.innerHTML).not.toContain('#/yes/meter')
    staffQueue.unmount()

    const ownerQueue = renderYes(makeBox('owner-1', 'en', sampleDeeds()), [])
    expect(ownerQueue.into.innerHTML).toContain('#/yes/meter')
    ownerQueue.unmount()

    const staffDirect = renderYes(makeBox('staff-1', 'en', sampleDeeds()), ['meter'])
    expect(staffDirect.into.querySelector('[data-testid="approval-meter-restricted"]')).toBeTruthy()
    expect(staffDirect.into.querySelector('[data-testid="approval-meter-kpis"]')).toBeNull()
    expect(staffDirect.into.innerHTML).toContain('Owners and deputies only')
    staffDirect.unmount()
  })
})
