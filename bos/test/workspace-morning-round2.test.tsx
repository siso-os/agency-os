// @vitest-environment jsdom
// Guards for the second Vietnamese first-morning polish pass:
// 1. Profile AtWork omits auto-filled leave (25 days), unrecorded pay ("Chưa ghi"), and empty 0:00 week rows.
// 2. Agency-only Monday status agent is skipped/hidden/silent in shop workspaces.
// 3. Home renders quiet text rows for no-photo low-stock products and compact role shortcuts when calm.
// 4. CommandPalette closes on the first Escape press even while search text is present.
// 5. Updated Vietnamese labels replace jargon/confusing wording while preserving "Marketing".
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'
import { CommandPalette, setLocale } from '@siso-blocks/ui'
import { ToastStackProvider } from '../../ui/src/arc/toast-stack/queue.tsx'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { enroll } from '../workspace/src/agents/enroll.ts'
import { isAgencyOnlyAgent, isShopHouse, mondayAgent } from '../workspace/src/agents/jobs.ts'
import { mondayDrafts } from '../workspace/src/agents/monday.ts'
import { modulesFor } from '../workspace/src/all.tsx'
import { asksStand, bringAsks } from '../workspace/src/asks-late.ts'
import { ModulesContext } from '../workspace/src/modules.tsx'
import { askAll } from '../workspace/src/needs.ts'
import { First, shopQuickLinks } from '../workspace/src/home/first.tsx'
import AtWork from '../workspace/src/pay/of.tsx'

const shopHeld = (extra?: { places?: string[]; off?: { days: number }; daysOff?: number }) => {
  const held = bare({ name: 'Shop Demo', lang: 'vi', currency: 'VND', zone: 'Asia/Ho_Chi_Minh' }, { id: 'me', name: 'Chủ Demo' })
  held.house![0]!.places = extra?.places ?? ['home', 'yes', 'orders', 'customers', 'goods', 'supply', 'stock', 'marketing', 'settings', 'care', 'people']
  if (extra?.off) held.house![0]!.off = extra.off
  if (extra?.daysOff !== undefined) held.person![0]!.daysOff = extra.daysOff
  return held
}

describe('first-morning round 2 fixes', () => {
  it('hides default leave, unrecorded salary, and empty week rows on profile until configured', async () => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    setLocale('vi')
    const mount = async (box: Box) => {
      const host = document.createElement('div')
      document.body.appendChild(host)
      const root = createRoot(host)
      await act(async () => {
        root.render(<BoxContext value={box}><AtWork person={box.one('person', 'me')!} /></BoxContext>)
      })
      return { host, text: host.textContent ?? '', done: async () => { await act(async () => root.unmount()); host.remove() } }
    }

    const empty = await mount(new Box(memorySource(), shopHeld()))
    try {
      expect(empty.text).toBe('')
      expect(empty.text).not.toContain('25')
      expect(empty.text).not.toContain('Ngày nghỉ')
      expect(empty.text).not.toContain('Lương')
      expect(empty.text).not.toContain('Chưa ghi')
      expect(empty.text).not.toContain('0:00')
    } finally { await empty.done() }

    const withLeave = await mount(new Box(memorySource(), shopHeld({ off: { days: 12 } })))
    try {
      expect(withLeave.text).toContain('Ngày nghỉ')
      expect(withLeave.text).toContain('12')
      expect(withLeave.text).not.toContain('Lương')
      expect(withLeave.text).not.toContain('0:00')
    } finally { await withLeave.done() }

    const payHeld = shopHeld()
    payHeld.terms = [{ id: 't1', who: 'me', from: '2026-01-01', is: 'month', cents: 15_000_000, by: 'me', at: Date.now() }]
    const withPay = await mount(new Box(memorySource(), payHeld))
    try {
      expect(withPay.text).toContain('Lương')
      expect(withPay.text).not.toContain('Chưa ghi')
      expect(withPay.text).not.toContain('Ngày nghỉ')
    } finally { await withPay.done() }
  })

  it('excludes the agency-only Monday status agent from shop enrollment and runs', () => {
    const held = enroll(shopHeld())
    expect(isShopHouse(held.house![0]!)).toBe(true)
    expect(held.person!.some((p) => p.id === 'monday-client-status-draft')).toBe(false)
    expect(isAgencyOnlyAgent(mondayAgent('me'))).toBe(true)
    expect(isAgencyOnlyAgent({ id: 'daily-helper' })).toBe(false)

    // Even if an older shop already had the agent row stored, mondayDrafts stays quiet.
    const legacy = shopHeld()
    legacy.person!.push(mondayAgent('me'))
    const mondayMs = Date.parse('2026-12-28T03:00:00Z') // Monday in Asia/Ho_Chi_Minh
    expect(mondayDrafts(new Box(memorySource(), legacy), mondayMs)).toBe(0)
  })

  it('builds role-specific shop quick links and renders calm & photo-less low-stock states', async () => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    setLocale('vi')
    const labels = { qCodes: 'Mã nhà cung cấp', qBuySell: 'Mua để bán', qGoods: 'Sản phẩm', qYes: 'Duyệt', qCustomers: 'Khách', qStock: 'Tồn kho', qRivals: 'Giá đối thủ', qPosts: 'Bài viết' }
    const hasOf = (mods: string[]) => (id: string) => mods.includes(id)

    expect(shopQuickLinks({ access: 'owner' }, hasOf(['supply', 'orders', 'goods', 'yes']), labels)).toEqual([])
    expect(shopQuickLinks({ access: 'member', agent: true }, hasOf(['supply', 'orders', 'goods', 'yes']), labels)).toEqual([])
    expect(shopQuickLinks({ access: 'member' }, hasOf(['supply', 'orders', 'goods', 'yes']), labels).map((l) => [l.label, l.href])).toEqual([
      ['Mã nhà cung cấp', '#/supply/codes'],
      ['Mua để bán', '#/orders/supplier'],
      ['Sản phẩm', '#/goods'],
      ['Duyệt', '#/yes'],
    ])
    expect(shopQuickLinks({ access: 'member' }, hasOf(['orders', 'customers', 'stock']), labels).map((l) => [l.label, l.href])).toEqual([
      ['Mua để bán', '#/orders/supplier'],
      ['Khách', '#/customers'],
      ['Tồn kho', '#/stock'],
    ])
    expect(shopQuickLinks({ access: 'member' }, hasOf(['orders', 'customers']), labels).map((l) => l.label)).toEqual(['Mua để bán', 'Khách'])
    expect(shopQuickLinks({ access: 'member' }, hasOf(['goods', 'posts']), labels).map((l) => [l.label, l.href])).toEqual([
      ['Sản phẩm', '#/goods'],
      ['Giá đối thủ', '#/goods/others'],
      ['Bài viết', '#/posts'],
    ])
    expect(shopQuickLinks({ access: 'member' }, hasOf(['goods', 'marketing']), labels).map((l) => [l.label, l.href])).toEqual([
      ['Sản phẩm', '#/goods'],
      ['Giá đối thủ', '#/goods/others'],
      ['Bài viết', '#/marketing'],
    ])

    // Render calm Home for deputy in a shop workspace.
    const modules = modulesFor('vi')
    await bringAsks()
    const deputyHeld = shopHeld()
    deputyHeld.role = [{
      id: 'r-deputy', name: 'Phó giám đốc', icon: 'Compass', order: 1, by: 'me', at: Date.now(),
      opens: ['orders', 'customers', 'goods', 'supply', 'stock', 'yes'],
      parts: { orders: { sees: 'all' }, customers: { sees: 'all' } }, tables: {}, rest: { sees: 'all' },
    }]
    deputyHeld.person!.push({ id: 'u-deputy', name: 'Phó Demo', role: 'Phó giám đốc', team: '', email: '', access: 'member', roles: ['r-deputy'], by: 'me', at: Date.now() })
    deputyHeld.house![0]!.me = 'u-deputy'
    const calmHost = document.createElement('div')
    document.body.appendChild(calmHost)
    const calmRoot = createRoot(calmHost)
    try {
      const box = new Box(memorySource(), deputyHeld)
      askAll(box, modules)
      await vi.waitFor(() => expect(asksStand().is).toBe('here'))
      await act(async () => { calmRoot.render(<ToastStackProvider><BoxContext value={box}><ModulesContext value={modules}><First /></ModulesContext></BoxContext></ToastStackProvider>) })
      expect(calmHost.querySelector('.ws-first-calm')).not.toBeNull()
      expect(calmHost.querySelector('.ws-end')).toBeNull()
      expect([...calmHost.querySelectorAll('.ws-first-quick > a')].map((a) => a.textContent?.trim())).toEqual([
        'Mã nhà cung cấp', 'Mua để bán', 'Sản phẩm', 'Duyệt',
      ])
    } finally { await act(async () => calmRoot.unmount()); calmHost.remove() }

    // Render low-stock card where products have no photos: quiet list, zero grey placeholder boxes.
    const stockHeld = shopHeld()
    stockHeld.table = [{
      id: 'goods', name: 'Sản phẩm', one: 'Sản phẩm', icon: 'Package', order: 1, views: [], by: 'me', at: Date.now(),
      fields: [
        { id: 'name', name: 'Tên', type: 'text' },
        { id: 'qty', name: 'Tồn', type: 'number' },
        { id: 'floor', name: 'Tối thiểu', type: 'number' },
      ],
      stock: { field: 'qty', low: 'floor', moves: [] },
    }]
    stockHeld.row = [
      { id: 'p-1', table: 'goods', order: 1, by: 'me', at: Date.now(), made: Date.now(), values: { name: 'Đèn Thả Demo 1', qty: 0, floor: 5 } },
      { id: 'p-2', table: 'goods', order: 2, by: 'me', at: Date.now(), made: Date.now(), values: { name: 'Đèn Bàn Demo 2', qty: 1, floor: 5 } },
    ]
    const stockHost = document.createElement('div')
    document.body.appendChild(stockHost)
    const stockRoot = createRoot(stockHost)
    try {
      const box = new Box(memorySource(), stockHeld)
      await act(async () => { stockRoot.render(<ToastStackProvider><BoxContext value={box}><ModulesContext value={modules}><First /></ModulesContext></BoxContext></ToastStackProvider>) })
      expect(stockHost.querySelector('[data-no-photos]')).not.toBeNull()
      expect(stockHost.querySelector('.gd-pic')).toBeNull()
      expect([...stockHost.querySelectorAll('.ws-first-stock-quiet > li')].map((li) => li.textContent?.trim())).toEqual([
        'Đèn Thả Demo 1', 'Đèn Bàn Demo 2',
      ])
    } finally { await act(async () => stockRoot.unmount()); stockHost.remove() }
  })

  it('closes CommandPalette on the first Escape press even when a query is typed', async () => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    const onClose = vi.fn()
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    try {
      await act(async () => {
        root.render(<CommandPalette items={[{ id: 'a', label: 'Đèn thả', onSelect: () => {} }]} query="đèn" onClose={onClose} />)
      })
      const input = host.querySelector('input[role="combobox"]') as HTMLInputElement
      expect(input).not.toBeNull()
      await act(async () => {
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
      })
      expect(onClose).toHaveBeenCalledTimes(1)
    } finally { await act(async () => root.unmount()); host.remove() }
  })

  it('uses updated Vietnamese labels and keeps Marketing unchanged', () => {
    const read = (rel: string) => readFileSync(resolve(__dirname, rel), 'utf8')
    const os = read('../workspace/src/os.tsx')
    const find = read('../workspace/src/find.tsx')
    const settings = read('../workspace/src/settings/settings.tsx')
    const website = read('../workspace/src/website/website.tsx')
    const accountWords = read('../src/account/words.ts')
    const careModule = read('../workspace/src/care/module.tsx')
    const careWords = read('../workspace/src/care/words.ts')
    const careActs = read('../workspace/src/care/acts.ts')
    const marketing = read('../workspace/src/marketing/module.tsx')
    const firstCss = read('../workspace/src/home/first.css')

    expect(os).toContain('Xem dữ liệu ngày trước')
    expect(find).toContain('Xem dữ liệu ngày trước')
    expect(os + find).not.toContain('Quay lại quá khứ')

    expect(settings).toContain('Công việc của bạn (một câu)')
    expect(website).toContain('Công việc của bạn (một câu)')
    expect(settings + website).not.toContain('Bạn làm gì, trong một dòng')

    expect(settings).toContain('Chi phí AI')
    expect(accountWords).toContain('Chi phí AI')
    expect(settings + accountWords).not.toContain('Trả tiền cho AI')

    expect(careModule).toContain('Báo sự cố')
    expect(careWords).toContain('Báo sự cố')
    expect(careActs).toContain('Báo sự cố')
    expect(careModule + careWords + careActs).not.toContain("'An toàn'")

    expect(marketing).toContain("'Marketing'")
    expect(firstCss).not.toContain('.ws-first-one > :first-child:not(:has(img))')
  })
})
