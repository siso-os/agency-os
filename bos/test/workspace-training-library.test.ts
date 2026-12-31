// @vitest-environment jsdom
import { act, createElement as h, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import {
  TrainingLibrary, applyTraining, emptyTraining, trainingView,
  type Action, type Lesson, type Member, type Training,
} from '../workspace/src/training/index.ts'

const member = (id: string, props: Partial<Member> = {}): Member =>
  ({ id, name: id, access: 'member', role: 'Cashier', team: 'Morning', email: '', ...props })
const people = [
  member('Owner', { access: 'owner', role: 'Owner' }), member('Lead', { role: 'Supervisor' }),
  member('An', { boss: 'Lead' }), member('Binh', { boss: 'Lead', team: 'Evening' }),
  member('Guest', { access: 'guest' }), member('Former', { left: 20 }),
]
const track = { code: 'SHOP', title: 'First shift', summary: 'Open the shop.' }
const lesson: Lesson = {
  code: 'OPEN-01', track: track.code, version: 1, title: 'Opening the till', summary: 'Check before serving.',
  role: 'Cashier', team: 'Morning', required: true, acknowledgment: true,
  steps: ['Count the float', 'Check daily stock'],
}
const start = applyTraining(emptyTraining(), people, 'Owner', { type: 'track', track })
const library = applyTraining(start, people, 'Lead', { type: 'publish', lesson })
const step = (index: number, version = 1, checked = true): Action => ({ type: 'step', code: lesson.code, version, index, checked })
const finish = (version = 1, acknowledged = true): Action => ({ type: 'finish', code: lesson.code, version, acknowledged })
const byAn = (data: Training, action: Action, now = 100) => applyTraining(data, people, 'An', action, now)

it('requires both assigned fields, supports either alone and keeps team results with the manager', () => {
  expect(trainingView(library, people, 'Binh').tracks).toEqual([])
  expect(trainingView(library, people, 'An').matrix).toEqual([])
  expect(trainingView(library, people, 'Lead').matrix.map(row => row.name)).toEqual(['An', 'Binh'])
  expect(trainingView(library, people, 'Owner').matrix).toHaveLength(4)
  expect(() => applyTraining(library, people, 'Binh', step(0))).toThrow('denied')
  for (const assignment of [{ role: undefined, team: 'Evening' }, { team: undefined, role: 'Cashier' }]) {
    const optional = { ...lesson, ...assignment, acknowledgment: false, required: false }
    let data = applyTraining(start, people, 'Owner', { type: 'publish', lesson: optional })
    for (const action of [step(0), step(1), finish(1, false)]) data = applyTraining(data, people, 'Binh', action)
    expect(trainingView(data, people, 'An').tracks[0]?.lessons[0]?.state).not.toBe('complete')
    expect(trainingView(data, people, 'Binh').tracks[0]?.lessons[0]?.state).toBe('complete')
  }
})

it.each(['An', 'Former', 'Guest', 'Unknown'])('refuses track creation, publication and edits by %s', id => {
  expect(() => applyTraining(emptyTraining(), people, id, { type: 'track', track })).toThrow('denied')
  expect(() => applyTraining(start, people, id, { type: 'publish', lesson })).toThrow('denied')
  expect(() => applyTraining(library, people, id, { type: 'publish', lesson: { ...lesson, version: 2 } })).toThrow('denied')
  if (id !== 'An') expect(trainingView(library, people, id).tracks).toEqual([])
})

it('refuses duplicate codes, missing assignments, bad steps and skipped versions', () => {
  expect(() => applyTraining(start, people, 'Lead', { type: 'track', track })).toThrow('duplicate')
  for (const change of [{}, { version: 3 }, { role: '', team: '' }, { steps: [] }, { steps: [' '] }, { track: 'missing' }]) {
    expect(() => applyTraining(library, people, 'Lead', { type: 'publish', lesson: { ...lesson, ...change } })).toThrow()
  }
  expect(() => byAn(library, step(-1))).toThrow('invalid')
  expect(() => byAn(library, step(2))).toThrow('invalid')
})

it('locks receipts per version, discards stale actions and requires a fresh checklist and acknowledgment', () => {
  const first = byAn(library, step(0), 10)
  expect(() => byAn(byAn(first, step(0)), finish())).toThrow('incomplete')
  const ready = byAn(first, step(1))
  expect(() => byAn(byAn(ready, step(0, 1, false)), finish())).toThrow('incomplete')
  expect(() => byAn(ready, finish(1, false))).toThrow('incomplete')
  const done = byAn(ready, finish(), 200)
  expect(done.attempts[0]).toMatchObject({ staff: 'An', startedAt: 10, completedAt: 200, acknowledgedVersion: 1 })
  expect(byAn(done, finish(), 300)).toBe(done)
  expect(byAn(done, step(0, 1, false))).toBe(done)
  const updated = applyTraining(done, people, 'Lead', { type: 'publish', lesson: { ...lesson, version: 2, steps: ['Check seals'] } })
  expect(trainingView(updated, people, 'Lead').matrix[0]?.cells[0]?.result?.state).toBe('refresh')
  expect(trainingView(updated, people, 'An').tracks[0]?.lessons[0]).toMatchObject({ state: 'refresh', current: undefined })
  expect(() => byAn(updated, step(0))).toThrow('stale')
  expect(() => byAn(updated, finish(2))).toThrow('incomplete')
  const refresh = byAn(updated, step(0, 2), 400)
  expect(() => byAn(refresh, finish(2, false))).toThrow('incomplete')
  const again = byAn(refresh, finish(2), 500)
  expect(again.attempts).toEqual([done.attempts[0], expect.objectContaining({ acknowledgedVersion: 2, completedAt: 500 })])
  expect(trainingView(again, people, 'Lead').matrix[0]?.cells[0]?.result?.state).toBe('complete')
})

let unmount: (() => void) | undefined
afterEach(() => { unmount?.(); vi.unstubAllGlobals() })
function mount(id: string, lang: 'en' | 'vi', initial = library) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const box = new Box(memorySource(), { ...bare({ lang }, { id }), person: people })
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  unmount = () => { act(() => root.unmount()); container.remove() }
  function Host() {
    const [data, update] = useState(initial)
    return h(TrainingLibrary, { data, onChange: update })
  }
  act(() => root.render(h(BoxContext.Provider, { value: box }, h(Host))))
  return container
}

it.each(['en', 'vi'] as const)('renders an assigned lesson in %s and records completion through the controls', lang => {
  const page = mount('An', lang)
  expect(page.textContent).toContain(lang === 'vi' ? 'Đào tạo nhân viên' : 'Staff training')
  expect(page.querySelector('nav')!.textContent).toContain('First shift')
  expect(page.querySelector('nav code')).toBeNull()
  expect([...page.querySelectorAll('code.notranslate[translate=no]')].map(node => node.textContent)).toEqual(['OPEN-01'])
  expect(page.querySelector('form, header button, table')).toBeNull()
  const button = page.querySelector<HTMLButtonElement>('footer button')!
  expect(button.textContent).toBe(lang === 'vi' ? 'Hoàn thành bài học' : 'Complete lesson')
  const checks = page.querySelectorAll<HTMLInputElement>('input[type=checkbox]')
  expect(checks).toHaveLength(3)
  for (const check of checks) {
    expect(button.disabled).toBe(true)
    act(() => check.click())
  }
  expect(button.disabled).toBe(false)
  act(() => button.click())
  expect(page.querySelector('[role=status]')?.textContent).toContain(lang === 'vi' ? 'Đã hoàn thành · v1' : 'Completed · v1')
})

it('publishes an edit from the manager form and shows refresh against only the assigned report', () => {
  const page = mount('Lead', 'en', byAn(byAn(byAn(library, step(0)), step(1)), finish()))
  const click = (label: string) => act(() => { [...page.querySelectorAll('button')].find(node => node.textContent === label)!.click() })
  click('Edit lesson')
  page.querySelector<HTMLInputElement>('[name=title]')!.value = 'New opening routine'
  click('Publish')
  expect(page.textContent).toContain('New opening routine')
  click('Team progress')
  expect(page.querySelector('thead')?.textContent).toContain('v2')
  expect([...page.querySelectorAll('tbody tr')].map(row => row.textContent)).toEqual([
    expect.stringMatching(/An.*Refresh needed/), expect.stringMatching(/Binh.*Not assigned/),
  ])
})
