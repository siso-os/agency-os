// @vitest-environment jsdom
// An honest refusal (bos/src/desk/screen/refusal.tsx, data-table.tsx): a role the server refuses sees the kit's
// forbidden notice once per page, with the way back and never "Thử lại"; a failed read offers "Thử lại" only where
// trying again can help; a refused table yields to the page's one refusal.
import { act, createElement, type ReactElement, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DataTable, Drawer, LoadFailed, REFUSAL_CLASS, REFUSED_PAGE_CSS, RefusalScope, RefusedNotice, TabPanel, Tabs, setLocale } from './desk-all.ts'

/** createElement with the children as arguments, for parts whose props require them (the tab panel, the scope). */
const h = createElement as unknown as (type: unknown, props?: object | null, ...children: ReactNode[]) => ReactElement

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
let host: HTMLDivElement
let root: Root
beforeEach(() => { setLocale('vi'); host = document.createElement('div'); document.body.append(host); root = createRoot(host) })
afterEach(() => { act(() => root.unmount()); host.remove() })
const draw = (node: ReactNode) => act(() => root.render(node))
const notices = () => [...host.querySelectorAll('.kit-notice')].map((n) => ({ kind: n.getAttribute('data-kind'), actions: [...n.querySelectorAll('a, button')].map((a) => a.textContent) }))
/** The refused page's own rule (the selector of REFUSED_PAGE_CSS) asked of one element, while it is in force. */
const hiddenByPage = (sel: string) => {
  const el = host.querySelector(sel)
  if (!el) throw new Error(`nothing matches ${sel}`)
  return !!host.querySelector('[data-refused-page]') && el.matches(REFUSED_PAGE_CSS.slice(0, REFUSED_PAGE_CSS.indexOf(' {')))
}

describe('an honest refusal', () => {
  it('is the forbidden notice, says why, and offers the way back, never Thử lại', () => {
    draw(h(RefusedNotice, { why: 'Chỉ CEO xem.' }))
    expect(notices()).toEqual([{ kind: 'forbidden', actions: ['Về Hôm nay'] }])
    expect(host.textContent).toContain('Màn hình này không dành cho vai trò của bạn.')
    expect(host.textContent).toContain('Chỉ CEO xem.')
    expect(host.querySelector('a')?.getAttribute('href')).toBe('/')
  })

  it('names a screen for a refused page and a part for a refused band, in both languages', () => {
    draw(h(RefusedNotice, null))
    expect(host.textContent).toContain('Màn hình này không dành cho vai trò của bạn.')
    draw(h(RefusedNotice, { part: true }))
    expect(host.textContent).toContain('Mục này không dành cho vai trò của bạn.')
    expect(host.textContent).not.toContain('Màn hình này')
    setLocale('en')
    draw(h(RefusedNotice, null))
    expect(host.textContent).toContain('This screen is not for your role.')
    draw(h(RefusedNotice, { part: true }))
    expect(host.textContent).toContain('This part is not for your role.')
  })

  it('is said once on a page, however many of its bands the server refused', () => {
    draw(h(RefusalScope, null, h(LoadFailed, { status: 403, why: 'a' }), h(LoadFailed, { status: 403, why: 'b' }), h(RefusedNotice, null)))
    expect(notices()).toEqual([{ kind: 'forbidden', actions: ['Về Hôm nay'] }])
    expect(host.textContent).toContain('a')
  })

  it('a refused page draws its title and the refusal only; a refused part leaves the page as it is', () => {
    const page = (part: boolean) => h(RefusalScope, null,
      h('header', null, h('h1', null, 'Vận chuyển'), h('button', null, 'Tạo từ hoá đơn')),
      h('section', null, h('input', { placeholder: 'Tìm vận đơn' }), h(LoadFailed, { status: 403, why: 'Chỉ CS sỉ', part })))
    draw(page(false))
    const scope = host.querySelector('[data-refusal-scope]')
    expect(scope?.hasAttribute('data-refused-page')).toBe(true)
    expect(host.querySelector('style')?.textContent).toBe(REFUSED_PAGE_CSS)
    // What the rule keeps: the title, the refusal and the boxes holding them; the button and the search are not drawn.
    expect(host.querySelector(`.${REFUSAL_CLASS}`)?.getAttribute('data-kind')).toBe('forbidden')
    // The page's own rule, asked of each element (the selector of REFUSED_PAGE_CSS): matched = not drawn.
    const hidden = (sel: string) => host.querySelector(sel)!.matches(REFUSED_PAGE_CSS.slice(0, REFUSED_PAGE_CSS.indexOf(' {')))
    expect(['header > button', 'input', 'h1', 'header', 'section', `.${REFUSAL_CLASS}`, `.${REFUSAL_CLASS} a`].map(hidden))
      .toEqual([true, true, false, false, false, false, false])
    draw(page(true))
    expect(host.querySelector('[data-refusal-scope]')?.hasAttribute('data-refused-page')).toBe(false)
    expect(host.querySelector('style')).toBeNull()
    expect(notices()).toEqual([{ kind: 'forbidden', actions: ['Về Hôm nay'] }])
  })

  // Slice 3's rule, pinned before the scope learns regions: a page whose only read is refused (its refusal drawn outside
  // any tab or drawer) shows its title and its one refusal, nothing else; the tab bar goes with the rest.
  it('a page whose only read is refused shows its title and its one refusal, its tab bar hidden too', () => {
    draw(h(RefusalScope, null,
      h('header', null, h('h1', null, 'Bảo hành')),
      h('section', null, h(LoadFailed, { status: 403, why: 'Chỉ CS sỉ' })),
      h(Tabs, { label: 'Phần', items: [{ value: 'a', label: 'Danh sách' }, { value: 'b', label: 'Chờ duyệt' }] },
        h(TabPanel, { value: 'a' }, h('input', { placeholder: 'Tìm phiếu' })))))
    expect(host.querySelector('[data-refusal-scope]')?.hasAttribute('data-refused-page')).toBe(true)
    expect(notices()).toEqual([{ kind: 'forbidden', actions: ['Về Hôm nay'] }])
    expect(['[role=tablist]', 'input', 'h1', `.${REFUSAL_CLASS}`].map(hiddenByPage)).toEqual([true, true, false, false])
  })

  // The four cases the reviewer of slice 3 saw fail (.tmp/review3/shots.mjs `scope` and `tab`): one refused read hid the
  // whole page from a role that may use it. `answered`: a read of this page's own answered (the shell says so).
  const shipPage = (opts: { answered?: boolean; bandRefused?: boolean; listRefused?: boolean }) => h(RefusalScope, { answered: opts.answered },
    h('header', null, h('h1', null, 'Vận chuyển'), h('button', null, 'Tạo từ hoá đơn')),
    h('section', null, opts.bandRefused ? h(LoadFailed, { status: 403, why: 'Chỉ CEO xem số liệu tổng' }) : h('p', null, '12 vận đơn')),
    h('section', null, h('input', { placeholder: 'Tìm vận đơn' }),
      opts.listRefused ? h(LoadFailed, { status: 403, why: 'Không có quyền xem vận đơn' }) : h('table', null, h('tbody', null, h('tr', null, h('td', null, 'VD-1'))))))

  it('one band refused beside reads that answered: the page stays, the refusal is said in its band', () => {
    draw(shipPage({ answered: true, bandRefused: true }))
    expect(host.querySelector('[data-refusal-scope]')?.hasAttribute('data-refused-page')).toBe(false)
    expect(host.querySelector('style')).toBeNull()
    expect(notices()).toEqual([{ kind: 'forbidden', actions: ['Về Hôm nay'] }])
    expect(host.querySelector('table')).not.toBeNull()
  })

  it('a 403 that arrives late never empties a page already drawn', () => {
    draw(shipPage({ answered: true }))
    expect(host.querySelectorAll('tbody tr')).toHaveLength(1)
    draw(shipPage({ answered: true, listRefused: true }))
    expect(host.querySelector('[data-refusal-scope]')?.hasAttribute('data-refused-page')).toBe(false)
    expect(['header > button', 'input', `.${REFUSAL_CLASS}`].map(hiddenByPage)).toEqual([false, false, false])
  })

  const warrantyPage = (answered: boolean, bandRefused = false) => h(RefusalScope, { answered },
    h('header', null, h('h1', null, 'Bảo hành')),
    bandRefused ? h('section', null, h(LoadFailed, { status: 403, why: 'Không có quyền xem bảo hành' })) : null,
    h(Tabs, { label: 'Phần', items: [{ value: 'cho', label: 'Chờ duyệt chủ' }, { value: 'ds', label: 'Danh sách' }] },
      h(TabPanel, { value: 'cho' }, h(LoadFailed, { status: 403, why: 'Chỉ CS sỉ duyệt chủ đăng ký' })),
      h(TabPanel, { value: 'ds' }, h('input', { placeholder: 'Tìm phiếu' }))))

  it('a refused tab on a page that drew is a part: the tab bar stays, the refusal is said in the tab', () => {
    draw(warrantyPage(true))
    expect(host.querySelector('[data-refusal-scope]')?.hasAttribute('data-refused-page')).toBe(false)
    expect(host.querySelectorAll('[role=tab]')).toHaveLength(2)
    expect(['[role=tablist]', `.${REFUSAL_CLASS}`].map(hiddenByPage)).toEqual([false, false])
    expect(notices()).toEqual([{ kind: 'forbidden', actions: ['Về Hôm nay'] }])
    // A band refused beside it: each says its own, once (the page's band and the tab).
    draw(warrantyPage(true, true))
    expect(notices().map((n) => n.kind)).toEqual(['forbidden', 'forbidden'])
  })

  it('nothing answered and the refusal in a tab or in a band and a tab: the page is refused, said once', () => {
    // The walk found both after the first cut of regions: /m/cash (the only refusal in a tab) drew its tabs and buttons
    // beside it; /m/ship as the accountant said it twice (its band and its tab).
    draw(warrantyPage(false))
    expect(host.querySelector('[data-refusal-scope]')?.hasAttribute('data-refused-page')).toBe(true)
    expect(notices()).toHaveLength(1)
    expect(['[role=tablist]', `.${REFUSAL_CLASS}`].map(hiddenByPage)).toEqual([true, false])
    draw(warrantyPage(false, true))
    expect(notices()).toHaveLength(1)
  })

  it('a refused drawer on a page that drew is a part: the page behind it stays, and the drawer says its own refusal', () => {
    const drawer = h(Drawer, { open: false, onClose: () => {}, title: 'VD-1', closeLabel: 'Đóng' }, h(LoadFailed, { status: 403, why: 'Không có quyền xem vận đơn này' }))
    draw(h(RefusalScope, { answered: true },
      h('header', null, h('h1', null, 'Vận chuyển'), h('button', null, 'Tạo từ hoá đơn')),
      h('section', null, h(LoadFailed, { status: 403, why: 'Chỉ CEO xem số liệu tổng' }), h('table', null)), drawer))
    // The page's band says its refusal, and the drawer says its own (once each), with the page left open.
    expect([...document.querySelectorAll('.kit-notice')].map((n) => n.getAttribute('data-kind'))).toEqual(['forbidden', 'forbidden'])
    expect(document.querySelector('dialog .kit-notice')?.getAttribute('data-kind')).toBe('forbidden')
    draw(h(RefusalScope, { answered: true }, h('header', null, h('h1', null, 'Vận chuyển'), h('button', null, 'Tạo từ hoá đơn')), drawer))
    expect(host.querySelector('[data-refusal-scope]')?.hasAttribute('data-refused-page')).toBe(false)
    expect(document.querySelector('dialog .kit-notice')?.getAttribute('data-kind')).toBe('forbidden')
  })

  it('offers Thử lại only where trying again can help', () => {
    const retry = () => {}
    for (const [status, kind, offers] of [[0, 'offline', true], [500, 'error', true], [404, 'not-found', false], [401, 'forbidden', false]] as const) {
      draw(h(LoadFailed, { status, why: 'x', onRetry: retry }))
      expect(notices(), String(status)).toEqual([{ kind, actions: offers ? ['Thử lại'] : [] }])
    }
  })

  it('a server search that found nothing names the search, then the page\'s own why; no search keeps the empty state', () => {
    const table = (searched?: string) => h(DataTable<{ id: string }>, {
      rows: [], columns: [{ id: 'id', header: 'Mã', cell: (r: { id: string }) => r.id }], rowKey: (r: { id: string }) => r.id, label: 'Bảo hành',
      empty: { title: 'Không tìm thấy sản phẩm', why: 'Hàng mới bán được ghi sau mỗi lần đồng bộ.' }, searched,
    })
    draw(table('zqxw'))
    expect(host.textContent).toContain('Không có kết quả cho “zqxw”.')
    expect(host.textContent).toContain('Hàng mới bán được ghi sau mỗi lần đồng bộ.')
    expect(host.textContent).not.toContain('Không tìm thấy sản phẩm')
    draw(table('  '))
    expect(host.textContent).toContain('Không tìm thấy sản phẩm')
    draw(table())
    expect(host.textContent).toContain('Không tìm thấy sản phẩm')
  })

  it('a refused table yields to the refusal; any other failure keeps the table\'s own row', () => {
    const table = (error: { title: string; why?: string; status?: number }) => h(DataTable<{ id: string }>, {
      rows: [], columns: [{ id: 'id', header: 'Mã', cell: (r: { id: string }) => r.id }], rowKey: (r: { id: string }) => r.id, label: 'Hoá đơn', state: 'error', error, onRetry: () => {},
    })
    draw(h(RefusalScope, null, h(LoadFailed, { status: 403 }), table({ title: 'Không tải được hoá đơn', why: 'Bạn không có quyền', status: 403 })))
    expect(notices()).toEqual([{ kind: 'forbidden', actions: ['Về Hôm nay'] }])
    expect(host.querySelector('table')).toBeNull()
    draw(table({ title: 'Không tải được hoá đơn', why: 'Máy chủ lỗi', status: 500 }))
    expect(notices()).toEqual([{ kind: 'error', actions: ['Thử lại'] }])
  })
})
