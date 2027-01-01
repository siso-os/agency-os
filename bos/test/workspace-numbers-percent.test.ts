// @vitest-environment happy-dom
// origin: siso build. A share says its percent sign once: once to whoever looks at it and once to whoever hears it. Both stand in the page beside each other
// (the digits that roll are hidden from a screen reader), so text taken off the page whole reads "100%…%" although nobody ever sees or hears two.
import { act, createElement as h, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { compile } from 'tailwindcss'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@siso-blocks/bos/ui'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { ModulesContext } from '../workspace/src/modules.tsx'
import type { Held, Lang, Question } from '../workspace/src/base/model.ts'
import { Head } from '../workspace/src/numbers/card.tsx'
import { answerTo } from '../workspace/src/numbers/facts.ts'
import { Roll } from '../workspace/src/numbers/roll.tsx'
import { agency } from '../workspace/src/sample/agency/open.ts'

vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
afterEach(() => { vi.useRealTimers(); document.body.innerHTML = '' })
const times = (text: string | null | undefined) => (text ?? '').split('%').length - 1
const draw = async (node: ReactNode, box?: Box) => {
  const host = document.body.appendChild(document.createElement('div')), root = createRoot(host)
  await act(async () => root.render(box ? h(ToastProvider, null, h(BoxContext.Provider, { value: box }, h(ModulesContext.Provider, { value: [] }, node))) : node))
  return host
}
/** What the eye gets, without the strip of ten digits behind each figure, and what the ear gets. */
const both = (host: HTMLElement) => {
  const roll = host.querySelector('.ws-num-roll')!, seen = roll.querySelector('[aria-hidden="true"]')!, heard = roll.querySelector('.sr-only')!
  return { heard: heard.textContent!, seen: [...seen.children].map((one) => (one.tagName === 'I' ? (one as HTMLElement).style.getPropertyValue('--d') : one.textContent)).join(''), parts: roll.children.length }
}

describe('a percent sign stands once', () => {
  it.each(['0%', '7.5%', '100%', '1,250%'])('%s, seen and heard', async (text) => {
    expect(both(await draw(h(Roll, { text })))).toEqual({ heard: text, seen: text, parts: 2 })
  })
  it.each(['en', 'vi'] as Lang[])('on a card of the reports, in %s', async (lang) => {
    vi.useFakeTimers({ toFake: ['Date'] }).setSystemTime(new Date(2026, 9, 7, 15, 20))
    const held = agency({}) as Held, box = new Box(memorySource(), { ...held, house: held.house!.map((one) => ({ ...one, lang })) })
    for (const ask of [{ of: 'checks', figure: 'share' }, { of: 'checks', figure: 'share', step: 'week' }] as Question[]) {
      const said = both(await draw(h(Head, { answer: answerTo(box, ask)! }), box))
      expect(said.heard).toMatch(/^\d[\d.,]*%$/); expect(said.seen).toBe(said.heard); expect([times(said.heard), times(said.seen)]).toEqual([1, 1])
    }
  })
  it('what is there for the ear is kept out of sight', async () => {
    const { build } = await compile('@tailwind utilities;'), rule = build(['sr-only']).match(/\.sr-only\s*\{([^}]*)\}/)?.[1] ?? ''
    expect(rule).toMatch(/position:\s*absolute/); expect(rule).toMatch(/overflow:\s*hidden/); expect(rule).toMatch(/clip-path:\s*inset\(50%\)/)
  })
})
