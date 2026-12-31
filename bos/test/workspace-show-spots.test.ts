// @vitest-environment jsdom
// "Show me" puts a light on what each step means. A step that names no button lights the first row of the page's list, or the place written down for it.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import en from '../workspace/src/every-page/guide-en.ts'
import vi from '../workspace/src/every-page/guide-vi.ts'
import { mainRow, SPOTS, spotOf } from '../workspace/src/every-page/spot.ts'

const ROOT = join(import.meta.dirname, '..'), files = (dir: string, end: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((one) => one.name === 'node_modules' || one.name === 'dist' ? [] : one.isDirectory() ? files(join(dir, one.name), end) : one.name.endsWith(end) ? [join(dir, one.name)] : [])
/** jsdom measures nothing: a thing says how large it is itself. */
beforeEach(() => {
  HTMLElement.prototype.getBoundingClientRect = function () { const [w = 0, h = 0, top = 0] = (this.dataset.at ?? '').split(' ').map(Number); return new DOMRect(0, top, w, h) }
  HTMLElement.prototype.getClientRects = function () { return (this.dataset.at ? [this.getBoundingClientRect()] : []) as unknown as DOMRectList }
  HTMLElement.prototype.checkVisibility = function () { return !this.closest('[hidden]') }
})
const page = (html: string) => { document.body.innerHTML = `<div class="ws"><header><ul><li data-at="900 300"><a href="#x">Above</a></li></ul></header><div class="ws-main">${html}</div></div>`; return document.querySelector<HTMLElement>('.ws')! }

describe('where the light goes for a step without a button of its own', () => {
  it('is the first row of the list that takes the most room', () => {
    const at = page('<ul><li data-at="300 60"><button>Small list</button></li></ul><ul><li id="first" data-at="900 60"><a href="#1">One</a></li><li data-at="900 60"><a href="#2">Two</a></li></ul>')
    expect(mainRow(at)?.id).toBe('first')
  })
  it('is never a list of tabs, a hidden one, one nothing can be pressed in, or one far below', () => {
    const at = page('<nav><ul><li data-at="900 60"><a href="#1">Tab</a></li></ul></nav><ul hidden><li data-at="900 60"><a href="#1">Hidden</a></li></ul><ul><li data-at="900 60">Only words</li></ul><ul><li data-at="900 60 5000"><a href="#1">Far below</a></li></ul>')
    expect(mainRow(at)).toBeUndefined()
  })
  it('is the place written down for the step, and nothing at all where the step speaks of no place', () => {
    const at = page('<div class="ws-first" data-at="900 200">Needs you</div><ul><li id="row" data-at="900 60"><a href="#1">One</a></li></ul>')
    expect(spotOf(at, 'home', 0)?.className).toBe('ws-first')
    expect(spotOf(at, 'docs', 2)).toBeUndefined()
    expect(spotOf(at, 'orders', 1)?.id).toBe('row')
  })
})
describe('the places written down', () => {
  it('are of pages with a guide, in both languages', () => { for (const id of Object.keys(SPOTS)) { expect(Object.keys(en), id).toContain(id); expect(Object.keys(vi), id).toContain(id) } })
  it('are still drawn somewhere in the app', () => {
    const drawn = ['workspace/src', 'workspace/connect'].flatMap((dir) => files(join(ROOT, dir), '.tsx')).map((one) => readFileSync(one, 'utf8')).join('\n')
    const gone = Object.values(SPOTS).flat().flatMap((said) => [...(said ?? '').matchAll(/\.([a-z][\w-]*)/g)].map((one) => one[1]!)).filter((name) => !new RegExp(`['"\` ]${name}['"\` ]`).test(drawn))
    expect(gone).toEqual([])
  })
})
describe('a page and a part that floats over pages', () => {
  // Help centre wore the two letters of the card over a name, and stood 296 px wide on a computer.
  it('never wear the same name', () => {
    const floats = new Set(files(join(ROOT, '../ui/src'), '.css').filter((one) => !one.endsWith('.module.css')).flatMap((one) => [...readFileSync(one, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(?:^|[{};,])\s*\.([a-zA-Z][\w-]*)\s*\{([^}]*)/g)].filter(([, , rules]) => /position:\s*(fixed|absolute)/.test(rules!)).map((found) => found[1]!)))
    expect(floats.size).toBeGreaterThan(5)
    const worn = files(join(ROOT, 'workspace/src'), '.tsx').flatMap((one) => [...readFileSync(one, 'utf8').matchAll(/<(?:div|section|main|article)[^>]*className="([^"]*\bws-sheet\b[^"]*)"/g)].flatMap((found) => found[1]!.split(/\s+/)).filter((name) => floats.has(name)).map((name) => `${one.slice(ROOT.length + 1)}: ${name}`))
    expect(worn).toEqual([])
  })
})
