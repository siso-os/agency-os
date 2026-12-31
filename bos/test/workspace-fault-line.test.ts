// @vitest-environment jsdom
// One line for a thing that is wrong: what it is, what was tried, who has it, one button. In both languages.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { setLocale, ToastProvider } from '@siso-blocks/ui'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import type { Source } from '../workspace/src/base/model.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Fault } from '../workspace/src/watch/fault.tsx'
import type { Wrong } from '../workspace/src/watch/names.ts'

const MINUTE = 60_000, now = Date.now()
let at: HTMLElement, root: ReturnType<typeof createRoot>
beforeEach(() => { setLocale('en'); at = document.body.appendChild(document.createElement('div')); root = createRoot(at) })
afterEach(async () => { await act(async () => { root.unmount() }); at.remove() })
const wrong = (more: Partial<Wrong> = {}): Wrong => ({ id: 'job.lists', kind: 'jobs', level: 'morning', name: ['Price lists', 'Bảng giá'], line: ['It did not work', 'Chưa chạy được'], page: 'settings/runs', since: now - 20 * MINUTE, times: 1, next: now, job: 'lists', ...more })
const again = (ago: number, next = now + 5 * MINUTE) => ({ does: 'again' as const, at: now - ago * MINUTE, ended: now - ago * MINUTE + 1000, came: 'no' as const, next })
async function show(one: Wrong, lang: 'en' | 'vi' = 'en') {
  const kept = bare({}, { id: 'ann', name: 'Ann Lee' }), box = new Box(memorySource() as Source, { ...kept, house: kept.house!.map((each) => ({ ...each, lang })) }), did: string[] = []
  await act(async () => { root.render(h(ToastProvider, null, h(BoxContext, { value: box }, h('ul', null, h(Fault, { one, first: true, busy: false, onSeen: () => { did.push('seen') }, onAgain: () => { did.push('again') } }))))) })
  return { did, text: at.textContent!, buttons: [...at.querySelectorAll('button')], end: at.querySelector('[data-end]')! }
}

it('the same thing tried three times is one step with a number, and it says when it tries next', async () => {
  const { text, buttons, end } = await show(wrong({ tried: [again(15), again(10), again(5)], has: { kind: 'machine' } }))
  expect(at.querySelectorAll('.ws-climb li')).toHaveLength(2); expect(text).toContain('3 times'); expect(end.textContent).toMatch(/^Tries by itself.*next try/); expect(buttons).toHaveLength(1)
})
it('it waits for a person until they say they have it, and the one button changes with it', async () => {
  const tried = [again(15), { does: 'person' as const, at: now - MINUTE, next: now, who: 'ann' }], has = { kind: 'person' as const, who: 'ann' }
  const before = await show(wrong({ tried, has })); expect(before.end.textContent).toContain('Waits for you'); expect(before.text).not.toContain('You have it'); expect(before.buttons.map((one) => one.textContent)).toEqual(['I take it']); await act(async () => { before.buttons[0]!.click() }); expect(before.did).toEqual(['seen'])
  const after = await show(wrong({ tried, has, seen: { by: 'ann', at: now } })); expect(after.end.textContent).toContain('You have it'); expect(after.buttons.map((one) => one.textContent)).toEqual(['Try it now'])
})
it('nobody has it is said out loud', async () => { expect((await show(wrong())).end.textContent).toBe('Nobody has it yet') })
it('it tells what helped the last time, and nothing where nothing of ours did', async () => {
  expect((await show(wrong({ before: { at: now, by: 'again', tried: 2 } }))).text).toContain('Last time: running it again helped'); expect((await show(wrong({ before: { at: now, tried: 2 } }))).text).not.toContain('Last time')
})
it('in Vietnamese no English word is left', async () => { const { text } = await show(wrong({ tried: [again(15), again(5)], has: { kind: 'machine' }, before: { at: now, by: 'again', tried: 1 } }), 'vi'); expect(text).toContain('Bảng giá'); expect(text).not.toMatch(/\b(times|last|Tries|next|since|take|helped|It)\b/i) })
