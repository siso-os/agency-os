import { expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Doc, Role } from '../workspace/src/base/model.ts'
import { docsFinds } from '../workspace/src/docs/find-kind.tsx'
import { write } from '../workspace/src/docs/write.ts'
import { searchHandbook } from '../workspace/src/ways/passages.ts'
import { missingQuestions, rememberMiss } from '../workspace/src/ways/missing.ts'
import { judge, sees } from '../workspace/src/server/sight.ts'
import { handbook } from './staff-handbook.ts'

const page = (id: string, text: string): Doc => ({ id, title: 'Handbook ' + id, body: write(text), parent: null, by: 'me', order: 1, at: 1, made: 1 })
function open(doc: Doc[]) {
  const held = { ...bare({ places: ['docs'] }), doc }
  return new Box(memorySource(held), held)
}
it('measures the expected block, including distractors in the same page', () => {
  const docs = Array.from({ length: 4 }, (_, i) => page(String(i), handbook.slice(i * 4, i * 4 + 4).map(row => row[0]).join('\n')))
  const box = open(docs)
  let first = 0, three = 0
  for (const [quote, ...questions] of handbook) for (const question of questions) {
    const hits = searchHandbook(box, question), index = hits.findIndex(hit => hit.quote === quote)
    if (index === 0) first++
    else console.info(question, index, hits[0]?.quote)
    if (index >= 0) three++
  }
  console.info({ first, three, total: handbook.length * 2 })
  expect(first).toBeGreaterThanOrEqual(28)
  expect(three).toBeGreaterThanOrEqual(30)
})
it('hides restricted pages before ranking, including counts and alternatives', () => {
  const box = open([page('public', 'Lamp warranty covers wiring.'), { ...page('private', 'Lamp warranty override.'), only: ['@manager'] }, { ...page('child', 'Lamp warranty exception.'), parent: 'private' }])
  const role: Role = { id: 'staff', name: 'Staff', icon: 'User', order: 1, opens: ['docs'], parts: { docs: { sees: 'none' } }, tables: {}, by: 'me', at: 1 }
  box.put('role', role)
  box.put('person', { ...box.one('person', 'me')!, id: 'reader', access: 'member', roles: ['staff'] })
  box.me = 'reader'
  expect(searchHandbook(box, 'lamp warranty')).toEqual([])
  box.patch('role', role.id, { parts: { docs: { sees: 'all' } } })
  expect(searchHandbook(box, 'lamp warranty').map(hit => hit.doc.id)).toEqual(['public'])
  expect(searchHandbook(box, 'override')).toEqual([])
  expect(searchHandbook(box, 'exception')).toEqual([])
})
it('times a cold and repeated question over 5000 pages', () => {
  const box = open(Array.from({ length: 5000 }, (_, i) => page(String(i), 'Check the label before packing.\n' + (i === 4080 ? 'Bảo hành hai năm.' : 'Keep the receipt.'))))
  for (const run of ['cold', 'warm']) {
    const start = performance.now(), hits = searchHandbook(box, 'bao hanh')
    console.info(run, performance.now() - start, 'ms')
    expect(hits.map(hit => hit.doc.id)).toEqual(['4080'])
  }
})
it('delivers only the submitted question to the owner and keeps the latest ten distinct questions', () => {
  const box = open([])
  box.put('person', { ...box.one('person', 'me')!, id: 'reader', access: 'member' })
  box.put('person', { ...box.one('person', 'me')!, id: 'peer', access: 'member' })
  box.me = 'reader'
  rememberMiss(box, 'Missing instructions?')
  const notice = box.all('notice')[0]!
  expect(judge(box, 'reader', { of: 'notice', was: null, now: notice })).toBe(true)
  expect(sees(box, 'peer', 'notice', notice)).toBe(false)
  expect(sees(box, 'me', 'notice', notice)).toBe(true)
  expect(missingQuestions(box)).toEqual([])
  box.me = 'me'
  rememberMiss(box, 'missing instructions?')
  expect(missingQuestions(box)).toHaveLength(1)
  for (let i = 0; i < 15; i++) rememberMiss(box, 'Unanswered ' + i)
  expect(missingQuestions(box)).toHaveLength(10)
})

it('uses the heading for context, keeps nested block anchors, and declines unrelated questions', () => {
  const doc = page('care', '# Warranty\n  Two years from purchase.\n# Cleaning\n  Use warm water.')
  const box = open([doc])
  expect(searchHandbook(box, 'How long is the warranty?')[0]?.quote).toBe('Two years from purchase.')
  expect(searchHandbook(box, 'Where are the paper bags?')).toEqual([])
})

it('does not expand a restricted mention into a search match or suggestion', () => {
  const box = open([{ ...page('open', 'Read @[doc:hidden]'), with: ['reader'] }, { ...page('hidden', 'Instructions'), title: 'Zirconium' }])
  box.put('role', { id: 'limited', name: 'Limited', icon: 'User', order: 1, opens: ['docs'], parts: { docs: { sees: 'own' } }, tables: {}, by: 'me', at: 1 })
  box.put('person', { ...box.one('person', 'me')!, id: 'reader', access: 'member', roles: ['limited'] })
  box.me = 'reader'
  const find = docsFinds('en', en => en).find!
  expect(find(box, ['zirconium'])).toEqual([])
  expect(find(box, ['open']).map(hit => hit.line)).toEqual(['Read '])
  expect(searchHandbook(box, 'zirconium')).toEqual([])
})
