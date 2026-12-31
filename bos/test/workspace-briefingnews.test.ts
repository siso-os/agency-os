// @vitest-environment jsdom
// News as somebody sees it: nothing before a pick, each state of the page, the choice, Home, the morning paper, both languages, and who may do what.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { modulesFor } from '../workspace/src/all.tsx'
import { HOUSE } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, Person } from '../workspace/src/base/model.ts'
import Briefingnews from '../workspace/src/briefingnews/briefingnews.tsx'
import { choicesOf } from '../workspace/src/briefingnews/choices.ts'
import NewsHere from '../workspace/src/briefingnews/here.tsx'
import type { NewsPick, NewsStory } from '../workspace/src/briefingnews/kinds.ts'
import { MOST_OWN } from '../workspace/src/briefingnews/list.ts'
import { newsSample } from '../workspace/src/briefingnews/sample.ts'
import { outsideOf } from '../workspace/src/briefingnews/view.ts'
import { FEW } from '../workspace/src/own/block.ts'
import { editionOf } from '../workspace/src/paper/edition.ts'
import { judge, sees } from '../workspace/src/server/sight.ts'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
let cleanup = async () => {}
afterEach(async () => { await cleanup(); cleanup = async () => {}; setLocale('en') })

const now = Date.now(), MINUTE = 60_000
const person = (id: string, access: Person['access'] = 'member', part: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: '', email: `${id}@example.com`, access, ...part })
const pick = (part: Partial<NewsPick> = {}): NewsPick => ({ id: 'house', picks: ['en-business'], off: [], own: [], by: 'ann', at: 1, ...part })
const story = (n: number, part: Partial<NewsStory> = {}): NewsStory => ({ id: `en-business-npr-${n}`, source: 'en-business-npr', subject: 'en-business', from: 'NPR', head: `Story ${n}`, text: `Text ${n}`, at: now - n * MINUTE, href: `https://paper.example/${n}`, got: now, ...part })
const makeBox = (held: Held = {}, lang: 'en' | 'vi' = 'en', me = 'ann', places = ['+briefingnews']) => { setLocale(lang); const box = new Box(memorySource(), { house: [{ ...HOUSE, lang, me, places }], person: [person('ann', 'owner'), person('bob'), person('gus', 'guest'), person('bot', 'member', { agent: true })], ...held }); box.me = me; return box }
const show = async (box: Box, view = h(Briefingnews, { path: [] as string[] })) => { await cleanup(); const host = document.body.appendChild(document.createElement('div')), root = createRoot(host); cleanup = async () => { await act(async () => root.unmount()); host.remove() }; await act(async () => { root.render(h(BoxContext, { value: box }, view)) }); return host }
const press = async (one: Element | null | undefined) => { expect(one).toBeTruthy(); await act(async () => { (one as HTMLElement).click() }) }
const named = (host: Element, text: string) => [...host.querySelectorAll('button, a')].find((one) => (one.getAttribute('aria-label') ?? one.textContent)?.includes(text))
const heads = (host: Element) => [...host.querySelectorAll('.ws-nw-story div > :is(a, b)')].map((one) => one.textContent)
const got = (part = {}) => [{ id: 'house', went: { 'en-business-npr': { at: now, good: now, ...part } } }]

describe('the page', () => {
  it('is a module of its own beside our newsletters, and off until somebody turns it on', () => {
    const all = modulesFor('en'); expect(all.find((one) => one.id === 'briefingnews')?.label).toBe('News'); expect(all.find((one) => one.id === 'news')?.label).toBe('Newsletters'); expect(modulesFor('vi').find((one) => one.id === 'briefingnews')?.label).toBe('Tin tức'); expect(FEW.has('briefingnews')).toBe(true)
  })
  it('says in both languages that nothing is picked, and offers the choice to an owner only', async () => {
    expect((await show(makeBox())).textContent).toContain('No news picked yet'); expect((await show(makeBox({}, 'vi'))).textContent).toContain('Chưa chọn tin nào')
    const host = await show(makeBox({}, 'en', 'bob')); expect(host.textContent).toContain('An owner picks the subjects'); expect(named(host, 'Pick subjects')).toBeUndefined()
  })
  it('shows a story with its headline, source, time and a press that opens the original', async () => {
    const box = makeBox({ newspick: [pick()], newsstory: [story(2), story(1)], newsgot: got() }), host = await show(box), link = host.querySelector<HTMLAnchorElement>('.ws-nw-story a')!
    expect(heads(host)).toEqual(['Story 1', 'Story 2']); expect(link.href).toBe('https://paper.example/1'); expect(link.target).toBe('_blank'); expect(link.rel).toContain('noopener'); expect(link.getAttribute('referrerpolicy')).toBe('no-referrer')
    expect(host.textContent).toContain('NPR'); expect(host.querySelector('time')?.dateTime).toBe(new Date(now - MINUTE).toISOString()); expect(host.textContent).toContain('Last fetched at'); expect(host.querySelector('img')).toBeNull()
  })
  it('knows what is read, for one person alone', async () => {
    const box = makeBox({ newspick: [pick()], newsstory: [story(1), story(2)], newsgot: got() }), host = await show(box)
    await press(named(host, 'Mark as read: Story 1')); expect(box.one('newsread', 'ann')?.ids).toEqual(['en-business-npr-1'])
    await press(named(host, 'Not read')); expect(heads(host)).toEqual(['Story 2']); await press(named(host, 'Mark all as read')); expect(host.textContent).toContain('You have read it all')
  })
  it('draws words of a feed as words, and never a link that runs something', async () => {
    const host = await show(makeBox({ newspick: [pick()], newsstory: [story(1, { head: '<img src=x onerror=alert(1)>', href: 'javascript:alert(1)' })], newsgot: got() }))
    expect(host.querySelector('.ws-nw-story :is(img, a)')).toBeNull(); expect(host.textContent).toContain('<img src=x')
  })
  it('has a state for fetching, for a silent source, for nothing new and for all switched off', async () => {
    expect((await show(makeBox({ newspick: [pick()] }))).textContent).toContain('Fetching the first stories')
    const silent = await show(makeBox({ newspick: [pick()], newsstory: [story(1)], newsgot: got({ wrong: 'gone' }) })); expect(silent.textContent).toContain('NPR did not answer'); expect(heads(silent)).toEqual(['Story 1'])
    expect((await show(makeBox({ newspick: [pick()], newsgot: got() }))).textContent).toContain('No stories in the last two weeks')
    expect((await show(makeBox({ newspick: [pick({ off: ['en-business-npr', 'en-business-bbcnews'] })], newsgot: got() }))).textContent).toContain('Every source is switched off')
  })
  it('says that a copy kept in the browser fetches nothing, and does not keep anybody waiting', async () => {
    for (const [lang, words] of [['en', 'News needs a server'], ['vi', 'Cần có máy chủ để lấy tin']] as const) {
      const box = makeBox({ newspick: [pick()] }, lang); Object.assign(box.source, { clear: async () => {} })
      const host = await show(box); expect(host.textContent).toContain(words); expect(host.querySelector('.ws-nw-wait')).toBeNull(); expect(named(host, lang === 'en' ? 'Fetch now' : 'Lấy tin ngay')).toBeUndefined()
    }
  })
  it('marks samples as made up, with no link', async () => {
    for (const [lang, said] of [['en', 'Made-up samples'], ['vi', 'Tin mẫu']] as const) { const host = await show(makeBox(newsSample(now, lang, 'ann'), lang)); expect(host.textContent).toContain(said); const all = host.querySelectorAll('.ws-nw-story'); expect(all.length).toBeGreaterThan(2); for (const one of all) { expect(one.querySelector('em')).not.toBeNull(); expect(one.querySelector('a')).toBeNull() } }
  })
})

describe('the choice', () => {
  const at = h(Briefingnews, { path: ['subjects'] })
  it('picks a subject, switches one source off, and takes a feed of their own', async () => {
    const box = makeBox(), host = await show(box, at); await press(named(host, 'Business')); expect(box.one('newspick', 'house')).toMatchObject({ picks: ['en-business'], by: 'ann' })
    await press([...host.querySelectorAll('input[role=switch]')][1]); expect(box.one('newspick', 'house')?.off).toEqual(['en-business-npr'])
    const field = host.querySelector<HTMLInputElement>('input[type=url]')!, type = async (text: string) => { await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, text); field.dispatchEvent(new Event('input', { bubbles: true })) }); await press(named(host, 'Add feed')) }
    await type('http://192.168.1.1/feed'); expect(host.textContent).toContain('That is no address of a feed'); expect(box.one('newspick', 'house')?.own).toEqual([])
    await type('paper.example/feed'); expect(box.one('newspick', 'house')?.own).toMatchObject([{ url: 'https://paper.example/feed' }]); expect(judge(box, 'ann', { of: 'newspick', was: null, now: box.one('newspick', 'house')! })).toBe(true)
  })
  it('keeps every subject when they are pressed faster than the page is drawn', async () => {
    const box = makeBox({ newspick: [pick({ picks: [] })] }), host = await show(box, at), pills = [...host.querySelectorAll<HTMLElement>('.ws-nw-pills button')]
    expect(pills.length).toBeGreaterThan(5)
    await act(async () => { for (const one of pills) one.click() })
    expect(box.one('newspick', 'house')!.picks).toHaveLength(pills.length)
  })
  it('ends the samples’ own choice with the first press', async () => { const box = makeBox(newsSample(now, 'en', 'ann')), host = await show(box, at); await press(named(host, 'Travel')); expect(box.one('newspick', 'house')).not.toHaveProperty('sample') })
  it('is not for anybody but an owner', async () => { expect((await show(makeBox({ newspick: [pick()], newsgot: got() }, 'en', 'bob'), at)).querySelector('input')).toBeNull() })
})

describe('Home and the morning paper', () => {
  const many = Array.from({ length: 6 }, (_, n) => story(n + 1))
  it('shows three at most, and nothing before a pick or with the page off', async () => {
    expect(heads(await show(makeBox({ newspick: [pick()], newsstory: many }), h(NewsHere)))).toHaveLength(3)
    expect((await show(makeBox({ newsstory: many }), h(NewsHere))).innerHTML).toBe(''); expect((await show(makeBox({ newspick: [pick()], newsstory: many }, 'en', 'ann', []), h(NewsHere))).innerHTML).toBe('')
    const shut = makeBox({ newspick: [pick()], newsstory: many }); shut.patch('house', 'house', { shut: { briefingnews: true } }); expect((await show(shut, h(NewsHere))).innerHTML).toBe(''); expect(editionOf(shut, now).outside).toEqual([])
  })
  it('puts the last day’s stories in the paper, each source once before any comes twice', () => {
    const box = makeBox({ newspick: [pick()], newsstory: [...many, story(90, { id: 'b', source: 'en-business-bbcnews', from: 'BBC News' }), story(3000, { id: 'old' })] })
    expect(editionOf(box, now).outside.map((one) => one.from)).toEqual(['NPR', 'NPR', 'BBC News']); expect(editionOf(makeBox({ newsstory: many }), now).outside).toEqual([])
    expect(outsideOf(makeBox({ newspick: [pick()], newsstory: [story(3000)] }), now)).toEqual([])
  })
})

it('keeps a feed once, twelve at most, and forgets its switch with it', () => {
  let kept = pick({ off: ['own-1', 'en-business-npr'], own: [{ id: 'own-1', url: 'https://one.example.com/feed' }] })
  const choice = () => choicesOf(kept, 'ann', (next) => { kept = next })
  expect([choice().add('http://plain.example.com/feed'), choice().add('https://one.example.com/feed')]).toEqual(['bad', 'twice'])
  choice().take('own-1')
  expect([kept.own, kept.off]).toEqual([[], ['en-business-npr']])
  for (let n = 0; n < MOST_OWN; n++) expect(choice().add(`https://${n}.example.com/feed`)).toBeNull()
  expect([choice().add('https://more.example.com/feed'), kept.own.length]).toEqual(['full', MOST_OWN])
})
it('lets an owner pick, only the server bring stories, and nobody see what another has read', () => {
  const box = makeBox({ newspick: [pick()] }), reads = { id: 'bob', ids: ['x'] }
  expect(judge(box, 'ann', { of: 'newspick', was: null, now: pick() })).toBe(true); expect(judge(box, 'bob', { of: 'newspick', was: null, now: pick({ by: 'bob' }) })).toBe('owner'); expect(judge(box, 'ann', { of: 'newspick', was: null, now: pick({ own: [{ id: 'own-abcd', url: 'https://10.0.0.1/' }] }) })).toBe('unfit')
  for (const of of ['newsstory', 'newsgot'] as const) expect(judge(box, 'ann', { of, was: null, now: of === 'newsstory' ? story(1) : { id: 'house', went: {} } })).toBe('server')
  expect(judge(box, 'bob', { of: 'newsread', was: null, now: reads })).toBe(true); expect(judge(box, 'ann', { of: 'newsread', was: null, now: reads })).not.toBe(true); expect(sees(box, 'ann', 'newsread', reads)).toBe(false); expect(sees(box, 'bob', 'newsread', reads)).toBe(true)
  // Words a stranger wrote never reach an agent, who might take them for something to do.
  expect(sees(box, 'bob', 'newsstory', story(1))).toBe(true); for (const who of ['gus', 'bot']) expect(sees(box, who, 'newsstory', story(1)), who).toBe(false)
})
