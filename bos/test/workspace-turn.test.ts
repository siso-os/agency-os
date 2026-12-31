// @vitest-environment jsdom
// How one page becomes the next on a phone: which way it slides, and where the way back goes.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { modulesFor } from '../workspace/src/all.tsx'
import { comes, turnOf } from '../workspace/src/base/turn.ts'

afterEach(() => { location.hash = '' })
const modules = modulesFor('en'), level = ([id, ...more]: string[]) => { const one = modules.find((each) => each.id === id); return !id || id === 'home' ? 0 : one?.deep ? one.deep(more) : more.length }
const turn = (from: string, to: string, back = false) => turnOf(from, to, back, level)

describe('the slide', () => {
  it('comes in on the way into something and goes out on the way back', () => {
    expect(turn('#/talk', '#/talk/projects')).toBe('in'); expect(turn('#/talk/projects', '#/talk', true)).toBe('out'); expect(turn('#/talk/projects', '#/talk')).toBe('out')
    expect(turn('#/home', '#/docs/plan')).toBe('in'); expect(turn('#/docs/plan', '#/home', true)).toBe('out')
  })
  it('does not slide between two places of the bar, two tabs of one, or two spots on one page', () => {
    expect(turn('#/home', '#/talk')).toBeNull(); expect(turn('#/talk', '#/home', true)).toBeNull()
    expect(turn('#/people', '#/people/chart')).toBeNull(); expect(turn('#/numbers', '#/numbers/board')).toBeNull()
    expect(turn('#/talk/projects', '#/talk/projects/at/m-1')).toBeNull()
  })
  it('knows a tab from a step in: a person is one, the chart of all of them is not', () => { expect(turn('#/people/chart', '#/people/priya')).toBe('in'); expect(turn('#/people/priya', '#/people/chart', true)).toBe('out') })
})
describe('a page that comes', () => {
  it('lifts its title and its rows the first time it is opened, and stands there when it is opened again', () => {
    const moved: Element[] = [], main = document.body.appendChild(document.createElement('main')); main.innerHTML = '<h1>Orders</h1>'
    vi.stubGlobal('matchMedia', () => ({ matches: false })); vi.spyOn(Element.prototype, 'getClientRects').mockReturnValue([new DOMRect(0, 0, 80, 20)] as unknown as DOMRectList)
    Element.prototype.animate = function () { moved.push(this); return {} as Animation }
    try { location.hash = '#/orders'; comes(main); expect(moved).toEqual([main.firstChild]); comes(main); expect(moved).toHaveLength(1); location.hash = '#/stock'; comes(main); expect(moved).toHaveLength(2) }
    finally { delete (Element.prototype as { animate?: unknown }).animate; vi.restoreAllMocks(); vi.unstubAllGlobals(); main.remove() }
  })
})
describe('what each part says about a phone', () => {
  const of = (id: string) => modules.find((one) => one.id === id)!
  it('gives a talk and a drawing the whole screen, and their lists the bar', () => {
    for (const [id, one] of [['talk', 'projects'], ['inbox', 'x'], ['boards', 'harbour']] as const) { expect(of(id).whole?.([one])).toBe(true); expect(of(id).whole?.([])).toBeFalsy() }
    expect(of('talk').whole?.(['later'])).toBeFalsy(); expect(of('inbox').whole?.(['settings'])).toBeFalsy()
  })
  it('keeps the names in the bar short enough to stand there', () => {
    for (const lang of ['en', 'vi'] as const) for (const id of ['home', 'day', 'talk', 'inbox']) { const one = modulesFor(lang).find((each) => each.id === id)!; expect((one.short ?? one.label).length).toBeLessThanOrEqual(10) }
  })
})
