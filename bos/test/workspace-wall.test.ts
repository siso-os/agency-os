// @vitest-environment jsdom
// The blocks of a workspace as a wall: what only this business has on top, and one press for each.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { modulesFor } from '../workspace/src/all.tsx'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import type { Module } from '../workspace/src/modules.tsx'
import { among, type Block } from '../workspace/src/own/block.ts'
import { sample } from '../workspace/src/sample.ts'
import { Blocks } from '../workspace/src/settings/places.tsx'

vi.mock('../workspace/src/own/find.ts', () => ({ OWN: new Set(['ledger']), ownBlocks: () => [] }))
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
const debts: Block = { id: 'ledger', label: 'Debts', line: 'Whom to call', icon: null, page: () => null, instead: 'money' }
let at: HTMLElement, root: ReturnType<typeof createRoot>, box: Box, all: Module[]
beforeEach(() => { setLocale('en'); box = new Box({ read: async () => ({}), write: async () => {} }, sample()); box.me = 'ines'; all = among(modulesFor('en'), [debts]); at = document.body.appendChild(document.createElement('div')); root = createRoot(at); act(() => root.render(h(BoxContext, { value: box }, h(Blocks, { modules: all })))) })
afterEach(() => { act(() => root.unmount()); at.remove() })
const brick = (name: string) => at.querySelector<HTMLButtonElement>(`[aria-label="${name}"]`)!, isIn = (name: string) => brick(name).getAttribute('aria-checked') === 'true'

it('shows every block there is, their own on top, each with what it is for', () => {
  const bricks = [...at.querySelectorAll<HTMLButtonElement>('.ws-brick')], places = all.filter((one) => !one.aside)
  expect(bricks.map((one) => one.getAttribute('aria-label')).sort()).toEqual(places.map((one) => one.label).sort()); expect(bricks[0]!.textContent).toBe('DebtsWhom to call')
  expect(bricks.filter((one) => !one.querySelector('small')!.textContent).map((one) => one.textContent)).toEqual([]); expect([...at.querySelectorAll('h3')].map((one) => one.textContent)).not.toContain('More')
})
it('takes one out with a press, and puts it back', () => {
  expect(isIn('Knowledge')).toBe(true); act(() => brick('Knowledge').click()); expect(isIn('Knowledge')).toBe(false); expect(box.one('house', 'house')!.places).not.toContain('docs')
  act(() => brick('Knowledge').click()); expect(isIn('Knowledge')).toBe(true); expect(brick('Home').disabled).toBe(true)
})
it('says which of theirs does the work of one that stepped aside', () => {
  expect(isIn('Money')).toBe(false); expect(brick('Money').disabled).toBe(true); expect(brick('Money').textContent).toContain('Debts does this now')
  act(() => brick('Debts').click()); expect(isIn('Money')).toBe(true); expect(brick('Money').disabled).toBe(false); expect(isIn('Debts')).toBe(false)
})
