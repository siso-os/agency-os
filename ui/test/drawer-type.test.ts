// The drawer's type scale (src/drawer/drawer.css): inside `.dw` every --sys-text-* step resolves to one of three sizes,
// 13, 15 and 20 px, so kit parts and module utilities in a drawer pass the UI Hub's "at most three sizes a band". This
// resolves the tokens as the browser does (the :root steps, then the .dw block's remaps) and turns red if a step is
// added or a remap dropped. DrawerSection and the Drawer's own head use the scale's roles.
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Drawer, DrawerSection } from '../src/drawer/drawer.tsx'

const css = readFileSync(new URL('../src/drawer/drawer.css', import.meta.url), 'utf8')
const tokens = readFileSync(new URL('../tokens/default.css', import.meta.url), 'utf8')

const decls = (block: string) => Object.fromEntries([...block.matchAll(/(--sys-text-[a-z0-9]+):\s*([^;]+);/g)].map((m) => [m[1], (m[2] ?? '').trim()]))
const rule = (src: string, selector: string) => {
  const at = src.search(new RegExp(`(^|\\n)\\s*${selector.replace('.', '\\.')}\\s*\\{`))
  expect(at, `${selector} rule`).toBeGreaterThan(-1)
  return src.slice(at, src.indexOf('}', at))
}

describe('drawer type scale', () => {
  const root = decls(rule(tokens, ':root'))
  const inDrawer = { ...root, ...decls(rule(css, '.dw')) }
  const resolve = (name: string, seen = 0): number => {
    const v = (seen ? root : inDrawer)[name]
    expect(v, name).toBeDefined()
    const ref = v.match(/^var\((--sys-text-[a-z0-9]+)\)$/)
    return ref ? resolve(ref[1], seen + 1) : parseFloat(v)
  }

  it('the page keeps its seven steps', () => {
    expect(Object.keys(root).sort()).toEqual(['--sys-text-2xl', '--sys-text-3xl', '--sys-text-lg', '--sys-text-md', '--sys-text-sm', '--sys-text-xl', '--sys-text-xs'])
  })

  it('inside a drawer every step lands on 13, 15 or 20 px', () => {
    const sizes = Object.keys(root).map((k) => [k, resolve(k)] as const)
    expect(Object.fromEntries(sizes)).toEqual({
      '--sys-text-xs': 13, '--sys-text-sm': 13, '--sys-text-md': 15, '--sys-text-lg': 15,
      '--sys-text-xl': 20, '--sys-text-2xl': 20, '--sys-text-3xl': 20,
    })
    expect(new Set(sizes.map(([, v]) => v)).size).toBe(3)
  })

  it('the head and DrawerSection use the scale roles: title 20, heading 15, note and description 13', () => {
    expect(rule(css, '.dw-title')).toContain('font-size: var(--sys-text-xl)')
    expect(rule(css, '.dw-desc')).toContain('font-size: var(--sys-text-sm)')
    expect(rule(css, '.dw-section-title')).toContain('font-size: var(--sys-text-md)')
    expect(rule(css, '.dw-section-note')).toContain('font-size: var(--sys-text-sm)')
    const html = renderToStaticMarkup(createElement(DrawerSection, { title: 'Thu nợ', note: 'Trả hoá đơn cũ nhất trước.', action: createElement('button', null, 'Thêm'), children: 'nội dung' }))
    expect(html).toBe('<section class="dw-section"><div class="dw-section-head"><div class="dw-section-titles"><h3 class="dw-section-title">Thu nợ</h3><p class="dw-section-note">Trả hoá đơn cũ nhất trước.</p></div><button>Thêm</button></div>nội dung</section>')
  })

  it('without a document (server render) the drawer renders in place, its panel one band', () => {
    const html = renderToStaticMarkup(createElement(Drawer, { open: false, onClose: () => {}, title: 'Công nợ', closeLabel: 'Đóng', children: 'x' }))
    expect(html).toMatch(/^<dialog class="dw"[^>]*><div class="dw-panel" data-band="drawer">/)
  })
})
