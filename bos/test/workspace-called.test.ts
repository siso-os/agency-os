// @vitest-environment jsdom
// Everywhere a colleague is named in short, it is by the word people use for them: the last one of a Vietnamese name, the first one of an English one.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Gate, Held, Leave, Person, Row, Table } from '../workspace/src/base/model.ts'
import type { Ask } from '../workspace/src/modules.tsx'
import { WaitsFor } from '../workspace/src/people/who.tsx'
import { namesIn } from '../workspace/src/talk/draft.ts'
import { hold } from '../workspace/src/yes/hold.ts'
import { onlyYou } from '../workspace/src/yes/only.ts'
import { ifYes, queueOf } from '../workspace/src/yes/queue.ts'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
const PERSON = (id: string, name: string, part: Partial<Person> = {}): Person => ({ id, name, role: '', team: '', email: `${id}@team.test`, access: 'member', ...part })
const DUC = PERSON('duc', 'Trần Văn Đức', { access: 'owner' }), NORA = PERSON('nora', 'Nora Ellis', { access: 'owner' }), HOA = PERSON('hoa', 'Phạm Thị Hoa', { boss: 'duc' })
const LEAVE = { id: 'l1', who: 'hoa', from: '2027-01-04', until: '2027-01-05', kind: 'holiday', state: 'asked', by: 'hoa', at: 1 } as unknown as Leave
const boxOf = (part: Held = {}) => { const held = bare({ lang: 'vi' }, DUC); const box = new Box(memorySource(), { ...held, person: [DUC, NORA, HOA], ...part }); box.me = 'duc'; return box }

describe('a colleague named in short', () => {
  it('is Đức and Nora where a yes is waited for, and not a family name', () => {
    const host = document.createElement('div'), root = createRoot(host)
    act(() => root.render(h(BoxContext.Provider, { value: boxOf() }, h(WaitsFor, { who: ['duc', 'nora'] }))))
    expect(host.textContent).toMatch(/Chờ Đức hoặc Nora$/); act(() => root.unmount())
  })
  it('is so in the sentence the server answers with', () => {
    const goods = { id: 'goods', name: 'Hàng', one: 'món', icon: 'Table2', order: 1, by: 'duc', at: 0, views: [], fields: [{ id: 'name', name: 'Tên', type: 'text' }, { id: 'price', name: 'Giá', type: 'number' }] } as Table
    const tea: Row = { id: 'tea', table: 'goods', order: 1, values: { name: 'Trà', price: 40 }, by: 'duc', at: 1, made: 1 }, gate: Gate = { id: 'g', on: 'row', table: 'goods', does: 'change', fields: ['price'], who: 'owner', by: 'duc', at: 1 }
    const now: Row = { ...tea, values: { ...tea.values, price: 55 }, by: 'hoa' }, box = boxOf({ table: [goods], row: [tea], gate: [gate] })
    expect(hold(box, 'hoa', [{ id: 'c', of: 'row', item: 'tea', was: tea, now, by: 'hoa', at: 2 }], undefined, 2)?.words).toBe('Việc này chờ Đức hoặc Nora duyệt.')
  })
  it('is so under a question, for whoever says yes', () => {
    const box = boxOf({ leave: [LEAVE] }), ask = { id: 'l1', of: 'time', title: 'Nghỉ', by: 'hoa', at: 1, href: '#/time', icon: null, yes: { label: 'Duyệt', run: () => {} } } as unknown as Ask & { of: string }
    expect(onlyYou(box, [ask], 'vi').map((one) => one.why)).toEqual(['Hoa do bạn quản lý'])
    expect(ifYes(box, queueOf(box, [ask], 'vi', 2).mine[0]!, 'vi')).toBe('Những ngày này được nghỉ, Hoa sẽ được báo.')
  })
  it('is found by that word in a message, and by the first word too', () => {
    const all = [DUC, NORA, HOA]
    expect(namesIn('@Hoa ơi', {}, all)).toContain('person:hoa'); expect(namesIn('@Trần ơi', {}, all)).toContain('person:duc'); expect(namesIn('@Nora hello', {}, all)).toContain('person:nora')
  })
})

/** Names of people outside the shop, and words somebody typed that are looked up by a name: not what a colleague is called. */
const OTHER = ['partners/card.tsx', 'partners/days.ts', 'partners/engine.ts', 'partners/known.ts', 'partners/one.tsx', 'partners/waits.ts', 'reach/card.tsx', 'reach/steps.ts', 'reach/steps.tsx', 'quests/sentence.ts', 'screens/read.ts', 'care/may.ts', 'trade/mine.ts']
/** Still by the first word, each in a file that somebody else had open on 30 December. Take one out when you mend it; none may come in. */
const LEFT = ['after/new-visit.tsx', 'calendar/clocks.tsx', 'calendar/parts.tsx', 'cover/account.tsx', 'debts/limit-say.ts', 'flow/case.tsx', 'goods-prices/deal.tsx', 'home/asks.tsx', 'home/helper.tsx', 'home/sentence.ts', 'inbox/inbox.tsx', 'live/here.tsx', 'money/paper.tsx', 'outside/pages.ts', 'paper/edition.ts', 'paper/paper.tsx', 'pay/week.tsx', 'roles/may.tsx', 'roles/roles.tsx', 'roles/second.tsx', 'roles/sees.ts', 'rota/asks.ts', 'rota/team.tsx', 'shows/floor.tsx', 'talent/space.tsx', 'talk/all.tsx', 'talk/later.tsx', 'then/bar.tsx', 'time/off.tsx', 'time/right.tsx', 'tour/use.ts']
it('no other file takes the first word of a name for what somebody is called', () => {
  const src = join(import.meta.dirname, '../workspace/src'), first = /\.name(?:\.trim\(\))?!?\.split\((?:' '|\/\\s\+?\/)\)\[0\]/
  const found = readdirSync(src, { recursive: true, encoding: 'utf8' }).map((one) => one.replaceAll('\\', '/')).filter((one) => /\.tsx?$/.test(one) && !one.startsWith('sample/') && first.test(readFileSync(join(src, one), 'utf8')))
  expect(found.filter((one) => !OTHER.includes(one) && !LEFT.includes(one)), 'say `called(person)` from base/called.ts').toEqual([])
})
