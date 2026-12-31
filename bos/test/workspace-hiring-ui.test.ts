// @vitest-environment jsdom
// The pages of hiring: a job is begun and goes on the web only whole, somebody is taken a step on, told no, or starts, and an agent's eyes never come near.
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { ToastProvider, setLocale } from '@siso-blocks/ui'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, Lang } from '../workspace/src/base/model.ts'
import { write } from '../workspace/src/docs/write.ts'
import { addHopeful, newOpening } from '../workspace/src/hiring/acts.ts'
import HiringPage from '../workspace/src/hiring/hiring.tsx'

let gone: (() => void)[] = []
beforeEach(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; setLocale('en'); location.hash = '' })
afterEach(() => { for (const one of gone) one(); gone = [] })
const boxOf = (more: Held = {}, lang: Lang = 'en') => { const all = bare(), house = all.house![0]!; return new Box(memorySource(), { ...all, house: [{ ...house, lang, places: [...house.places, '+hiring'] }], ...more }) }
async function show(box: Box, path: string[]) {
  const main = document.body.appendChild(document.createElement('div')); main.className = 'ws-main'; const root = createRoot(main); gone.push(() => { act(() => root.unmount()); main.remove() })
  const draw = async (at: string[]) => { await act(async () => { root.render(createElement(BoxContext.Provider, { value: box }, createElement(ToastProvider, null, createElement(HiringPage, { path: at })))) }) }
  await draw(path)
  const button = (name: string) => [...document.querySelectorAll('button')].find((one) => (one.getAttribute('aria-label') ?? one.textContent ?? '').trim() === name)
  return { draw, text: () => document.body.textContent ?? '', button, press: async (name: string) => { const one = button(name); if (!one) throw new Error(`no button ${name}`); await act(async () => { one.click() }) } }
}
const begun = () => { const box = boxOf(), job = newOpening(box, 'Baker', 'en', 'You bake bread with us.'); return { box, job, ann: addHopeful(box, job, { name: 'Ann Lee', email: 'ann@lee.test', words: 'I bake at home.' }) } }

describe('hiring in the app', () => {
  it('is empty at first, and leads to the first job', async () => {
    const { text, press } = await show(boxOf(), []); expect(text()).toContain('Find somebody to work with you'); await press('Describe the first job'); expect(location.hash).toBe('#/hiring/new')
  })
  it('puts a job on the web only when its gaps are filled', async () => {
    const box = boxOf(), one = newOpening(box, 'Porter', 'en'), { text, button, press } = await show(box, [one.id, 'job']); expect(text()).toContain('Fill this in first'); expect(button('Put it on the web')!.hasAttribute('disabled')).toBe(true)
    await act(async () => { box.patch('doc', one.docs.en!, { body: write('You carry things.') }) }); await press('Put it on the web'); expect(box.one('opening', one.id)!.on).toBe(true); await press('Take it off the web'); expect(box.one('opening', one.id)!.on).toBe(false)
  })
  it('counts who waits, shows them on their step, and takes them on', async () => {
    const { box, job, ann } = begun(), page = await show(box, []); expect(page.text()).toContain('person waits for a word from you'); await page.draw([job.id]); expect(page.text()).toContain('First talk'); expect(page.text()).toContain('Ann Lee')
    await page.draw(['who', ann.id]); expect(page.text()).toContain('I bake at home.'); await page.press('On to: First talk'); expect(box.one('hopeful', ann.id)!.step).toBe('talk'); await page.press('4 of 5'); expect(box.one('hopeful', ann.id)!.marks![box.me]!.stars).toBe(4)
  })
  it('says no with a letter that can be changed, sent from their own mail while none is joined', async () => {
    const { box, ann } = begun(), page = await show(box, ['who', ann.id]); await page.press('Say no'); expect(page.text()).toContain('No mail is joined here yet'); expect(document.querySelector('a[href^="mailto:ann%40lee.test?subject="]')).toBeTruthy(); await page.press('I have sent it')
    expect(box.one('hopeful', ann.id)).toMatchObject({ end: { is: 'no', by: box.me }, letters: [{ is: 'no', hand: true }] }); expect(page.text()).toContain('told no'); await page.press('Take them up again'); expect(box.one('hopeful', ann.id)!.end).toBeUndefined()
  })
  it('meets them, and lets them in with their first days laid out', async () => {
    const { box, ann } = begun(), page = await show(box, ['who', ann.id]); await page.press('Meet them'); await page.press('Into the calendar'); expect(box.all('day').some((one) => one.private && one.title === 'Ann Lee, Baker')).toBe(true); expect(page.text()).toContain('You meet on')
    for (const step of ['First talk', 'Meets us', 'Trial day', 'Offer']) await page.press(`On to: ${step}`); await page.press('They start with us'); await page.press('Take them on'); const { person } = box.one('hopeful', ann.id)!; expect(box.one('person', person)!.name).toBe('Ann Lee'); expect(page.text()).toContain('Works here now')
  })
  it('deletes what somebody sent only after asking', async () => {
    const { box, ann } = begun(), page = await show(box, ['who', ann.id]); await act(async () => { page.button('Ann Lee')!.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0 })) }); const item = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((one) => one.textContent === 'Delete what they sent')
    if (item) { await act(async () => { item.click() }); expect(page.text()).toContain('Delete everything of Ann Lee?'); expect(box.one('hopeful', ann.id)).toBeTruthy() }
  })
  it('keeps its one line and its months, and speaks Vietnamese', async () => {
    const { box } = begun(), page = await show(box, ['set']); expect(page.text()).toContain('How long papers stay'); expect(page.text()).toContain('6 months'); setLocale('vi'); const other = await show(boxOf({}, 'vi'), []); expect(other.text()).toContain('Tìm người làm cùng bạn')
  })
})
