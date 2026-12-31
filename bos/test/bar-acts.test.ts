// @vitest-environment jsdom
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { usePicks } from '../workspace/src/base/picked.tsx'

vi.mock('../workspace/src/base/turn.ts', () => ({ usePhone: () => true }))
vi.mock('../workspace/src/base/words.ts', () => ({ words: (en: object) => () => en }))
vi.mock('../workspace/src/base/pop.tsx', () => ({ Pop: ({ trigger }: { trigger: React.ReactElement }) => trigger }))

let node: HTMLElement, root: ReturnType<typeof createRoot>
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  setLocale('en')
  node = document.body.appendChild(document.createElement('div'))
  root = createRoot(node)
})
afterEach(() => { act(() => root.unmount()); node.remove(); vi.unstubAllGlobals() })

function List() {
  const rows = ['one', 'two', 'three'].map(id => ({ id, name: id, href: '#/' + id }))
  const picks = usePicks(rows)
  return h('main', { className: 'bos-notch' },
    h('div', {}, picks.button, picks.bar, picks.on && rows.map(row => h('button', { key: row.id, id: row.id, onClick: () => picks.pick(row.id) }, row.name))),
    h('div', { className: 'bos-thumb' }, h('nav', {}, 'Places')))
}

it('shares the phone row, counts, supports keyboard focus and returns on the last release', () => {
  const press = (selector: string) => act(() => node.querySelector<HTMLElement>(selector)!.click())
  const key = (key: string, altKey = false) => act(() => { document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, altKey, bubbles: true })) })
  act(() => root.render(h(List)))
  const nav = node.querySelector('nav')
  press('.ws-picking'); press('#one'); press('#two')
  expect(node.querySelector('.bos-thumb > .ws-picked')?.getAttribute('aria-label')).toBe('2 picked')
  key('p', true); expect(document.activeElement?.textContent).toBe('Review')
  key('ArrowRight'); expect(document.activeElement?.textContent).toBe('Copy')
  key('Escape'); expect(node.querySelector('.ws-picked')).toBeNull()
  press('#one'); press('#one')
  expect(node.querySelector('.ws-picked')).toBeNull()
  expect(node.querySelector('nav')).toBe(nav)
  press('#three'); press('[aria-label="Clear selection"]')
  expect(node.querySelector('.ws-picked')).toBeNull()
})
