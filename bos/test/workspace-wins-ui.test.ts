// @vitest-environment jsdom
// The wall explains where thanks go and offers every illustrated card in both languages.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, onTestFinished, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { MARKS } from '../workspace/src/wins/marks.ts'
import Wins from '../workspace/src/wins/wins.tsx'

it.each(['en', 'vi'] as const)('shows destinations, milestones and all eight cards in %s', lang => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  const box = new Box(memorySource(), bare({ lang })), chat = lang === 'en' ? 'Team chat' : 'nhóm chat'
  const host = document.createElement('div'), root = createRoot(host)
  onTestFinished(() => { act(() => root.unmount()); vi.unstubAllGlobals() })
  const page = (...path: string[]) => {
    act(() => root.render(h(BoxContext, { value: box }, h(Wins, { path }))))
    return host
  }
  const wall = page()
  expect(wall.querySelector('.ws-wins-intro')?.textContent).toContain(lang === 'en' ? 'cut-paper card' : 'thiệp cắt giấy')
  expect(wall.querySelector('.ws-hung-ask p')?.textContent).toContain(chat)
  const road = page('road').querySelector('.ws-wins-intro')?.textContent
  expect(road).toContain(lang === 'en' ? '2 weeks' : '2 tuần')
  expect(road).toContain(lang === 'en' ? '5 years' : '5 năm')
  const form = page('new')
  expect(form.querySelector<HTMLInputElement>('input[type="checkbox"]')?.checked).toBe(true)
  const options = [...form.querySelectorAll('.ws-thank-what button')]
  expect(options.map(button => button.querySelector('[data-card]')?.getAttribute('data-card'))).toEqual(MARKS.map(mark => mark.card))
  expect(options.map(button => button.textContent)).toEqual(MARKS.map(mark => mark[lang]))
  act(() => { box.drop('room', 'everyone') })
  expect(page().querySelector('.ws-hung-ask p')?.textContent).not.toContain(chat)
  expect(page('new').querySelector('input[type="checkbox"]')).toBeNull()
})
