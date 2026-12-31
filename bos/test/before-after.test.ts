// Page selection and exact pixel accounting without launching a browser.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterAll, expect, it } from 'vitest'
import { affected, list } from '../bin/before-after/choose.mjs'
import { compare } from '../bin/before-after/pictures.mjs'
import { header, panel, report } from '../bin/before-after/report.mjs'

const src = mkdtempSync(join(tmpdir(), 'changed-pages-'))
afterAll(() => rmSync(src, { recursive: true, force: true }))
function put(file: string, body: string) {
  mkdirSync(dirname(join(src, file)), { recursive: true })
  writeFileSync(join(src, file), body)
}
const pages = ['home/home', 'mine/day', 'my/shop/orders'].map((name) => ({ place: name.split('/').at(-1), file: `bos/workspace/src/${name}.tsx` }))
put('os.tsx', "import './all.tsx'\nimport './mine/avatar.tsx'\nconst popover = import('./mine/day.tsx')")
put('all.tsx', "import('./mine/day.tsx')")
put('mine/avatar.tsx', '')
put('home/home.tsx', "import('../mine/day.tsx')\nimport '../mine/avatar.tsx'")
put('mine/day.tsx', "import './card.tsx'")
put('mine/card.tsx', "import './day.tsx'\nimport './card.css'")
put('mine/card.css', '')
put('my/shop/orders.tsx', `import type { Card } from '${['..', '..', 'mine/card.tsx'].join('/')}'`)

it('follows a style through a cycle and a lazy import, using routes, not folder names', () => {
  expect(affected(pages, ['src/mine/card.css'], src)).toEqual({ pages: ['home', 'day'] })
  expect(affected(pages, ['src/my/shop/orders.tsx'], src)).toEqual({ pages: ['orders'] })
  expect(affected(pages, ['src/mine/unit.json', 'src/base/unit-notes/00000001-a.json'], src)).toEqual({ pages: [] })
})

it('widens to every page with a reason for shared parts and missing imports', () => {
  for (const file of ['ui/src/button.tsx', 'src/mine/avatar.tsx', 'src/base/frame.css', 'src/gone.tsx', 'src/old/page.tsx']) {
    expect(affected(pages, [file], src)).toMatchObject({ pages: ['home', 'day', 'orders'], shared: expect.any(String) })
  }
})

it('rejects a misspelt page or an empty list and checks repeated pages once', () => {
  expect(() => list('hmoe', ['home'])).toThrow('hmoe')
  expect(() => list('', ['home'])).toThrow('Unknown')
  expect(list('home, home', ['home'])).toEqual(['home'])
})

it('counts pixels once, includes alpha, and reports an inclusive rectangle even at the edge', () => {
  const a = new Uint8ClampedArray(4 * 12), b = a.slice()
  expect(compare(a, b.slice(), 4)).toEqual({ pixels: 0, share: 0, box: null })
  b[20] = b[21] = 1
  expect(compare(a, b.slice(), 4).box).toEqual({ x: 1, y: 1, width: 1, height: 1 })
  b[47] = 1
  expect(compare(a, b, 4)).toEqual({ pixels: 2, share: 2 / 12, box: { x: 1, y: 1, width: 3, height: 2 } })
  expect([...b.slice(20, 24)]).toEqual([230, 0, 77, 255])
})

it('counts a page once, puts the largest share first, and flags only unexpected pages', () => {
  const rows = [{ page: 'day', share: 0.05, pixels: 5 }, { page: 'home', share: 0.4, pixels: 40 }, { page: 'home', share: 0.1, pixels: 10 }]
  const result = report('abcd', ['home', 'orders', 'day'], rows, ['home'])
  expect(result.differingPixels).toBe(55)
  expect(result.summary).toBe('2 of 3 pages look different')
  expect(result.changes).toEqual([rows[1], rows[2], rows[0]])
  expect(result.unexpected).toEqual(['day'])
  expect(report('abcd', ['home'], [], ['home']).unexpected).toEqual([])
  expect(report('abcd', ['home', 'day'], rows).unexpected).toEqual([])
})

it('embeds all three pictures and escapes the page name', () => {
  const row = { page: '<home>', size: 'phone', mode: 'dark', pixels: 1, share: 0.001, box: { x: 0, y: 0, width: 1, height: 1 } }
  const html = header(report('abcd', [row.page], [row])) + panel(row, Array(3).fill('data:image/png;base64,AA=='))
  expect(html.match(/src="data:image\/png/g)).toHaveLength(3)
  expect(html).toContain('type="range"')
  expect(html).not.toContain('<home>')
})
