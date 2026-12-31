// Made to order, from the customer's side: asking for one, seeing how far it is, yes or "change this" to a version, "I have sent it"; and what these pages never say.
import { beforeEach, expect, it } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import type { Box } from '../workspace/src/base/box.ts'
import { agree, moneyOf, show, step } from '../workspace/src/bespoke/piece.ts'
import { answer, mayOpen, type Form } from '../workspace/src/outside/answer.ts'
import type { Ctx } from '../workspace/src/outside/draw.ts'
import { asksFrom } from './workspace-bespoke-kit.ts'

beforeEach(() => { setLocale('en') })
const { made } = asksFrom, ctx = (box: Box, key: string, more: Partial<Ctx> = {}): Ctx => ({ box, now: Date.now(), key, zone: 'Europe/London', href: (to) => `/o/${to}`, pic: (ref) => ref, file: (id) => `/f/${id}`, known: () => false, slow: () => false, ...more })
const sent = (values: Record<string, string>): Form => ({ values: Object.fromEntries(Object.entries(values).map(([name, value]) => [name, [value]])), files: {} })
const wish = { sort: 'cake/big', words: 'Blue, with a boat <b>', exact: 'Khôi', avoid: 'No nuts', name: 'Ann', reach: 'ann@example.com' }
const asked = (box: Box) => { const said = answer(ctx(box, made.key), [made.key, 'send'], {}, sent(wish)); expect(said.status ?? 200).toBe(200); return box.all('commission')[0]! }
const page = (box: Box, key: string) => answer(ctx(box, key), [key], {}).html
/** Agreed, begun, and one version put up. */
function shown(box: Box, film = false) {
  const { id, key } = asked(box); expect(agree(box, id, { cents: 8_000, first: 50, day: '2030-01-07', maker: 'mo' })).toBeUndefined()
  expect(step(box, id, 'making', { past: true, why: 'Known for years' })).toBeUndefined(); expect(show(box, id, { file: 'one', ...(film ? { film } : {}) })).toBeUndefined()
  return { id, key, one: () => box.one('commission', id)! }
}

it('shows the list, and says what is missing without losing what was typed', () => {
  const box = asksFrom.box(), html = page(box, made.key); expect(html).toContain('Cake'); expect(html).toContain('£74.99')
  const no = answer(ctx(box, made.key), [made.key, 'send'], {}, sent({ ...wish, reach: 'nothing', wants: '2001-01-01' })); expect(no.status).toBe(422); expect(no.html).toContain('That day is over.'); expect(no.html).toContain('Khôi'); expect(no.html).toContain('&lt;b&gt;'); expect(box.all('commission')).toEqual([])
})
it('is shut when the house does not ask', () => { const { open: _open, ...shut } = made, box = asksFrom.box({ house: [{ ...asksFrom.held().house![0]!, made: shut }] }); expect(answer(ctx(box, made.key), [made.key], {}).status).toBe(404) })
it('writes the wish down with its talk, its sort and its own page', () => {
  const box = asksFrom.box(), one = asked(box); expect(one).toMatchObject({ who: 'Ann', email: 'ann@example.com', sort: 'cake', size: 'big', exact: 'Khôi', state: 'asked', web: true, by: '' }); expect(box.one('thread', one.thread)).toBeTruthy()
  const html = page(box, one.key); expect(html).toContain('We have your wish'); expect(html).toContain('<b>K</b><b>h</b><b>ô</b><b>i</b>')
})
it('says a price and what comes first, and what we say among ourselves never', () => {
  const box = asksFrom.box(), { id, key } = shown(box); box.put('remark', { id: 'r', on: { of: 'commission', id }, quote: '', words: 'She always complains', by: 'lea', at: 1 } as never)
  const html = page(box, key); expect(html).toContain('£80'); expect(html).toContain('made by Mo'); expect(html).not.toContain('complains'); expect(html).not.toContain('Known for years')
})
it('takes a yes to the version they were shown, once, and not to one they have not seen', () => {
  const box = asksFrom.box(), { key, one, id } = shown(box), first = one().tries[0]!.id
  answer(ctx(box, key), [key, 'seen'], {}, sent({})); expect(one().tries[0]!.seen).toBeTruthy()
  show(box, id, { file: 'two' }); expect(answer(ctx(box, key), [key, 'say'], {}, sent({ say: 'yes', of: first })).status).toBe(409); expect(one().tries.at(-1)!.said).toBeUndefined()
  answer(ctx(box, key), [key, 'say'], {}, sent({ say: 'yes', of: one().tries.at(-1)!.id })); expect(one().tries.at(-1)!.said).toMatchObject({ yes: true, by: '' }); expect(one().state).toBe('ready'); expect(box.one('order', one().order)!.state).toBe('ready')
  expect(box.all('notice').some((each) => each.to === 'mo')).toBe(true)
})
it('sends a film back with the moments they named', () => {
  const box = asksFrom.box(), { key, one } = shown(box, true), of = one().tries[0]!.id; expect(mayOpen(ctx(box, key), key, 'one')).toBe(true); expect(mayOpen(ctx(box, key), key, 'else')).toBe(false)
  expect(answer(ctx(box, key), [key, 'say'], {}, sent({ say: 'no', of, why: '' })).status).toBe(422)
  answer(ctx(box, key), [key, 'say'], {}, sent({ say: 'no', of, why: '0:12, spell it with K\n1:05 a little louder' })); expect(one().state).toBe('making'); expect(one().marks.map(({ sec, words }) => [sec, words])).toEqual([[12, 'spell it with K'], [65, 'a little louder']])
})
it('takes "I have sent it" as a word and not as money, and no answer from one of us', () => {
  const box = asksFrom.box(), { key, one } = shown(box); for (const _ of [1, 2]) answer(ctx(box, key), [key, 'sent'], {}, sent({}))
  expect(box.all('transit')).toHaveLength(1); expect(box.all('transit')[0]).toMatchObject({ cents: 4_000, by: '' }); expect(moneyOf(box, one())).toMatchObject({ is: 'known', paid: 0 })
  expect(answer(ctx(box, key, { staff: true }), [key, 'say'], {}, sent({ say: 'yes', of: one().tries[0]!.id })).status).toBe(403)
})
