// @vitest-environment jsdom
// The page of the help centre: it begins with the usual questions, an answer opens to everybody only when it is whole, and what was looked for in vain becomes one.
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { ToastProvider, setLocale } from '@siso-blocks/ui'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, Lang } from '../workspace/src/base/model.ts'
import { write } from '../workspace/src/docs/write.ts'
import { addPage } from '../workspace/src/help/begin.ts'
import HelpPage from '../workspace/src/help/help.tsx'
import FromHelp from '../workspace/src/help/hint.tsx'
import { openPages } from '../workspace/src/help/pages.ts'

let gone: (() => void)[] = []
beforeEach(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; setLocale('en'); location.hash = '' })
afterEach(() => { for (const one of gone) one(); gone = [] })
const boxOf = (more: Held = {}, lang: Lang = 'en') => { const all = bare(), house = all.house![0]!; return new Box(memorySource(), { ...all, house: [{ ...house, lang, places: [...house.places, '+help'] }], ...more }) }
async function show(box: Box, element: ReturnType<typeof createElement>) {
  const at = document.body.appendChild(document.createElement('div')), root = createRoot(at); gone.push(() => { act(() => root.unmount()); at.remove() })
  await act(async () => { root.render(createElement(BoxContext.Provider, { value: box }, createElement(ToastProvider, null, element))) })
  const button = (name: string) => [...document.querySelectorAll('button')].find((one) => (one.getAttribute('aria-label') ?? one.textContent ?? '').trim() === name)
  return { at, text: () => document.body.textContent ?? '', button, press: async (name: string) => { const one = button(name); if (!one) throw new Error(`no button ${name}`); await act(async () => { one.click() }) } }
}

describe('the help centre in the app', () => {
  it('is empty at first, and one press puts the usual questions on their shelves, all shut', async () => {
    const box = boxOf(), { press, text } = await show(box, createElement(HelpPage, { path: [] }))
    expect(text()).toContain('Let customers find the answer themselves'); await press('Begin with the usual questions')
    expect(box.all('helpshelf').length).toBeGreaterThan(1); expect(openPages(box)).toEqual([]); expect(text()).toContain('How can I pay?'); expect(text()).toContain('Nothing is open yet')
  })
  it('opens an answer only when its gaps are filled', async () => {
    const box = boxOf(), one = addPage(box, { title: 'Where are you?', body: 'At [your address].', lang: 'en' }), first = await show(box, createElement(HelpPage, { path: [one.id] }))
    expect(first.text()).toContain('your address'); const open = first.button('Open to everybody'); if (open && !open.hasAttribute('disabled')) await first.press('Open to everybody'); expect(openPages(box)).toEqual([])
    await act(async () => { box.patch('doc', one.docs.en!, { body: write('12 Mill Lane.') }) }); await first.press('Open to everybody'); expect(openPages(box).map((each) => each.id)).toEqual([one.id])
  })
  it('makes an answer of what was looked for in vain, or lets it be', async () => {
    const box = boxOf({ helpmiss: [{ id: 'a', words: 'gift card', lang: 'en', n: 4, day: '2026-12-20', at: 2 }, { id: 'b', words: 'discount', lang: 'en', n: 1, day: '2026-12-21', at: 1 }] })
    addPage(box, { title: 'How can I pay?', body: 'By card.', lang: 'en' }); const { press, text } = await show(box, createElement(HelpPage, { path: ['missing'] }))
    expect(text()).toContain('4 times'); expect(text()).toContain('once, '); await press('No need: discount'); expect(box.one('helpmiss', 'b')!.off).toBe(true); expect(text()).not.toContain('discount')
    await press('Write the answer'); const made = box.all('helppage').at(-1)!; expect(box.one('doc', made.docs.en)!.title).toBe('Gift card'); expect(location.hash).toBe(`#/docs/${made.docs.en}`)
  })
  it('lets an owner write its line and shut the form', async () => {
    const box = boxOf(); addPage(box, { title: 'How can I pay?', body: 'By card.', lang: 'en' }); const { at, text } = await show(box, createElement(HelpPage, { path: ['set'] })), turn = at.querySelector<HTMLButtonElement>('[role="switch"]')!
    expect(text()).toContain('It is on the web once this runs on a server.'); expect(turn.getAttribute('aria-checked')).toBe('true'); await act(async () => { turn.click() }); expect(box.one('house', 'house')!.help).toEqual({ shut: true }); await act(async () => { turn.click() }); expect(box.one('house', 'house')!.help).toEqual({})
  })
  it('speaks Vietnamese', async () => { setLocale('vi'); const { text } = await show(boxOf({}, 'vi'), createElement(HelpPage, { path: [] })); expect(text()).toContain('Để khách tự tìm câu trả lời') })
  it('stands above the line of the inbox when it knows the answer, and one press puts it in', async () => {
    const box = boxOf(), one = addPage(box, { title: 'How do I send something back?', body: 'You have 30 days.', lang: 'en' }); box.patch('helppage', one.id, { on: true }); let put = ''
    const { press, at } = await show(box, createElement(FromHelp, { words: 'Hello, how do I send something back?', onPick: (words) => { put = words } })); await press('How do I send something back?'); expect(put).toBe('You have 30 days.'); expect(at.textContent).toContain('From the help centre:')
    expect((await show(box, createElement(FromHelp, { words: 'Good morning', onPick: () => undefined }))).at.textContent).toBe('')
  })
})
