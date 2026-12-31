// @vitest-environment jsdom
// The head of a page on a phone: what stands in groups is laid out as one row, and every press in it stays one of its own.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { BarContext, type Bar } from '../workspace/src/base/bar.ts'
import { Do } from '../workspace/src/base/do.tsx'
import { Head } from '../workspace/src/base/parts.tsx'

it('a head with two groups lays out all of both, and React finds no two with the same name', async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  const said = vi.spyOn(console, 'error').mockImplementation(() => {}), name = document.createElement('div'), does = document.createElement('div'), page = document.createElement('div')
  const root = createRoot(page), group = (...words: string[]) => h('span', null, ...words.map((one) => h('b', { key: one }, one))), plain = (word: string) => h('span', null, h('i', null, word))
  await act(async () => root.render(h(BarContext.Provider, { value: { name, does, low: true } as Bar }, h(Head, { title: 'Orders' }, plain('one'), plain('two'), group('three', 'four')))))
  expect(page.textContent).toBe('onetwothreefour')
  expect(said.mock.calls.map((one) => String(one[0])).filter((one) => /same key/.test(one))).toEqual([])
  await act(async () => root.unmount()); said.mockRestore()
})

it('a longer name takes the smaller, two-line form when two presses stand beside it, and keeps its size beside one', async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  const name = document.createElement('div'), does = document.createElement('div'), root = createRoot(document.createElement('div')), press = (label: string) => h(Do, { key: label, icon: null, label })
  const draw = (...some: string[]) => act(async () => root.render(h(BarContext.Provider, { value: { name, does, low: true } as Bar }, h(Head, { title: 'Đào tạo nhân viên' }, ...some.map(press)))))
  await draw('Team', 'New')
  expect(does.querySelectorAll('button')).toHaveLength(2)
  expect(name.querySelector('h1')!.hasAttribute('data-long')).toBe(true)
  await draw('New')
  expect(name.querySelector('h1')!.hasAttribute('data-long')).toBe(false)
  await act(async () => root.unmount())
})
