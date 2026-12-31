// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Source } from '../workspace/src/base/model.ts'
import { write } from '../workspace/src/docs/write.ts'
import { Helper } from '../workspace/src/home/helper.tsx'
import { docsModule } from '../workspace/src/docs/module.tsx'
import { missingQuestions } from '../workspace/src/ways/missing.ts'

it('quotes the precise block, updates review state, forgets revoked results and declines unknown questions locally', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const held = bare(), body = write('Cleaning instructions.\nBảo hành hai năm.')
  held.doc = [{ ...held.doc![0]!, title: 'Counter rules', body }]
  const askRecords = vi.fn(() => { throw Error('unexpected model request') })
  const source: Source = { ...memorySource(), askRecords }, box = new Box(source, held)
  const el = document.body.appendChild(document.createElement('div')), root = createRoot(el)
  const click = (name: string) => act(async () => { Array.from(el.querySelectorAll('button')).find(b => b.textContent === name)!.click() })
  const ask = async (text: string) => {
    const input = el.querySelector('textarea')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(input, text)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => { input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })) })
  }
  try {
    await act(async () => { root.render(createElement(BoxContext.Provider, { value: box }, createElement(Helper, { modules: [docsModule('en', en => en)], onClose() {} }))) })
    await ask('bao hanh')
    expect(el.querySelector('q')?.textContent).toBe('Bảo hành hai năm.')
    expect(el.querySelector('article a')?.getAttribute('href')).toBe('#/docs/welcome/block/' + body[1]!.id)
    expect(el.textContent).toContain('Never checked')
    await click('Mark checked')
    expect(el.textContent).toContain('Last checked')
    const look = box.one('doc', 'welcome')!.look!
    await act(async () => { box.patch('doc', 'welcome', { look: { ...look, next: '2000-01-01' } }) })
    expect(el.textContent).toContain('Review overdue')
    await click('Mark checked')
    expect(el.textContent).not.toContain('Review overdue')
    await act(async () => { box.patch('doc', 'welcome', { only: ['someone'] }) })
    expect(el.textContent).not.toContain('Counter rules')
    expect(el.querySelector('q')).toBeNull()
    // Without a model, and with nothing found, it says so and the owner finds the question again.
    delete source.askRecords
    await ask('Where are the spare keys?')
    expect(el.querySelector('section:last-child em')?.textContent).toBe("I don't know")
    expect(missingQuestions(box).map(one => one.words)).toEqual(['Where are the spare keys?'])
    expect(askRecords).not.toHaveBeenCalled()
  } finally { act(() => root.unmount()); el.remove(); vi.unstubAllGlobals() }
})
