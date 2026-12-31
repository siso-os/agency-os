// @vitest-environment jsdom
import { createElement as h } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { House, Person } from '../workspace/src/base/model.ts'
import { Room } from '../workspace/src/retainer/room.tsx'

it('renders the capacity stepper outside <p> without HTML nesting warnings', () => {
  const err = vi.spyOn(console, 'error').mockImplementation(() => {})
  const box = new Box(memorySource(), {
    house: [{ id: 'house', name: 'H', look: 'plain', mode: 'light', currency: 'GBP', zone: 'UTC', lang: 'en', ground: '', places: [], me: 'own' } as House],
    person: [{ id: 'own', name: 'Claire', role: 'Director', team: '', email: '', access: 'owner' } as Person],
  })
  const host = document.createElement('div'), root = createRoot(host)
  try {
    flushSync(() => root.render(h(BoxContext, { value: box }, h(Room, { today: '2026-12-16' }))))
    expect(host.querySelector('.ws-ret-fits p .kit-qty, .ws-ret-fits p div')).toBeNull()
    expect(host.querySelector('.ws-ret-fits .kit-qty')).not.toBeNull()
    expect(err.mock.calls.map((args) => args.join(' '))).toEqual([])
  } finally {
    root.unmount()
    err.mockRestore()
  }
})
