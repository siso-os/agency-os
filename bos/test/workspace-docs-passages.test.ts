import { expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { docsFinds } from '../workspace/src/docs/find-kind.tsx'
import { makeDoc } from '../workspace/src/docs/pages.ts'
import { findDocs, offsets, personal, remember } from '../workspace/src/docs/passages.ts'
import { readableDocs } from '../workspace/src/docs/readable.ts'
import { write } from '../workspace/src/docs/write.ts'

function open() {
  const held = { ...bare({}, { id: 'me' }), doc: [] }
  const box = new Box(memorySource(held), held)
  box.me = 'me'
  return box
}

it('uses the global excerpt, matching a Vietnamese sentence in a child block', () => {
  const box = open(), [line] = write('Lịch bàn **giao** tháng sau.')
  makeDoc(box, { title: 'Planning', body: [{ ...write('Introduction')[0], children: [line] }] })
  const words = ['ban', 'giao'], [hit] = findDocs(box, words)
  expect(hit?.passage?.block).toBe(line!.id)
  expect(hit?.line).toContain('bàn giao')
  expect(docsFinds('en', en => en).find!(box, words)[0]?.line).toBe(hit?.line)
})

it('filters a revoked page, private pages, and a hidden name mentioned in a readable page', () => {
  const box = open()
  const one = makeDoc(box, { title: 'Confidential', body: write('handover') })
  makeDoc(box, { title: 'Notes', body: write('handover @[doc:' + one.id + ']') })
  expect(findDocs(box, ['handover'])).toHaveLength(2)
  box.patch('doc', one.id, { only: ['other'] })
  expect(findDocs(box, ['handover']).map(hit => hit.doc.title)).toEqual(['Notes'])
  expect(findDocs(box, ['confidential'])).toEqual([])
  expect(findDocs(box, ['handover'])[0]?.line).not.toContain('Confidential')
})

it('distinguishes my opens, my notes and actual mentions from somebody else’s activity', () => {
  const box = open()
  makeDoc(box, { opened: { other: 200 }, body: write('me') })
  const old = makeDoc(box, { opened: { me: 20 }, only: ['me'] })
  const now = makeDoc(box, { opened: { me: 30 }, body: write('@[person:me]') })
  expect(personal(readableDocs(box), 'me')).toEqual({ recent: [now, old], private: [old], named: [now] })
})

it('maps folded accents to exact source offsets, leaving missing quotes unmatched', () => {
  const text = '🌤️ Bàn giao, bàn giao'
  const found = offsets(text, 'ban giao')!
  expect(text.slice(found.start, found.end)).toBe('Bàn giao')
  expect(offsets(text, 'bàn giao', true)?.start).toBe(text.lastIndexOf('bàn giao'))
  expect(offsets(text, 'removed quote', true)).toBeUndefined()
})

it('reports corrected spelling and returns nothing for unrelated text', () => {
  const box = open()
  makeDoc(box, { body: write('Check the handover before lunch') })
  expect(findDocs(box, ['handovr'])[0]?.marks).toEqual(['handover'])
  expect(findDocs(box, ['tangerine'])).toEqual([])
})

it('prefers the exact sentence to an earlier near match', () => {
  const box = open(), body = write('Handovr is listed.\nA second thought. The handover is tomorrow. See you then.')
  makeDoc(box, { body })
  const [hit] = findDocs(box, ['handover'])
  expect(hit?.line).toBe('The handover is tomorrow.')
  expect(findDocs(box, ['handover', 'tomorrow'])[0]?.line).toBe('The handover is tomorrow.')
})

it('remembers a quick repeat visit without another read receipt or leaking it to a second reader', () => {
  const box = open()
  const doc = makeDoc(box, { opened: { me: 1 } })
  makeDoc(box, { opened: { me: 2 } })
  remember(box, doc.id)
  expect(personal(readableDocs(box), 'me', box).recent[0]?.id).toBe(doc.id)
  expect(personal(readableDocs(box), 'other', box).recent).toEqual([])
  expect(box.one('doc', doc.id)?.opened).toEqual({ me: 1 })
})
