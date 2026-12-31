// @vitest-environment jsdom
// Friday cards: opens a deal in both languages, is registered in the workspace, and enforces its server rules.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it } from 'vitest'
import { modulesFor } from '../workspace/src/all.tsx'
import { HOUSE } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { KINDS, type Person } from '../workspace/src/base/model.ts'
import { judge, sees } from '../workspace/src/server/sight.ts'
import FridayCard from '../workspace/src/deck/home.tsx'
import Deck from '../workspace/src/deck/deck.tsx'

import { choose, deal, finish, opening } from '../workspace/src/deck/deal.ts'
import { DAY } from '../workspace/src/base/clock.ts'
import { shop } from '../workspace/src/sample/shop/open.ts'
import { readyRules } from '../workspace/src/rules/ready.ts'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

let cleanup = async () => {}
afterEach(async () => { await cleanup(); cleanup = async () => {} })

const person = (id: string, access: Person['access'] = 'member'): Person => ({
  id, name: id, role: '', team: '', email: `${id}@example.com`, access,
})

const makeBox = (lang: 'en' | 'vi') => new Box(memorySource(), {
  house: [{ ...HOUSE, zone: 'UTC', lang, me: 'ann' }],
  person: [person('ann', 'owner'), person('bob', 'member'), person('gus', 'guest')],
})

it('registers the page and its decisions in the workspace', () => {
  expect(KINDS).toContain('deck')
  expect(modulesFor('en').find((one) => one.id === 'deck')?.label).toBe("Friday cards")
  expect(modulesFor('vi').find((one) => one.id === 'deck')?.label).toBe("Thẻ thứ Sáu")
})

it('opens a deal in English and Vietnamese', async () => {
  for (const [lang, title, empty] of [['en', "Friday cards", 'Turn them over'], ['vi', "Thẻ thứ Sáu", 'Lật thẻ']] as const) {
    const box = makeBox(lang), host = document.body.appendChild(document.createElement('div')), root = createRoot(host)
    cleanup = async () => { await act(async () => root.unmount()); host.remove() }
    await act(async () => { root.render(h(BoxContext, { value: box }, h(FridayCard), h(Deck))) })
    expect(host.textContent).toContain(title)
    expect(host.textContent).toContain(empty)
    const press = async (selector: string) => act(async () => host.querySelector<HTMLButtonElement>(selector)!.click())
    expect(host.querySelector('.ws-sc b')?.textContent).toBe(lang === 'en' ? '3 automations ready' : '3 quy tắc sẵn sàng')
    expect(host.querySelector('.fd-intro')?.textContent).toContain(lang === 'en' ? 'Automations' : 'Tự động hoá')
    await press('.fd-all summary')
    expect(host.querySelector('.fd-all[open] summary')?.textContent).toContain('12')
    expect(host.querySelectorAll('.fd-all li .fd-preview')).toHaveLength(12)
    expect(host.querySelectorAll('.fd-all [data-status="table"]')).toHaveLength(3)
    expect(host.querySelectorAll('.fd-all [data-card]')).toHaveLength(12)
    await press('.fd-seat')
    const preview = host.querySelector('.fd-says dl')!
    expect([...preview.querySelectorAll('dt')].map(term => term.textContent)).toEqual(lang === 'en' ? ['When', 'Does'] : ['Khi', 'Thì'])
    expect(host.querySelector('.fd-says button')?.textContent).toContain(lang === 'en' ? 'Turn on' : 'Bật')
    await press('.fd-says button')
    expect(box.all('rule')).toHaveLength(1)
    expect(host.querySelector('.ws-sc')).toBeNull()
    expect(host.querySelector('.fd-hired dl')?.textContent).toBe(preview.textContent)
    expect(host.querySelector('.fd-hired a')?.getAttribute('href')).toBe('#/rules/' + box.all('rule')[0]!.id)
    expect(host.querySelectorAll('.fd-all [data-status="active"]')).toHaveLength(1)
    expect(host.querySelectorAll('.fd-all [data-status="table"]')).toHaveLength(0)
    await press('.fd-hired .fd-quiet')
    expect(box.all('rule')).toHaveLength(0)
    await cleanup(); cleanup = async () => {}
  }
})

it('lets team members see deck while hiding it from guests', () => {
  const box = makeBox('en'), item = { id: 'one', title: 'First', by: 'bob', at: 1 }
  expect(sees(box, 'bob', 'deck', item)).toBe(true)
  expect(sees(box, 'gus', 'deck', item)).toBe(false)
  expect(judge(box, 'bob', { of: 'deck', was: null, now: item })).toBe('owner')
  expect(judge(box, 'ann', { of: 'deck', was: null, now: item })).toBe('name')
})

const friday = Date.parse('2026-12-25T15:00Z')
it('counts only the past week, deterministically, excluding an equivalent hand-made rule', () => {
  const box = makeBox('en')
  for (const [i, hours] of [1, 2, 3, 8, -1].entries()) {
    box.put('turn', { id: String(i), thread: 'one', by: '', words: 'Hi', way: 'in', at: friday - hours * DAY + 8 * 3600000 })
  }
  const draw = () => deal(box, friday, 'en').cards.map(({ id, n, why }) => ({ id, n, why }))
  expect(draw()).toEqual(draw())
  expect(draw()).toHaveLength(3)
  expect(draw()[0]).toMatchObject({ id: 'closed', n: 3 })
  expect(draw()[0]?.why).toContain('3')
  expect(draw()[1]?.why).toBe('')
  expect(deal(box, friday, 'vi').cards[0]?.why).toContain('3 tin nhắn')
  const rule = readyRules(box, 'vi', '2026-12-01').find(r => r.id === 'closed')!.rule
  box.put('rule', { ...rule, id: 'manual', by: 'ann', at: 1, since: 1, tests: [], on: true })
  expect(draw().some(c => c.id === 'closed')).toBe(false)
  expect(deal(box, friday, 'en').catalogue.find(c => c.id === 'closed')).toMatchObject({ status: 'active', rule: { id: 'manual' } })
})
it('takes one live rule, blocks a second choice, and undoes both records together', () => {
  const box = makeBox('en'), { week, cards } = deal(box, friday, 'en')
  const taken = choose(box, friday, 'en', week.id, cards[0]!.id)!
  expect(box.one('rule', taken.rule)?.on).toBe(true)
  expect(choose(box, friday, 'en', week.id, cards[1]!.id)).toBeUndefined()
  expect(box.all('rule')).toHaveLength(1)
  expect(box.undo()).toBe('done')
  expect(box.all('rule')).toHaveLength(0)
  expect(box.all('deck')).toHaveLength(0)
})
it('guards against member picks, stale deals and skipped weeks', () => {
  const box = makeBox('en'), { week, cards } = deal(box, friday, 'en')
  box.me = 'bob'
  expect(choose(box, friday, 'en', week.id, cards[0]!.id)).toBeUndefined()
  box.me = 'ann'
  choose(box, friday, 'en', week.id)
  expect(deal(box, friday + DAY, 'en').cards).toHaveLength(0)
  expect(choose(box, friday + 21 * DAY, 'en', week.id)).toBeUndefined()
  expect(deal(box, friday + 21 * DAY, 'en').week.id).toBe('2027-01-15')
  expect(box.all('deck')).toHaveLength(1)
})
it('opens on the house clock, including a holiday', () => {
  const house = { ...HOUSE, zone: 'Asia/Ho_Chi_Minh', hours: { from: '09:00', until: '18:00', soon: 60, days: [4,5,6], other: { '2026-12-26': null } } }
  // A shop that is open from Thursday to Saturday gets its cards on Friday; closed on a Friday, on the last open day before it.
  expect(opening(house, friday).at).toBe(friday - 7 * 3600000)
  expect(opening(house, friday).next).toBe(friday + 7 * DAY - 7 * 3600000)
  const shut = { ...house, hours: { ...house.hours, other: { '2026-12-25': null } } }
  expect(opening(shut, friday).at).toBe(friday - DAY - 7 * 3600000)
  const weekend = { ...house, hours: { ...house.hours, days: [6, 0], other: undefined } }
  expect(opening(weekend, friday + 2 * DAY).at).toBe(friday + DAY - 7 * 3600000)
})
it('reports completed work and follows the ordinary rule switch', () => {
  const box = makeBox('en'), { week, cards } = deal(box, friday, 'en')
  const taken = choose(box, friday, 'en', week.id, cards[0]!.id)!
  const rule = box.one('rule', taken.rule)!
  expect(deal(box, friday + 7 * DAY, 'en').report?.before).toBe(0)
  for (let i = 0; i <= 10; i++) box.put('ran', { id: String(i), rule: rule.id, at: friday + i, did: [{ id: 'step', do: 'tell', wrong: i === 10 }] })
  box.put('rule', { ...rule, on: false })
  const next = deal(box, friday + 7 * DAY, 'en')
  expect(next.catalogue.find(c => c.id === taken.helper)?.status).toBe('paused')
  expect(next.report?.latest).toEqual({ at: friday + 10, state: 'failed' })
  expect(next.report).toMatchObject({ before: 10, finish: 'bronze', rule: { on: false } })
  expect(next.cards.some(c => c.id === taken.helper)).toBe(false)
  expect([9, 10, 50, 250].map(finish)).toEqual(['plain', 'bronze', 'silver', 'gold'])
})
it('gives the made-up shop a crew out of what its rules really did, hired before the first of it', async () => {
  for (const now of [Date.parse('2026-12-30T12:00Z'), Date.parse('2027-03-12T17:30Z')]) {
    const held = await shop({ now }), rules = new Map(held.rule!.map((one) => [one.id, one]))
    expect(new Set(held.deck!.map((one) => one.id)).size).toBe(held.deck!.length)
    for (const one of held.deck!) {
      expect(rules.get(one.rule!)?.on).toBe(true)
      expect(held.ran!.filter((ran) => ran.rule === one.rule && ran.at < one.at)).toEqual([])
    }
    const { crew, report, cards } = deal(new Box(memorySource(), held as never), now, 'en')
    expect(crew).toHaveLength(5)
    expect(crew.find((one) => one.id === 'monday')).toMatchObject({ finish: 'silver' })
    expect(report?.id).toBe('bad-asked')
    expect(cards).toHaveLength(3)
  }
})

it('previews the actual language of trigger words and only promises configured actions', () => {
  const box = makeBox('vi')
  const read = (id: string) => deal(box, friday, 'en').catalogue.find(c => c.id === id)!
  expect(read('urgent').when).toContain('gấp, hỏng, sập')
  expect(read('low-third-time').status).toBe('setup')
  expect(read('late-bill').does).not.toContain('draft')
  expect(read('bad-asked').does).not.toContain('chat')
  box.put('person', { ...person('agent'), agent: true })
  box.put('room', { id: 'everyone', name: 'Everyone', kind: 'room', order: 1, people: ['ann'], read: {} })
  expect(read('late-bill').does).toContain('draft for review')
  expect(read('bad-asked').does).toContain('chat')
  expect(read('joins').does).not.toContain('checklist')
})

it('shows the real run result as the installed rule progresses, only for the owner', async () => {
  const box = makeBox('en'), now = Date.now(), { week, cards } = deal(box, now, 'en')
  const rule = choose(box, now, 'en', week.id, cards[0]!.id)!.rule!
  const host = document.createElement('div'), root = createRoot(host)
  cleanup = async () => { await act(async () => root.unmount()) }
  const render = () => act(async () => { root.render(h(BoxContext, { value: box }, h(Deck))) })
  await render()
  expect(host.querySelector('.fd-hired')?.textContent).toContain('Waiting for the first trigger')
  await act(async () => { box.put('ran', { id: 'run', rule, at: Date.now(), state: 'waiting', did: [] }) })
  expect(host.querySelector('.fd-activity')?.textContent).toContain('Waiting')
  await act(async () => { box.patch('ran', 'run', { state: 'done', did: [{ id: 'one', do: 'tell', state: 'done' }] }) })
  expect(host.querySelector('.fd-activity')?.textContent).toContain('Completed · 1')
  box.me = 'bob'
  await render()
  expect(host.querySelector('.fd-activity')).toBeNull()
})
