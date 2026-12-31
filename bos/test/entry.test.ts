// @vitest-environment jsdom
import { act, createElement as h } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  FirstSteps,
  LockedScreen,
  SignIn,
  clampStepHeadline,
  classifyAccessError,
  isInAppBrowser,
  joinDocNames,
  neutralizeAuthError,
  pinSlotCount,
  sanitizePinInput,
} from '../src/access/index.ts'
import {
  BusinessProfile,
  InvitePeople,
  RolesMatrix,
  changedSettingKeys,
  findSecretKeys,
  isCapabilityKey,
  mergeLockedFloor,
  missingCapabilities,
  settingsEqual,
  settingsPatchOf,
  validateRoleGrantsWrite,
  validateVnTaxId,
} from '../src/account/index.ts'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

let root: Root | null = null
let host: HTMLDivElement | null = null

function mount(node: React.ReactElement) {
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  act(() => {
    root!.render(node)
  })
  return host
}

function click(el: Element | null | undefined) {
  if (!el) throw new Error('element not found to click')
  act(() => {
    el.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  })
}

function setValue(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set
  act(() => {
    setter?.call(el, value)
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
  })
}

afterEach(() => {
  if (root) {
    act(() => root!.unmount())
    root = null
  }
  if (host) {
    host.remove()
    host = null
  }
})

describe('sign-in visual fixes and progressive disclosure', () => {
  const brand = { name: 'Harbour Parts' }
  const providers = [
    {
      id: 'google',
      label: 'Continue with Google',
      mark: h('span', { 'data-testid': 'google-mark' }, 'G'),
      note: 'SSO',
    },
    {
      id: 'plain-sso',
      label: 'Plain SSO',
    },
  ]

  it('shows last used way first and folds the rest under one quiet line', () => {
    const el = mount(h(SignIn, {
      brand,
      layout: 'split',
      lastMethod: 'passkey',
      providers,
      onPasskey: async () => {},
      onPassword: async () => {},
      onSendCode: async () => {},
      onProvider: async () => {},
    }))

    const moreBtn = el.querySelector('.bos-acc-more-toggle') as HTMLButtonElement
    expect(moreBtn).not.toBeNull()
    expect(moreBtn.getAttribute('aria-expanded')).toBe('false')
    expect(el.querySelector('.bos-acc-more-list')).toBeNull()
    expect(el.querySelector('input[type="password"]')).toBeNull()
    expect(el.querySelector('.bos-acc-last-caption')).not.toBeNull()

    click(moreBtn)
    expect(moreBtn.getAttribute('aria-expanded')).toBe('true')
    const list = el.querySelector('.bos-acc-more-list')!
    expect(list.textContent).toContain('Continue with Google')
    expect(list.textContent).toContain('Plain SSO')
  })

  it('renders provider mark when given and omits fallback icon when absent', () => {
    const el = mount(h(SignIn, {
      brand,
      layout: 'split',
      lastMethod: 'google',
      defaultExpanded: true,
      providers,
      onPasskey: async () => {},
      onPassword: async () => {},
      onProvider: async () => {},
    }))

    const marks = el.querySelectorAll('.bos-acc-provider-mark')
    expect(marks.length).toBe(1)
    expect(el.querySelector('[data-testid="google-mark"]')).not.toBeNull()
    const plainBtn = [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('Plain SSO'))!
    expect(plainBtn.querySelector('.bos-acc-provider-mark')).toBeNull()
    expect(plainBtn.querySelector('svg')).toBeNull()
  })

  it('supports custom behind node and renders visible drawn ground by default', () => {
    const elDefault = mount(h(SignIn, { brand, layout: 'split', onPassword: async () => {} }))
    expect(elDefault.querySelector('.bos-acc-deep-ground')).not.toBeNull()
    act(() => root!.unmount())
    host!.remove()

    const elCentre = mount(h(SignIn, { brand, layout: 'centre', onPassword: async () => {} }))
    expect(elCentre.querySelector('.bos-acc-centre-ground')).not.toBeNull()
    expect(elCentre.querySelectorAll('.bos-acc-ring').length).toBe(4)
    act(() => root!.unmount())
    host!.remove()

    const elCustom = mount(h(SignIn, {
      brand,
      layout: 'split',
      behind: h('div', { 'data-testid': 'custom-behind' }),
      onPassword: async () => {},
    }))
    expect(elCustom.querySelector('[data-testid="custom-behind"]')).not.toBeNull()
  })

  it('neutralizes sign-in errors so unknown email and wrong password match identically (#13)', () => {
    const a = classifyAccessError(new Error('User not found'))
    const b = classifyAccessError(new Error('Wrong password'))
    const c = classifyAccessError({ kind: 'wrong_password', message: 'No account for this email' })
    const d = neutralizeAuthError({ kind: 'wrong_password', message: 'Disabled account' })
    expect(a).toEqual({ kind: 'wrong_password' })
    expect(b).toEqual(a)
    expect(c).toEqual(a)
    expect(d).toEqual(a)
  })

  it('detects in-app browsers and shows the calm open-in-browser notice (#206)', () => {
    expect(isInAppBrowser('Mozilla/5.0 WhatsApp/2.24.0')).toBe(true)
    expect(isInAppBrowser('Mozilla/5.0 Instagram 310.0')).toBe(true)
    expect(isInAppBrowser('Mozilla/5.0 (Linux; Android 13; wv)')).toBe(true)
    expect(isInAppBrowser('Mozilla/5.0 Version/17.0 Safari/605.1.15')).toBe(false)

    const el = mount(h(SignIn, { brand, inAppBrowser: true, onPassword: async () => {} }))
    expect(el.querySelector('.bos-acc-inapp')).not.toBeNull()
  })

  it('disables form inputs while checkingSession is true (#378)', () => {
    const el = mount(h(SignIn, {
      brand,
      lastMethod: 'password',
      checkingSession: true,
      onPassword: async () => {},
    }))
    const emailInput = el.querySelector('input[type="email"]') as HTMLInputElement
    const pwInput = el.querySelector('input[type="password"]') as HTMLInputElement
    expect(emailInput.disabled).toBe(true)
    expect(pwInput.disabled).toBe(true)
    expect(el.querySelector('.bos-acc-checking')).not.toBeNull()
  })

  it('surfaces email password form automatically on wrong_password error', () => {
    const el = mount(h(SignIn, {
      brand,
      lastMethod: 'passkey',
      error: { kind: 'wrong_password' },
      onPasskey: async () => {},
      onPassword: async () => {},
    }))
    expect(el.querySelector('input[type="password"]')).not.toBeNull()
  })
})

describe('locked-screen PIN handling and attempt reset', () => {
  it('sanitizes pasted PIN input and keeps at least 4 dot slots (#473)', () => {
    expect(sanitizePinInput('12a34-567', 4)).toBe('1234')
    expect(sanitizePinInput('987654', 6)).toBe('987654')
    expect(pinSlotCount(2)).toBe(4)
    expect(pinSlotCount(6)).toBe(6)
  })

  it('handles backspace on empty, paste clamping, and clear-limit action (#473, #212)', async () => {
    const onUnlock = vi.fn(async () => {})
    const onClearAttempts = vi.fn(async () => {})
    const el = mount(h(LockedScreen, {
      brand: { name: 'Harbour Parts' },
      people: [{ id: 'u1', name: 'Hana Le' }],
      defaultSelectedId: 'u1',
      pinLength: 4,
      error: { kind: 'too_many_tries', retryAfterSeconds: 30 },
      onUnlock,
      onClearAttempts,
    }))

    expect(el.querySelectorAll('.bos-acc-pin-dots span').length).toBe(4)
    const backBtn = el.querySelector('.bos-acc-key[data-kind="action"] svg')?.closest('button')
    click(backBtn)
    expect(el.querySelectorAll('.bos-acc-pin-dots span[data-filled]').length).toBe(0)

    const clearBtn = [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('Xoá giới hạn thử') || b.textContent?.includes('Clear attempt limit'))
    expect(clearBtn).toBeDefined()
    click(clearBtn)
    await act(async () => { await Promise.resolve() })
    expect(onClearAttempts).toHaveBeenCalledWith('u1')
  })
})

describe('first-steps helpers and states', () => {
  it('joins saved document names naturally (#79)', () => {
    expect(joinDocNames(['ID'])).toBe('ID')
    expect(joinDocNames(['ID', 'selfie'])).toBe('ID & selfie')
    expect(joinDocNames(['ID', 'selfie', 'tax form'])).toBe('ID, selfie & tax form')
    expect(joinDocNames(['CCCD', 'ảnh chân dung', 'mẫu thuế'], 'và')).toBe('CCCD, ảnh chân dung và mẫu thuế')
  })

  it('caps headlines at 90 chars cleanly (#77)', () => {
    const long = 'Please confirm your saved identity document, live verification photo, and signed annual tax declaration before opening billing'
    const out = clampStepHeadline(long, 90)
    expect(out.length).toBeLessThanOrEqual(90)
    expect(out.endsWith('…')).toBe(true)
  })

  it('renders paused and unconfirmed states distinctly and never reopens done steps (#65, #78, #176)', () => {
    const el = mount(h(FirstSteps, {
      steps: [
        { id: 's1', title: 'Done step', state: 'done' },
        { id: 's2', title: 'Human check', state: 'paused' },
        { id: 's3', title: 'Provider check', state: 'unconfirmed' },
      ],
    }))
    expect(el.querySelector('[data-state="paused"]')).not.toBeNull()
    expect(el.querySelector('[data-state="unconfirmed"]')).not.toBeNull()
    const doneBtn = [...el.querySelectorAll('.bos-acc-step-btn')][0]!
    click(doneBtn)
    expect(el.querySelector('[data-state="done"] .bos-acc-step-body')).toBeNull()
  })
})

describe('roles-matrix capability guards and cell clicks', () => {
  const abilities = [
    { id: 'orders.read', group: 'Orders', label: 'Read orders' },
    { id: 'roles.manage', group: 'Team', label: 'Manage roles' },
  ]
  const roles = [
    { id: 'staff', name: 'Manager' },
    { id: 'admin', name: 'Admin' },
  ]

  it('prevents rank escalation, rejects role names as keys, and flags unknown keys (#9, #21, #22)', () => {
    expect(missingCapabilities(['orders.read'], ['orders.read', 'roles.manage'])).toEqual(['roles.manage'])
    expect(missingCapabilities(['orders.read', 'roles.manage'], ['orders.read'])).toEqual([])
    expect(isCapabilityKey('orders.read', abilities)).toBe(true)
    expect(isCapabilityKey('Manager', abilities)).toBe(false)
    expect(validateRoleGrantsWrite({ staff: { 'orders.read': true, 'orders.reed': true, retired_cap: false } }, abilities)).toEqual(['orders.reed', 'retired_cap'])
  })

  it('toggles a role cell when clicking the td outside the checkbox button (#428)', () => {
    const el = mount(h(RolesMatrix, {
      roles,
      abilities,
      grants: { staff: { 'orders.read': false, 'future.unknown': true }, admin: { 'orders.read': true } },
    }))
    const cell = el.querySelector('td.bos-roles-cell[data-clickable]') as HTMLTableCellElement
    const btn = cell.querySelector('button[role="checkbox"]') as HTMLButtonElement
    expect(btn.getAttribute('aria-checked')).toBe('false')
    click(cell)
    expect(btn.getAttribute('aria-checked')).toBe('true')
  })
})

describe('invite-people blocked emails (#168)', () => {
  it('flags existing staff emails immediately and omits them from send payload', () => {
    const onSend = vi.fn()
    const el = mount(h(InvitePeople, {
      roles: [{ id: 'member', label: 'Member' }],
      pending: [],
      blockedEmails: ['Staff@Harbour.test'],
      onSend,
    }))
    const area = el.querySelector('#bos-inv-area') as HTMLTextAreaElement
    setValue(area, 'staff@harbour.test, new@harbour.test')
    const sendBtn = [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('1'))!
    click(sendBtn)
    expect(onSend).toHaveBeenCalledWith([{ email: 'new@harbour.test', roleId: 'member' }])
  })
})

describe('settings helpers (#39, #69, #460)', () => {
  it('detects credential-shaped keys without false positives (#39)', () => {
    expect(findSecretKeys({ theme: 'moss', password: 'x', api_key: 'y', refreshToken: 'z', displayName: 'A' })).toEqual([
      'password',
      'api_key',
      'refreshToken',
    ])
  })

  it('merges a locked floor so users can widen but never narrow (#69)', () => {
    expect(mergeLockedFloor(['sg', 'jp', 'vn'], ['vn', 'US'])).toEqual(['JP', 'SG', 'US', 'VN'])
  })

  it('treats missing keys, undefined, and null as equal when tracking dirty settings (#460)', () => {
    expect(settingsEqual(undefined, null)).toBe(true)
    expect(changedSettingKeys({ a: undefined }, { a: null })).toEqual([])
    expect(settingsPatchOf({ a: undefined, b: 'old' }, { a: null, b: 'new', c: undefined })).toEqual({ b: 'new' })
  })
})

describe('business-profile tax ID validation (#455)', () => {
  it('validates Vietnamese 10-digit and 13-digit mod-11 check digits', () => {
    // 031234567 -> sum = 0*31+3*29+1*23+2*19+3*17+4*13+5*7+6*5+7*3 = 87+23+38+51+52+35+30+21 = 337; 337%11=7; 10-7=3
    expect(validateVnTaxId('0312345673')).toEqual({ valid: true, formatted: '0312345673' })
    expect(validateVnTaxId('0312345673001')).toEqual({ valid: true, formatted: '0312345673-001' })
    expect(validateVnTaxId('0312345674').valid).toBe(false)
    expect(validateVnTaxId('0312345674').formatted).toBe('0312345674')
  })

  it('blocks saving when validateTaxNumber reports an error', () => {
    const onSave = vi.fn()
    const el = mount(h(BusinessProfile, {
      value: {
        name: 'Harbour Parts',
        look: 'harbour',
        address: '1 Quay Rd',
        taxNumber: '0312345674',
        workDays: ['mon', 'tue'],
        currency: 'VND',
        language: 'vi',
      },
      validateTaxNumber: (v) => (validateVnTaxId(v).valid ? null : 'Invalid tax ID'),
      onSave,
    }))
    expect(el.textContent).toContain('Invalid tax ID')
    expect(onSave).not.toHaveBeenCalled()
  })
})
