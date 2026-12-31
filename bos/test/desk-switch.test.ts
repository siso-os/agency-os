// @vitest-environment jsdom
// The on/off switch (bos/src/desk/screen/switch.tsx): a role="switch" button with its state and its words; one press
// asks for the other state, a disabled switch asks nothing; and its target is the full 44 px a phone needs, the track
// drawn inside it.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, createElement as h } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

const { document } = globalThis as any
let Switch: any, root: Root | undefined, host: any
beforeAll(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  ;({ Switch } = await import('../src/desk/screen/switch.tsx'))
})
afterEach(() => { if (root) act(() => root!.unmount()); root = undefined; host?.remove() })

async function draw(props: object) {
  host = document.createElement('div'); document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(h(Switch, props)))
  return host.querySelector('button')
}

it('says what it switches and whether it is on, and one press asks for the other state', async () => {
  const onCheckedChange = vi.fn()
  const b = await draw({ checked: false, onCheckedChange, label: 'Bật hoặc tắt: Lark' })
  expect(b.getAttribute('role')).toBe('switch')
  expect(b.getAttribute('type')).toBe('button')
  expect(b.getAttribute('aria-checked')).toBe('false')
  expect(b.getAttribute('aria-label')).toBe('Bật hoặc tắt: Lark')
  await act(async () => { b.click() })
  expect(onCheckedChange).toHaveBeenCalledWith(true)
})

it('an on switch asks to go off; a disabled one asks nothing', async () => {
  const on = vi.fn()
  const b = await draw({ checked: true, onCheckedChange: on, label: 'x' })
  expect(b.getAttribute('aria-checked')).toBe('true')
  await act(async () => { b.click() })
  expect(on).toHaveBeenCalledWith(false)
  act(() => root!.unmount()); root = undefined; host.remove()
  const off = vi.fn()
  const d = await draw({ checked: true, onCheckedChange: off, label: 'x', disabled: true })
  await act(async () => { d.click() })
  expect(off).not.toHaveBeenCalled()
})

it('is a 44 px target with the track inside it, and passes its own attributes on', async () => {
  const b = await draw({ checked: false, onCheckedChange: () => {}, label: 'x', 'data-cong-tac': 'lark' })
  expect(b.className.split(/\s+/)).toEqual(expect.arrayContaining(['h-11', 'min-w-11']))
  expect(b.querySelector('[data-switch-track]')).not.toBeNull()
  expect(b.getAttribute('data-cong-tac')).toBe('lark')
})

// A switch beside the wrong name is pressed for the wrong thing. SwitchRow puts name, Bật / Tắt and switch inside one bordered label.
it('SwitchRow: one cell holds the name, Bật or Tắt and its switch; pressing the name switches it, pressing the switch does too, once', async () => {
  const { SwitchRow } = await import('../src/desk/screen/switch.tsx')
  const asked = vi.fn()
  host = document.createElement('div'); document.body.append(host)
  const r0 = createRoot(host)
  root = r0
  await act(async () => r0.render(h('div', null,
    h(SwitchRow, { checked: false, onCheckedChange: (n: boolean) => asked('a', n), label: 'Bật cho vị trí Marketing', children: 'Marketing' }),
    h(SwitchRow, { checked: true, onCheckedChange: (n: boolean) => asked('b', n), label: 'Bật cho vị trí Sản phẩm', children: 'Sản phẩm' }))))
  const rows: HTMLElement[] = [...host.querySelectorAll('[data-switch-row]')]
  expect(rows).toHaveLength(2)
  expect(rows[0]?.tagName).toBe('LABEL')
  expect(rows[0]?.textContent).toContain('Marketing'); expect(rows[0]?.textContent).toContain('Tắt')
  expect(rows[1]?.textContent).toContain('Sản phẩm'); expect(rows[1]?.textContent).toContain('Bật')
  expect(rows[0]?.classList.contains('border')).toBe(true) // a border of its own
  // Each cell holds exactly one switch, and it is the one that names the cell.
  for (const r of rows) {
    const sw = r.querySelectorAll('[role="switch"]')
    expect(sw).toHaveLength(1)
    expect(sw[0]?.getAttribute('aria-label')).toContain(r.querySelector('span')?.textContent)
    expect(r.getAttribute('for')).toBe(sw[0]?.id)
  }
  await act(async () => { rows[0]?.querySelector('span')?.click() }) // the name
  expect(asked.mock.calls).toEqual([['a', true]])
  await act(async () => { rows[1]?.querySelector<HTMLElement>('[role="switch"]')?.click() }) // the switch itself: one call, not two
  expect(asked.mock.calls).toEqual([['a', true], ['b', false]])
})

it('SwitchRow: a disabled cell asks nothing when its name is pressed; an off track and thumb are drawn against the card', async () => {
  const { SwitchRow } = await import('../src/desk/screen/switch.tsx')
  const asked = vi.fn()
  host = document.createElement('div'); document.body.append(host)
  const r1 = createRoot(host)
  root = r1
  await act(async () => r1.render(h(SwitchRow, { checked: false, disabled: true, onCheckedChange: asked, label: 'x', children: 'Kho' })))
  await act(async () => { host.querySelector('[data-switch-row] span')?.click() })
  expect(asked).not.toHaveBeenCalled()
  const track = host.querySelector('[data-switch-track]')
  // The shared drawing, whose off track is 45% ink: it reads at 3:1 against the card, not the pale track an off switch had.
  expect(track?.className).toBe('kit-switch-track')
  expect(readFileSync(join(import.meta.dirname, '../../ui/css/material.css'), 'utf8')).toMatch(/\.kit-switch-track \{[^}]*background: color-mix\(in oklab, var\(--sys-ink\) 45%, var\(--sys-surface\)\)/)
})
