// @vitest-environment jsdom
// UI checks for monthly AI limit unknown-cost display (Money & Costs) and the owner's one-place AgentRules page (EN & VI).
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { ToastProvider, setLocale } from '@siso-blocks/ui'
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, Job, Person } from '../workspace/src/base/model.ts'
import { Costs } from '../workspace/src/agents/costs.tsx'
import { AgentRules } from '../workspace/src/agents/may.tsx'
import { monthAt } from '../workspace/src/agents/purse.ts'
import { Money } from '../workspace/src/agents/purse.tsx'
import { setHouseStep, setStep } from '../workspace/src/agents/trust.ts'

afterEach(() => setLocale('en'))

const PERSON = (id: string, part: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: '', email: `${id}@team.test`, access: 'member', ...part })
const NOW = Date.parse('2026-12-23T11:00:00Z')

function drawn(box: Box, node: ReturnType<typeof createElement>): string {
  const into = document.createElement('div')
  const root = createRoot(into)
  act(() => root.render(createElement(ToastProvider, null, createElement(BoxContext.Provider, { value: box }, node))))
  const html = into.innerHTML
  act(() => root.unmount())
  return html
}

function makeBox(jobs: Job[] = [], uses: NonNullable<NonNullable<Held['house']>[number]['ai']>['uses'] = []): Box {
  const owner = PERSON('ann', { access: 'owner', name: 'Ann' })
  const start = bare({ name: 'Studio', currency: 'USD', lang: 'en', zone: 'UTC', ai: { uses } }, owner)
  const held: Held = {
    ...start,
    person: [
      ...start.person!,
      PERSON('scout', { name: 'Scout', agent: true, boss: 'ann' }),
      PERSON('quill', { name: 'Quill', agent: true, boss: 'ann' }),
    ],
    job: jobs,
    deed: [],
    bill: [],
    offset: [],
  }
  return new Box(memorySource(), held)
}

describe('AI limit and agent rules UI', () => {
  it('renders unknown cost as unknown, never as $0, on Money bar and Costs page', () => {
    const month = '2026-12'
    const box = makeBox(
      [{ id: 'j1', agent: 'scout', title: 'Check', by: 'ann', at: NOW, state: 'done', steps: [], lines: [], cost: 0, costUnknown: true }],
      [{ id: `${month}:helper`, month, kind: 'helper', cents: 0, micros: 0, many: 1, costUnknown: true }],
    )
    expect(monthAt(box, NOW)).toBe(month)

    const purseHtml = drawn(box, createElement(Money, { agent: null, now: NOW }))
    expect(purseHtml).toContain('Cost not known')
    expect(purseHtml).not.toContain('<b>$0</b>')

    const costsHtml = drawn(box, createElement(Costs, { path: [month] }))
    expect(costsHtml).toContain('not known')
    expect(costsHtml).not.toContain('<em>$0</em>')
  })

  it('renders the owner one-place AgentRules page in English and Vietnamese with overrides and reset', () => {
    const box = makeBox()
    setHouseStep(box, 'rows', 'asks')
    setStep(box, box.one('person', 'quill')!, 'rows', 'alone')

    const enHtml = drawn(box, createElement(AgentRules))
    expect(enHtml).toContain('Agent rules')
    expect(enHtml).toContain('Reset to safe defaults')
    expect(enHtml).toContain('Follow defaults')
    expect(enHtml).toContain('Money out, invoices and bills')
    expect(enHtml).toContain('Messages to customers')
    expect(enHtml).toContain('Deleting records')
    expect(enHtml).toContain('People and rights')

    box.patch('house', 'house', { lang: 'vi' })
    setLocale('vi')
    const viHtml = drawn(box, createElement(AgentRules))
    expect(viHtml).toContain('Quyền trợ lý')
    expect(viHtml).toContain('Về mặc định an toàn')
    expect(viHtml).toContain('Theo quy tắc chung')
  })
})
