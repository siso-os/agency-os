// @vitest-environment jsdom
// Tests for the people lane: customer-card (country-agnostic + pure helpers), profile-page/day-hero covers,
// org-chart full height, directory card click & hover message action, approval-card rules, merge-preview,
// ageing-bar, staff-chip, inline-edit caret/URL, period week bounds, empty/save classifiers, and search-pick.
import { act, createElement as h } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import {
  CustomerCard,
  MergePreview,
  canDeleteCustomer,
  checkTaxInvoiceBuyer,
  customerReceivableTotal,
  foldCustomerName,
  formatCivilDate,
  isDuplicateCustomer,
  isPromiseFulfilled,
  mergeAttribution,
  normalizePhone,
  sanitizeAdTouch,
  twoWayNet,
} from '../src/customers/index.ts'
import {
  ApprovalCard,
  StaffChip,
  avatarTone,
  canApproveRequest,
  hasRelevantChange,
  payableClaimTotal,
  recentAccountChangeDays,
  resolveDecisionPrecedence,
  stripPersonalFields,
} from '../src/people/index.ts'
import { Directory, EditProfile, OrgChart, ProfilePage } from '../src/profile/index.ts'
import { DayHero, rankWorkRows, readinessOf } from '../src/pages/index.ts'
import {
  classifyEmptyCause,
  classifySaveStatus,
  formatWithCaret,
  localWeekBounds,
  normalizeSaveUrl,
  stripInvisible,
} from '../src/parts/index.ts'

let root: Root | undefined
let host: HTMLElement

beforeAll(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
})

beforeEach(() => {
  setLocale('en')
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
  }))
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})

afterEach(async () => {
  if (root) {
    await act(async () => { root?.unmount() })
    root = undefined
  }
  host.remove()
  vi.unstubAllGlobals()
})

const render = (node: ReturnType<typeof h>) => act(async () => { root!.render(node) })

describe('customer-card and customer pure rules', () => {
  it('takes phone, address, and tax ID from host with no country assumed', async () => {
    await render(h(CustomerCard, {
      code: 'ACCT-901',
      name: 'Northwind Hardware Ltd',
      phone: '+44 20 7946 0958',
      address: ['14 King Street', 'London EC2V 8EA', 'UK'],
      taxId: 'GB-123456789',
      taxIdLabel: 'VAT',
      debt: 50000,
      payable: 15000,
      lastOrderAt: '2026-11-02',
      orders: 4,
    }))
    const text = host.textContent ?? ''
    expect(text).toContain('+44 20 7946 0958')
    expect(text).toContain('14 King Street, London EC2V 8EA, UK')
    expect(text).toContain('VAT')
    expect(text).toContain('GB-123456789')
    expect(text).toContain('We owe')
    expect(text).toContain('Net balance')
  })

  it('formats civil YYYY-MM-DD dates identically without timezone shifts', () => {
    expect(formatCivilDate('2026-03-01', 'en-GB')).toBe('01/03/2026')
    expect(formatCivilDate('1990-12-31', 'en-GB')).toBe('31/12/1990')
  })

  it('rejects placeholder buyer names on tax invoices and requires tax details only for B2B', () => {
    expect(checkTaxInvoiceBuyer({ name: 'Null', isBusiness: false }).ok).toBe(false)
    expect(checkTaxInvoiceBuyer({ name: 'No name yet', isBusiness: false }).ok).toBe(false)
    expect(checkTaxInvoiceBuyer({ name: 'Jane Smith', isBusiness: false }).ok).toBe(true)
    const biz = checkTaxInvoiceBuyer({ name: 'Jane', isBusiness: true })
    expect(biz.ok).toBe(false)
    expect(biz.errors.map((e) => e.field)).toEqual(['companyName', 'taxId', 'address'])
    expect(checkTaxInvoiceBuyer({ isBusiness: true, companyName: 'Harbour Co', taxId: 'US-99-123', address: '1 Main St' }).ok).toBe(true)
  })

  it('folds Vietnamese đ/Đ and combining marks, normalizes phones, never matches duplicates by name alone', () => {
    expect(foldCustomerName('Đặng Dũng')).toBe('dang dung')
    expect(normalizePhone('+84 (090) 123-4567')).toBe('+840901234567')
    expect(isDuplicateCustomer({ name: 'Sam Lee', phone: '0901111111' }, { name: 'Sam Lee', phone: '0902222222' })).toBe(false)
    expect(isDuplicateCustomer({ name: 'A', phone: '+84 90 123 4567' }, { name: 'B', phone: '+84901234567' })).toBe(true)
  })

  it('guards archive vs delete, strips PII from ad touch, preserves attribution order', () => {
    expect(canDeleteCustomer(2)).toEqual({ allowDelete: false, action: 'archive' })
    expect(canDeleteCustomer(0)).toEqual({ allowDelete: true, action: 'delete' })
    expect(sanitizeAdTouch('+84 903 123 456')).toBeNull()
    expect(sanitizeAdTouch('buyer@example.com')).toBeNull()
    expect(sanitizeAdTouch('CAMP-2026-Q4')).toBe('CAMP-2026-Q4')
    const merged = mergeAttribution(
      { first: { source: 'new', at: '2026-10-10T10:00:00Z' }, last: { source: 'newer', at: '2026-10-12T10:00:00Z' } },
      { source: 'old', at: '2026-10-08T10:00:00Z' },
    )
    expect(merged.first.source).toBe('old')
    expect(merged.last.source).toBe('newer')
  })

  it('handles ageing-bar promise fulfilment, COD exclusion, and two-way net', () => {
    expect(isPromiseFulfilled(1000, [{ amount: 1000, voided: true }])).toBe(false)
    expect(isPromiseFulfilled(1000, [{ amount: 1000, voided: false }])).toBe(true)
    expect(customerReceivableTotal([
      { openAmount: 500, cancelled: true },
      { openAmount: 300, cod: true, codReconciled: false },
      { openAmount: 200, cod: true, codReconciled: true },
      { openAmount: 100 },
    ])).toBe(300)
    expect(twoWayNet(500, 200)).toBe(300)
  })

  it('replaces MergePreview submit when an existingProposal is waiting', async () => {
    const onOpen = vi.fn()
    await render(h(MergePreview, {
      aLabel: 'A',
      bLabel: 'B',
      fields: [{ key: 'n', label: 'Name', a: 'Ann', b: 'Anne' }],
      existingProposal: { id: 'mp-1', onOpen },
      onMerge: vi.fn(),
    }))
    expect(host.textContent).toContain('Open waiting proposal')
    expect(host.textContent).not.toContain('Merge, keeping')
    await act(async () => { (host.querySelector('button') as HTMLButtonElement).click() })
    expect(onOpen).toHaveBeenCalledTimes(1)
  })
})

describe('profile-page, day-hero, org-chart, directory, edit-profile', () => {
  it('renders custom cover nodes on ProfilePage and DayHero', async () => {
    await render(h(ProfilePage, {
      person: { id: 'p1', name: 'Hana Le', role: 'Lead', team: 'Ops' },
      cover: h('div', { 'data-testid': 'custom-cover' }, 'Backdrop'),
    }))
    expect(host.querySelector('[data-testid="custom-cover"]')).not.toBeNull()
    expect(host.querySelector('.bos-prof-cover')?.hasAttribute('data-custom')).toBe(true)

    await render(h(DayHero, {
      title: 'Good morning',
      date: '23 Dec',
      lines: [],
      cover: h('div', { 'data-testid': 'hero-cover' }, 'Backdrop'),
    }))
    expect(host.querySelector('[data-testid="hero-cover"]')).not.toBeNull()
    expect(host.querySelector('.bos-hero')?.hasAttribute('data-cover')).toBe(true)
  })

  it('opens the person when clicking anywhere on a Directory card and marks message for hover/focus reveal', async () => {
    const onOpen = vi.fn()
    const onMessage = vi.fn()
    await render(h(Directory, {
      people: [{ id: '1', name: 'Hana Le', role: 'Lead', presence: 'online' }],
      onOpen,
      onMessage,
    }))
    const hit = host.querySelector('.bos-dir-card-hit') as HTMLButtonElement
    expect(hit).not.toBeNull()
    await act(async () => { hit.click() })
    expect(onOpen).toHaveBeenCalledTimes(1)
    const msg = host.querySelector('.bos-dir-msg') as HTMLButtonElement
    expect(msg).not.toBeNull()
    await act(async () => { msg.click() })
    expect(onMessage).toHaveBeenCalledTimes(1)
    expect(onOpen).toHaveBeenCalledTimes(1)
  })

  it('does not pin OrgChart stage to a short fixed inline height when height prop is omitted', async () => {
    await render(h(OrgChart, {
      nodes: [
        { id: '1', name: 'Root', role: 'CEO' },
        { id: '2', managerId: '1', name: 'Lead', role: 'VP' },
      ],
    }))
    const stage = host.querySelector('.bos-org-stage') as HTMLElement
    expect(stage.style.blockSize).toBe('')
  })

  it('renders EditProfile safely against an empty partial payload', async () => {
    await render(h(EditProfile, {
      person: {} as Parameters<typeof EditProfile>[0]['person'],
    }))
    expect(host.querySelector('.bos-edit')).not.toBeNull()
  })
})

describe('approval-card and staff-chip rules', () => {
  it('enforces restrictive decision precedence, SoD, live bank warning, personal-field strip, and payable claims', () => {
    const approved = { verdict: 'approved' as const, by: 'm1', at: '2026-12-23T08:05:00Z' }
    const revoked = { verdict: 'revoked' as const, by: 'm2', at: '2026-12-23T08:01:00Z' }
    expect(resolveDecisionPrecedence(revoked, approved).verdict).toBe('revoked')
    expect(canApproveRequest({ requestedBy: 'a', me: 'a' })).toEqual({ allowed: false, reason: 'self' })
    expect(canApproveRequest({ requestedBy: 'a', me: 'b', priorApprovers: ['b'] })).toEqual({ allowed: false, reason: 'duplicate-approver' })
    expect(recentAccountChangeDays('2026-12-10T00:00:00Z', new Date('2026-12-23T00:00:00Z'))).toBe(13)
    expect(recentAccountChangeDays('2026-11-01T00:00:00Z', new Date('2026-12-23T00:00:00Z'))).toBeNull()
    expect(hasRelevantChange({ amount: 100, note: 'a' }, { amount: 100, note: 'b' }, ['amount'])).toBe(false)
    expect(hasRelevantChange({ amount: 100, note: 'a' }, { amount: 200, note: 'a' }, ['amount'])).toBe(true)
    expect(stripPersonalFields([{ key: 'id', personal: true }, { key: 'amount' }])).toEqual([{ key: 'amount' }])
    expect(payableClaimTotal([
      { amount: 500, approved: false, hasEvidence: true },
      { amount: 300, approved: true, hasEvidence: false },
      { amount: 200, approved: true, hasEvidence: true, periodOpen: true },
    ])).toBe(200)
  })

  it('shows plain overdue wording (no SLA), live bank warning, and stale close action', async () => {
    const onCloseOutdated = vi.fn()
    await render(h(ApprovalCard, {
      title: 'Pay supplier',
      owningTeam: 'Finance',
      overdue: true,
      requestedBy: 'a',
      requestedAt: '2026-12-20T09:00:00Z',
      bankChangedAt: '2026-12-15T00:00:00Z',
      now: new Date('2026-12-23T00:00:00Z'),
      stale: true,
      onCloseOutdated,
      me: 'b',
      onApprove: vi.fn(),
    }))
    const text = host.textContent ?? ''
    expect(text).toContain('Overdue for review')
    expect(text).not.toMatch(/\bSLA\b/)
    expect(text).toContain('Payout account changed')
    expect(text).toContain('Close outdated')
  })

  it('assigns deterministic avatar tones from stable IDs', () => {
    expect(avatarTone('usr_42')).toBe(avatarTone('usr_42'))
    expect(StaffChip).toBeDefined()
  })
})

describe('parts and pages helpers', () => {
  it('preserves caret position while formatting integers and normalizes URLs without invisible marks', () => {
    const formatted = formatWithCaret('123456', 3)
    expect(formatted.text).toContain('123')
    expect(formatted.text).toContain('456')
    expect(normalizeSaveUrl('Https://example.com/a')).toEqual({ ok: true, url: 'https://example.com/a' })
    expect(normalizeSaveUrl('https://example.com/\u200B')).toEqual({ ok: false, error: 'invisible' })
    expect(stripInvisible('A\u200BB')).toBe('AB')
  })

  it('prioritizes empty causes and classifies HTTP save errors honestly', () => {
    expect(classifyEmptyCause({ denied: true, searchQuery: 'abc' })).toBe('denied')
    expect(classifyEmptyCause({ error: true, offline: true })).toBe('error')
    expect(classifyEmptyCause({ searchQuery: 'abc', filtered: true })).toBe('search')
    expect(classifySaveStatus(409)).toBe('conflict')
    expect(classifySaveStatus(422)).toBe('validation')
    expect(classifySaveStatus(403)).toBe('forbidden')
  })

  it('computes DST-safe 7-day local calendar weeks and ranks blocked work rows first', () => {
    const wk = localWeekBounds(new Date('2026-11-02T01:00:00Z'), 'America/New_York') // Sunday evening local
    expect(wk.from).toBe('2026-10-26')
    expect(wk.to).toBe('2026-11-01')
    expect(wk.endExclusive).toBe('2026-11-02')
    const ranked = rankWorkRows([{ opsState: 'healthy' as const }, { opsState: 'blocked' as const }, { opsState: 'paused' as const }])
    expect(ranked.map((r) => r.opsState)).toEqual(['blocked', 'paused', 'healthy'])
    expect(readinessOf([{ ok: true, reason: '' }, { ok: false, reason: 'Missing receipt' }])).toEqual({ ready: false, reason: 'Missing receipt' })
  })
})
