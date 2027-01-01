// @vitest-environment jsdom
// UI proof for the owner's first screen (<Home /> -> <Today /> & <Mine />):
// - Hidden (zero DOM clutter) when all automatic jobs are healthy
// - Hidden from non-owners (and never queries owner-only status API)
// - Shown in plain Vietnamese with one action button when a job stops, fails, goes overdue, or is switched off
import { act, Suspense } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale, ToastProvider } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, House, Person, Row, Table } from '../workspace/src/base/model.ts'
import Home from '../workspace/src/home/home.tsx'
import '../workspace/src/today/today.tsx'
import { ModulesContext, type Module } from '../workspace/src/modules.tsx'
import { aMoment } from './a-moment.ts'
import type { AutoJobsStatus } from '../workspace/src/watch/auto-jobs.ts'

let host: HTMLDivElement
let root: Root

const GOODS = {
  id: 'goods',
  name: 'Hàng hoá',
  one: 'Sản phẩm',
  order: 1,
  views: [],
  fields: [
    { id: 'name', name: 'Tên', type: 'text' },
    { id: 'level', name: 'Tồn kho', type: 'number' },
    { id: 'price', name: 'Giá bán', type: 'money', currency: 'VND' },
  ],
  stock: { field: 'level', moves: [] },
  sell: { price: 'price' },
  by: 'ann',
  at: 1,
} as unknown as Table

const ITEM_ROW: Row = {
  id: 'sku-1',
  table: 'goods',
  order: 1,
  made: 1,
  by: 'ann',
  at: 1,
  values: { name: 'Máy lọc không khí', level: 4, price: 1_500_000 },
}

const MODULES: Module[] = [
  { id: 'home', label: 'Trang chủ', icon: null, page: () => null },
  { id: 'tables', label: 'Bảng', icon: null, page: () => null },
  { id: 'goods', label: 'Hàng hoá', icon: null, page: () => null },
  { id: 'orders', label: 'Đơn hàng', icon: null, page: () => null },
]

function makeBox(who: 'ann' | 'bob', statusRef: { current: AutoJobsStatus }, housePatch: Partial<House> = {}) {
  const base = bare(
    { name: 'Cửa hàng mẫu', lang: 'vi', currency: 'VND', zone: 'Asia/Ho_Chi_Minh', frame: 'side', places: ['home', 'tables', 'goods', 'orders'] },
    { id: 'ann', name: 'Chủ shop' },
  )
  const staff: Person = { id: 'bob', name: 'Nhân viên', role: 'Bán hàng', team: '', email: 'bob@example.com', access: 'member' }
  const held: Held = {
    ...base,
    house: [{ ...base.house![0]!, me: who, ...housePatch }],
    person: [...base.person!, staff],
    table: [...(base.table ?? []), GOODS],
    row: [...(base.row ?? []), ITEM_ROW],
  }
  const statusFn = vi.fn(async () => statusRef.current)
  const actFn = vi.fn(async (_action: { kind: 'enable' | 'run'; target: string }) => {
    statusRef.current = { ok: true, checkedAt: Date.now(), items: [] }
    return statusRef.current
  })
  const source = {
    ...memorySource(),
    autoJobs: { status: statusFn, act: actFn },
  }
  const box = new Box(source, held)
  box.me = who
  return { box, statusFn, actFn }
}

async function renderHome(box: Box, waitFor?: () => void) {
  await act(async () => {
    root.render(
      <ToastProvider>
        <BoxContext value={box}>
          <ModulesContext value={MODULES}>
            <Suspense fallback={null}>
              <Home />
            </Suspense>
          </ModulesContext>
        </BoxContext>
      </ToastProvider>,
    )
  })
  if (waitFor) {
    await vi.waitFor(waitFor, { timeout: 5_000 })
  } else {
    await vi.waitFor(() => {
      expect(host.querySelector('.ws-today, .ws-home')).not.toBeNull()
    }, { timeout: 5_000 })
  }
  await act(async () => {
    await aMoment(20)
  })
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  setLocale('vi')
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  localStorage.clear()
  vi.unstubAllGlobals()
})

describe('Owner first screen stopped-jobs banner', () => {
  it('stays completely absent when all automatic jobs are healthy', async () => {
    const statusRef = { current: { ok: true, checkedAt: Date.now(), items: [] } satisfies AutoJobsStatus }
    const { box, statusFn } = makeBox('ann', statusRef)
    await renderHome(box, () => expect(statusFn).toHaveBeenCalled())

    expect(statusFn).toHaveBeenCalled()
    expect(host.querySelector('[data-testid="stopped-auto-jobs"]')).toBeNull()
    expect(host.querySelector('[data-testid="switched-off-auto-jobs"]')).toBeNull()
  })

  it('shows owner-switched-off job as one quiet line with Turn back on and persistent close', async () => {
    const statusRef: { current: AutoJobsStatus } = {
      current: {
        ok: false,
        checkedAt: Date.now(),
        items: [
          {
            id: 'supply_sheets:off',
            kind: 'supply_sheets',
            severity: 'warn',
            reason: 'off',
            title: 'Đọc tồn kho nhà cung cấp',
            detail: 'Chưa đọc tồn kho nhà cung cấp 18 giờ — công tắc tự đọc đang tắt.',
            action: { kind: 'enable', label: 'Bật lại', target: 'supply_sheets' },
          },
        ],
      },
    }
    const { box } = makeBox('ann', statusRef)
    await renderHome(box, () => expect(host.querySelector('[data-testid="switched-off-auto-jobs"]')).not.toBeNull())

    expect(host.querySelector('[data-testid="stopped-auto-jobs"]')).toBeNull()
    const quietList = host.querySelector('[data-testid="switched-off-auto-jobs"]')!
    expect(quietList.textContent).toContain('Đọc tồn kho nhà cung cấp')
    expect(quietList.textContent).toContain('Chưa đọc tồn kho nhà cung cấp 18 giờ — công tắc tự đọc đang tắt.')

    const buttons = quietList.querySelectorAll('button')
    expect(buttons).toHaveLength(2)
    expect(buttons[0]!.textContent).toBe('Bật lại')
    expect(buttons[1]!.getAttribute('aria-label')).toBe('Đóng thông báo cho Đọc tồn kho nhà cung cấp')

    await act(async () => {
      buttons[1]!.click()
      await aMoment(20)
    })

    expect(host.querySelector('[data-testid="switched-off-auto-jobs"]')).toBeNull()
    expect(box.one('house', 'house')?.dismissedOffJobs?.['supply_sheets:off']).toBeGreaterThan(0)

    // Still stays closed after re-render/reload with the persisted house record.
    await act(async () => { root.unmount() })
    root = createRoot(host)
    await renderHome(box)
    expect(host.querySelector('[data-testid="switched-off-auto-jobs"]')).toBeNull()

    // Enabling clears dismissedOffJobs so a future switch-off shows the quiet line once more.
    const { box: box2, actFn: actFn2 } = makeBox('ann', statusRef, { dismissedOffJobs: { 'supply_sheets:off': 1 } })
    box2.patch('house', 'house', { dismissedOffJobs: undefined })
    await renderHome(box2, () => expect(host.querySelector('[data-testid="switched-off-auto-jobs"]')).not.toBeNull())
    const enableBtn = host.querySelector('[data-testid="switched-off-auto-jobs"] button') as HTMLButtonElement
    await act(async () => {
      enableBtn.click()
      await aMoment(20)
    })
    expect(actFn2).toHaveBeenCalledWith({ kind: 'enable', target: 'supply_sheets' })
    expect(host.querySelector('[data-testid="switched-off-auto-jobs"]')).toBeNull()
  })

  it('keeps warning loudly for self-stopped jobs even when a switched-off job is dismissed', async () => {
    const statusRef: { current: AutoJobsStatus } = {
      current: {
        ok: false,
        checkedAt: Date.now(),
        items: [
          {
            id: 'supply_sheets:off',
            kind: 'supply_sheets',
            severity: 'warn',
            reason: 'off',
            title: 'Đọc tồn kho nhà cung cấp',
            detail: 'Công tắc tự đọc đang tắt.',
            action: { kind: 'enable', label: 'Bật lại', target: 'supply_sheets' },
          },
          {
            id: 'shop_job:money_watch:error',
            kind: 'shop_jobs',
            severity: 'error',
            reason: 'error',
            title: 'Soát công nợ và tiền vào',
            detail: 'Đang lỗi từ 07:05 — chưa chạy xong 1 ngày.',
            action: { kind: 'run', label: 'Chạy ngay', target: 'shop_job:money_watch' },
          },
        ],
      },
    }
    const { box } = makeBox('ann', statusRef, { dismissedOffJobs: { 'supply_sheets:off': 123 } })
    await renderHome(box, () => expect(host.querySelector('[data-testid="stopped-auto-jobs"]')).not.toBeNull())

    expect(host.querySelector('[data-testid="switched-off-auto-jobs"]')).toBeNull()
    const banner = host.querySelector('[data-testid="stopped-auto-jobs"]')!
    expect(banner.getAttribute('data-tone')).toBe('crit')
    expect(banner.textContent).toContain('Việc tự động đang dừng')
    expect(banner.textContent).toContain('Đang lỗi từ 07:05')
    expect(banner.querySelectorAll('button')).toHaveLength(1)
    expect(banner.querySelector('button')?.textContent).toBe('Chạy ngay')
  })

  it('also renders on the classic <Mine /> home layout when frame is top', async () => {
    const statusRef: { current: AutoJobsStatus } = {
      current: {
        ok: false,
        checkedAt: Date.now(),
        items: [
          {
            id: 'supply_sheets:overdue',
            kind: 'supply_sheets',
            severity: 'warn',
            reason: 'overdue',
            title: 'Đọc tồn kho nhà cung cấp',
            detail: 'Chưa đọc xong tồn kho nhà cung cấp 2 giờ.',
            action: { kind: 'run', label: 'Chạy ngay', target: 'supply_sheets' },
          },
        ],
      },
    }
    const { box } = makeBox('ann', statusRef, { frame: 'top' })
    await renderHome(box, () => expect(host.querySelector('[data-testid="stopped-auto-jobs"]')).not.toBeNull())

    expect(host.querySelector('.ws-home')).not.toBeNull()
    expect(host.querySelector('[data-testid="stopped-auto-jobs"]')?.textContent).toContain('Chưa đọc xong tồn kho nhà cung cấp 2 giờ')
  })

  it('stays hidden from non-owners and never calls owner-only status API', async () => {
    const statusRef: { current: AutoJobsStatus } = {
      current: {
        ok: false,
        checkedAt: Date.now(),
        items: [
          {
            id: 'supply_sheets:off',
            kind: 'supply_sheets',
            severity: 'error',
            reason: 'off',
            title: 'Đọc tồn kho nhà cung cấp',
            detail: 'Chưa đọc tồn kho nhà cung cấp 18 giờ — công tắc tự đọc đang tắt.',
            action: { kind: 'enable', label: 'Bật lại', target: 'supply_sheets' },
          },
        ],
      },
    }
    const { box, statusFn } = makeBox('bob', statusRef)
    await renderHome(box)

    expect(statusFn).not.toHaveBeenCalled()
    expect(host.querySelector('[data-testid="stopped-auto-jobs"]')).toBeNull()
    expect(host.querySelector('[data-testid="switched-off-auto-jobs"]')).toBeNull()
  })
})
