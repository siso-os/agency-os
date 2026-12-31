// @vitest-environment jsdom
// Proves the three modularity swaps and the ratcheted modularity check:
//   (a) change the whole look from one file (own/look.css + own/style.json)
//   (b) replace one page with a client's own version from own/ without editing core
//   (c) replace one shared part (Dialog / DataTable) in one place across all callers
//   (+) planted violations in any of the 5 modularity metrics turn checkModular / module.mjs check red
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { checkAll } from '../bin/module.mjs'
import { checkModular, measure } from '../bin/modular.mjs'
import { direct, handsOut } from '../vite.mjs'
import { modulesFor } from '../workspace/src/all.tsx'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Workspace } from '../workspace/src/os.tsx'
import { among, block, present } from '../workspace/src/own/block.ts'
import { useOrdersList } from '../workspace/src/orders/index.ts'
import { Blocks } from '../workspace/src/settings/places.tsx'
import { dress } from '../workspace/src/settings/style.ts'
import { sideRows } from '../workspace/src/shell/rows.ts'
import { wear } from '../workspace/src/wear.ts'

Object.assign(globalThis, {
  IS_REACT_ACT_ENVIRONMENT: true,
  matchMedia: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }),
  ResizeObserver: class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
})

const KIT = resolve(import.meta.dirname, '../..')
const read = (rel: string) => readFileSync(join(KIT, rel), 'utf8')

const cleanups: (() => Promise<void> | void)[] = []
afterEach(async () => {
  for (const fn of cleanups.splice(0).reverse()) await fn()
  document.documentElement.removeAttribute('data-look')
  document.documentElement.removeAttribute('data-letters')
  document.documentElement.removeAttribute('data-corners')
  document.documentElement.removeAttribute('data-spacing')
  document.documentElement.removeAttribute('data-sheet')
  document.documentElement.removeAttribute('data-mode')
  location.hash = ''
})

describe('Swap (a): change the whole look from one file', () => {
  it('orders theme-override after theme in layers.css and exposes --sys-shadow-lift', () => {
    const layers = read('ui/css/layers.css')
    const order = /@layer\s+([^;]+);/.exec(layers)?.[1]?.split(',').map((s) => s.trim()) ?? []
    expect(order.indexOf('theme')).toBeGreaterThanOrEqual(0)
    expect(order.indexOf('theme-override')).toBeGreaterThan(order.indexOf('theme'))
    expect(order.indexOf('theme-override')).toBeLessThan(order.indexOf('base'))

    const tokens = read('ui/tokens/default.css')
    expect(tokens).toContain('--sys-shadow-lift:')
    expect(tokens).toContain('--sys-shade:')
    expect(tokens).toContain('--sys-sheen:')

    const wsCss = read('bos/workspace/src/workspace.css')
    expect(wsCss).toContain('--lift: var(--sys-shadow-lift);')
    expect(wsCss).not.toContain('rgb(0 0 0 / .4)')
    expect(wsCss).not.toContain('rgb(0 0 0 / .42)')
  })

  it('wires single-file own/look.css + own/style.json discovery into os.tsx and dresses the whole document from one style payload', () => {
    const ownLookSrc = read('bos/workspace/src/own/look.ts')
    expect(ownLookSrc).toMatch(/import\.meta\.glob\('[./]+own\/look\.css'/)
    expect(ownLookSrc).toMatch(/import\.meta\.glob<unknown>\('[./]+own\/style\.json'/)
    expect(read('bos/workspace/src/os.tsx')).toContain("from './own/look.ts'")

    const box = new Box(memorySource(), bare({ name: 'Atlas Studio' }))
    expect(dress(box, { style: 'paper', look: '#0a7d5a', second: '#f2b705', corners: 'sharp', spacing: 'close', sheet: 'tint' })).toBe(true)
    const house = box.one('house', 'house')!
    wear(house, false)
    expect(document.documentElement.dataset.look).toBe('own')
    expect(document.documentElement.dataset.letters).toBe('bookish')
    expect(document.documentElement.dataset.corners).toBe('sharp')
    expect(document.documentElement.dataset.spacing).toBe('close')
    expect(document.documentElement.dataset.sheet).toBe('tint')
    expect(document.documentElement.style.getPropertyValue('--look-ah')).not.toBe('')
    expect(document.documentElement.style.getPropertyValue('--look-second')).toBe('#f2b705')
  })
})

describe('Swap (b): replace one page from own/ without editing core', () => {
  it('merges core metadata, prevents duplicates in sidebar and Settings Blocks, keeps replaced ground pages reachable, and mounts the client screen with live orders data', async () => {
    function ClientOrdersPage() {
      const { rows, q, setQ } = useOrdersList()
      return h('section', { 'data-client-orders': 'yes' },
        h('h1', null, 'Client Custom Orders'),
        h('input', { 'aria-label': 'Filter client orders', value: q, onChange: (e: { target: { value: string } }) => setQ(e.target.value) }),
        h('ul', null, rows.map(({ order }) => h('li', { key: order.id }, `${order.number}:${order.who}`))),
      )
    }

    const ownOrders = block((t) => ({
      id: 'orders',
      label: t('Client Orders', 'Đơn hàng riêng'),
      icon: null,
      page: ClientOrdersPage,
    }))((en) => en, 'en')

    const coreModules = modulesFor('en')
    const coreOrders = coreModules.find((m) => m.id === 'orders')!
    const merged = among(coreModules, [ownOrders])
    const replaced = merged.filter((m) => m.id === 'orders')
    expect(replaced).toHaveLength(1)
    expect(replaced[0]!.label).toBe('Client Orders')
    expect(replaced[0]!.page).toBe(ClientOrdersPage)
    // Inherits core module metadata automatically so the client only writes their own page.
    expect(replaced[0]!.bleed).toBe(coreOrders.bleed)
    expect(replaced[0]!.deep).toBe(coreOrders.deep)
    expect(replaced[0]!.data).toEqual(coreOrders.data)

    // Sidebar has zero duplicate entries when core "orders" is overridden from own/.
    const places = merged.map((m) => ({ id: m.id, label: m.label, icon: m.icon, href: `#/${m.id}`, aside: m.aside }))
    const rows = sideRows(places, new Set(['orders']))
    const sideIds = rows.flatMap((r) => [r.one.id, ...r.under.map((u) => u.id)])
    expect(sideIds.filter((id) => id === 'orders')).toEqual(['orders'])
    expect(new Set(sideIds).size).toBe(sideIds.length)

    // Overridden GROUND page (docs) stays reachable even when hidden from house.places.
    const ownDocs = block((t) => ({ id: 'docs', label: t('Client Docs', 'Tài liệu riêng'), icon: null, page: () => null }))((en) => en, 'en')
    const mergedWithDocs = among(coreModules, [ownOrders, ownDocs])
    const kept = present(mergedWithDocs, { places: ['home', 'orders'] }, new Set(['orders', 'docs']))
    expect(kept.some((m) => m.id === 'docs')).toBe(true)

    // Render Settings -> Blocks with overridden orders: exactly one switch for orders (no duplicate in "Only yours").
    const held = bare({ name: 'Swap Co' }, { id: 'ann', name: 'Ann' })
    const box = new Box(memorySource(), {
      ...held,
      order: [{
        id: 'o-1', number: 'SO-901', who: 'River Cafe', state: 'confirmed', currency: 'VND', at: 1_700_000_000_000, by: 'ann',
        lines: [{ id: 'l-1', words: 'Espresso beans', qty: 2, price: 150000 }],
      } as never],
    })
    const host = document.body.appendChild(document.createElement('div'))
    const root = createRoot(host)
    cleanups.push(async () => { await act(async () => root.unmount()); host.remove() })

    await act(async () => {
      root.render(h(BoxContext, { value: box }, h(Blocks, { modules: merged, own: new Set(['orders']) })))
    })
    expect(host.querySelectorAll('#brick-orders')).toHaveLength(1)

    // Mount the full Workspace at #/orders with the own/orders override and verify live orders data flows through useOrdersList().
    location.hash = '#/orders'
    await act(async () => {
      root.render(h(Workspace, {
        box,
        modules: (lang) => among(modulesFor(lang), [
          block((t) => ({ id: 'orders', label: t('Client Orders', 'Đơn hàng riêng'), icon: null, page: ClientOrdersPage }))((en, vi) => (lang === 'vi' ? vi : en), lang),
        ]),
        own: new Set(['orders']),
      }))
    })
    expect(host.querySelector('[data-client-orders="yes"]')).not.toBeNull()
    expect(host.textContent).toContain('Client Custom Orders')
    expect(host.textContent).toContain('SO-901:River Cafe')
  })
})

describe('Swap (c): replace one shared part in one place', () => {
  it('routes every workspace screen through @siso-blocks/bos/ui and @siso-blocks/bos/desk so swapping Dialog or DataTable in one file updates every caller', () => {
    const report = measure(KIT)
    // Zero workspace screens import React UI components directly from @siso-blocks/ui.
    const uiReactOffenders = report.worst.directTakenParts.filter((row: { imports: string[] }) =>
      row.imports.some((spec) => spec.startsWith('@siso-blocks/ui:{')),
    )
    expect(uiReactOffenders).toEqual([])

    // bos/vite.mjs resolves @siso-blocks/bos/ui Dialog & Table and @siso-blocks/bos/desk DataTable cleanly.
    const uiDoor = handsOut(join(KIT, 'bos/src/ui/index.ts'))
    expect(uiDoor.has('Dialog')).toBe(true)
    expect(uiDoor.has('DialogContent')).toBe(true)
    expect(uiDoor.has('Button')).toBe(true)

    const deskDoor = handsOut(join(KIT, 'bos/src/desk/index.ts'))
    expect(deskDoor.get('DataTable')?.file).toBe(join(KIT, 'bos/src/desk/screen/data-table.tsx'))

    // Rewriting a workspace page import with direct() targets the resolved single component file.
    const transformed = direct(`import { Dialog, DialogContent } from '@siso-blocks/bos/ui'\nimport { DataTable } from '@siso-blocks/bos/desk'\n`)
    expect(transformed).toContain('dialog.tsx')
    expect(transformed).toContain('data-table.tsx')

    // Prove swapping Dialog in ONE temp door file immediately redirects every caller to the custom Dialog.
    const temp = mkdtempSync(join(tmpdir(), 'swap-part-'))
    cleanups.push(() => rmSync(temp, { recursive: true, force: true }))
    writeFileSync(join(temp, 'dialog.tsx'), 'export function Dialog() { return "CUSTOM_DIALOG" }\n')
    writeFileSync(join(temp, 'index.ts'), "export { Dialog } from './dialog.tsx'\n")
    const swapped = handsOut(join(temp, 'index.ts'))
    expect(swapped.get('Dialog')).toEqual({ file: join(temp, 'dialog.tsx'), name: 'Dialog' })
  })
})

describe('Ratcheted modularity check', () => {
  it('passes on the kit itself and turns red on any planted violation across all 5 categories', () => {
    expect(checkAll(KIT).wrong).toEqual([])

    const kit = mkdtempSync(join(tmpdir(), 'modular-ratchet-'))
    cleanups.push(() => rmSync(kit, { recursive: true, force: true }))
    const put = (rel: string, content: string) => {
      const full = join(kit, rel)
      mkdirSync(dirname(full), { recursive: true })
      writeFileSync(full, content)
    }
    const ceilingsPath = join(kit, 'bos/bin/modular-ceilings.json')
    put('bos/workspace/src/os.tsx', 'export const Os = () => null\n')
    put('bos/workspace/src/alpha/page.tsx', "import { Button } from '@siso-blocks/bos/ui'\nexport function Alpha() { return <Button>Hi</Button> }\n")
    put('bos/workspace/src/beta/secret.ts', 'export const secret = 1\n')
    const baseCounts = measure(kit).counts
    expect(baseCounts).toEqual({
      crossModuleInsides: 0,
      directTakenParts: 0,
      hardcodedLook: 0,
      duplicatedParts: 0,
      mixedDataDecideDraw: 0,
    })
    put('bos/bin/modular-ceilings.json', JSON.stringify(baseCounts, null, 2) + '\n')
    expect(checkModular(kit, ceilingsPath).ok).toBe(true)

    // 1. Plant crossModuleInsides violation
    put('bos/workspace/src/alpha/page.tsx', "import { secret } from '../beta/secret.ts'\nexport function Alpha() { return <div>{secret}</div> }\n")
    let res = checkModular(kit, ceilingsPath)
    expect(res.ok).toBe(false)
    expect(res.faults[0]).toContain('modular:crossModuleInsides')

    // 2. Plant directTakenParts violation
    put('bos/workspace/src/alpha/page.tsx', "import { Dialog } from '@siso-blocks/ui'\nexport function Alpha() { return <Dialog /> }\n")
    res = checkModular(kit, ceilingsPath)
    expect(res.ok).toBe(false)
    expect(res.faults[0]).toContain('modular:directTakenParts')

    // 3. Plant hardcodedLook violation
    put('bos/workspace/src/alpha/page.tsx', 'export function Alpha() { return <div /> }\n')
    put('bos/workspace/src/alpha/page.css', '.a { color: #ff00aa; box-shadow: 0 4px 12px rgba(10, 20, 30, 0.5); }\n')
    res = checkModular(kit, ceilingsPath)
    expect(res.ok).toBe(false)
    expect(res.faults[0]).toContain('modular:hardcodedLook')
    rmSync(join(kit, 'bos/workspace/src/alpha/page.css'))

    // 4. Plant duplicatedParts violation (raw <table>)
    put('bos/workspace/src/alpha/page.tsx', 'export function Alpha() { return <table><tbody><tr><td>x</td></tr></tbody></table> }\n')
    res = checkModular(kit, ceilingsPath)
    expect(res.ok).toBe(false)
    expect(res.faults[0]).toContain('modular:duplicatedParts')

    // 5. Plant mixedDataDecideDraw violation
    put('bos/workspace/src/alpha/page.tsx', [
      "import { useAll } from '../base/box.ts'",
      'export function Alpha() {',
      "  const items = useAll('order')",
      '  const a = items.filter(Boolean).sort().filter(Boolean)',
      '  if (a.length > 0) { if (a.length > 1) { if (a.length > 2) {} } }',
      '  return <section><header><h1>Orders</h1></header><div><p>{a.length}</p></div></section>',
      '}',
    ].join('\n'))
    res = checkModular(kit, ceilingsPath)
    expect(res.ok).toBe(false)
    expect(res.faults[0]).toContain('modular:mixedDataDecideDraw')

    // Lowering a count stays green and reports lowered ceiling candidate
    put('bos/workspace/src/alpha/page.tsx', 'export function Alpha() { return <div /> }\n')
    put('bos/bin/modular-ceilings.json', JSON.stringify({ ...baseCounts, hardcodedLook: 5 }, null, 2) + '\n')
    res = checkModular(kit, ceilingsPath)
    expect(res.ok).toBe(true)
    expect(res.lowered).toEqual([{ metric: 'hardcodedLook', was: 5, now: 0 }])
  })
})
