// @vitest-environment jsdom
// Writing on a phone: with the keyboard up a row of tools stands over it. Without words marked it adds, turns, moves and undoes
// the line the caret is in; with words marked it dresses them. The last one always puts the keyboard away.
import { act, createElement as h } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { HOUSE } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { PageEditor } from '../workspace/src/docs/blocks.tsx'
import Editor from '../workspace/src/docs/editor.tsx'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
const LINES = [{ id: 'a', type: 'paragraph', content: 'First line' }, { id: 'b', type: 'paragraph', content: 'Second line' }, { id: 'c', type: 'paragraph', content: 'Third line' }]

// jsdom's boxes cannot be written down; the library writes down where the menu opened.
const box = Element.prototype.getBoundingClientRect
Element.prototype.getBoundingClientRect = function () { const at = box.call(this); return Object.assign(at, { toJSON: () => ({ top: at.top, left: at.left, width: at.width, height: at.height }) }) }

let root: Root | undefined, height = 800
beforeEach(() => {
  height = 800
  Object.defineProperty(window, 'visualViewport', { configurable: true, value: Object.defineProperty(Object.assign(new EventTarget(), { width: 390, scale: 1, offsetTop: 0, offsetLeft: 0 }), 'height', { get: () => height }) })
  Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, value: 5 })
  window.matchMedia = ((query: string) => ({ matches: query.includes('coarse'), media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: 390 })
  Element.prototype.scrollIntoView ??= () => {}
  Range.prototype.getClientRects ??= () => [] as unknown as DOMRectList; Range.prototype.getBoundingClientRect ??= () => new DOMRect()
  document.elementFromPoint ??= () => null
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver
})
afterEach(async () => { await act(async () => root?.unmount()); root = undefined; document.body.replaceChildren() })
const turn = () => act(async () => { await new Promise((done) => setTimeout(done, 30)) })

async function write(lang: 'en' | 'vi' = 'en', onRemark?: (quote: string) => void) {
  const box = new Box(memorySource(), { house: [{ ...HOUSE, lang, me: 'ann' }], person: [{ id: 'ann', name: 'Ann', role: '', team: '', email: 'ann@firm.example', access: 'owner' }] })
  const place = document.body.appendChild(document.createElement('div')); let editor!: PageEditor
  root = createRoot(place)
  await act(async () => root!.render(h(BoxContext, { value: box }, h(Editor, { id: 'page', body: LINES, apart: true, onRemark, onReady: (one: PageEditor) => { editor = one } }))))
  await turn()
  await act(async () => { editor.focus(); editor.setTextCursorPosition('b', 'end') })
  const keyboard = async (up: boolean) => { height = up ? 460 : 800; await act(async () => { window.visualViewport!.dispatchEvent(new Event('resize')) }); await turn() }
  const names = () => [...document.querySelectorAll('.bn-mobile-formatting-toolbar button')].map((one) => one.getAttribute('aria-label'))
  const press = async (name: string) => { await act(async () => [...document.querySelectorAll<HTMLButtonElement>('.bn-mobile-formatting-toolbar button')].find((one) => one.getAttribute('aria-label') === name)!.click()); await turn() }
  const page = () => editor.document.map((one) => `${one.type}:${(one.content as { text: string }[] | undefined)?.map?.((each) => each.text).join('') ?? ''}`)
  return { editor, keyboard, names, press, page }
}

it('stands there only while the keyboard is up, and the page makes room for it', async () => {
  const at = await write()
  expect(at.names()).toEqual([])
  await at.keyboard(true)
  expect(at.names()).toEqual(['Add something here', 'Heading', 'List', 'Things to tick', 'Name a person, a page or a day', 'Move up', 'Move down', 'Undo', 'Put the keyboard away'])
  expect(document.documentElement.dataset.pen).toBe('')
  await at.keyboard(false)
  expect(at.names()).toEqual([])
  expect(document.documentElement.dataset.pen).toBeUndefined()
})

it('turns, moves and brings back the line the caret is in', async () => {
  const at = await write()
  await at.keyboard(true)
  await at.press('Things to tick')
  expect(at.page().slice(0, 3)).toEqual(['paragraph:First line', 'checkListItem:Second line', 'paragraph:Third line'])
  await at.press('Things to tick')
  expect(at.page()[1]).toBe('paragraph:Second line')
  await at.press('Move up')
  expect(at.page().slice(0, 3)).toEqual(['paragraph:Second line', 'paragraph:First line', 'paragraph:Third line'])
  await at.press('Undo')
  expect(at.page().slice(0, 3)).toEqual(['paragraph:First line', 'paragraph:Second line', 'paragraph:Third line'])
})

it('adds under a written line, never in the middle of it', async () => {
  const at = await write()
  await at.keyboard(true)
  await at.press('Add something here')
  expect(at.page().slice(0, 2)).toEqual(['paragraph:First line', 'paragraph:Second line'])
  expect(at.page()[3]).toBe('paragraph:Third line')
})

it('dresses marked words, in Vietnamese too, and a remark is about them', async () => {
  const said: string[] = [], at = await write('vi', (quote) => said.push(quote))
  await at.keyboard(true)
  await act(async () => { at.editor.setSelection('a', 'b') }); await turn()
  expect(at.names()).toContain('Góp ý về đoạn này'); expect(at.names()).not.toContain('Chuyển lên'); expect(at.names().at(-1)).toBe('Ẩn bàn phím')
  await at.press('Góp ý về đoạn này')
  expect(said).toHaveLength(1); expect(said[0]).toContain('First line')
})
