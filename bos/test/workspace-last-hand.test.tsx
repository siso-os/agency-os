// @vitest-environment jsdom
// Who had a thing last stands on its page once, and only an agent's name leads to what it did.
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it } from 'vitest'
import { LastHand, WhoDid } from '../workspace/src/agents/who-did.tsx'
import { bare } from '../workspace/src/bare.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import type { Data } from '../workspace/src/base/model.ts'

it('says it once: under the title when an agent was last, below when somebody came after it', async () => {
  const data = bare({ name: 'Example', lang: 'en' }) as Data
  data.person.push({ id: 'bob', name: 'Bob' } as never, { id: 'scout', name: 'Scout', agent: true, boss: 'bob' } as never)
  const row = { id: 'roof', table: 'jobs', order: 1, values: {}, by: 'scout', at: 3, made: 1 }
  data.job = [{ id: 'a', agent: 'scout', title: 'Look at the roof', by: 'bob', at: 2, state: 'done', steps: [], lines: [] }] as never
  data.deed = [{ id: 'd', by: 'scout', at: 3, tool: 'put_rows', state: 'done', told: '', job: 'a', changes: [{ id: 'c', of: 'row', item: 'roof', was: row, now: row, by: 'scout', at: 3 }] }] as never
  const box = new Box(memorySource(data), data), el = document.createElement('div'), root = createRoot(el)
  const show = (by: string) => act(async () => root.render(<BoxContext value={box}><LastHand of="row" id="roof" by={box.one('person', by)!} at={3} word="changed" /><WhoDid of="row" id="roof" above={by} /></BoxContext>))
  await show('scout'); expect([...el.querySelectorAll('a')].map((one) => one.getAttribute('href'))).toEqual(['#/agents/a']); expect(el.textContent).toMatch(/^Scout changed /)
  await show('bob'); expect(el.textContent).toMatch(/Bob changed /); expect(el.querySelectorAll('a')).toHaveLength(1); expect(el.querySelector('.ws-who-did')?.textContent).toContain('Look at the roof')
  await act(async () => root.unmount())
})
