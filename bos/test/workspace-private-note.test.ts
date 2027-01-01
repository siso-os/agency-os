import { expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Away, type Doc, type Held } from '../workspace/src/base/model.ts'
import { docsFinds } from '../workspace/src/docs/find-kind.tsx'
import { shown } from '../workspace/src/docs/pages.ts'
import { mentionsOf, linesOf } from '../workspace/src/docs/write.ts'
import { draft } from '../workspace/src/docs/capture-core.ts'
import { sees } from '../workspace/src/server/sight.ts'

function workspace() {
  const held: Held = bare({ name: 'Team' }, { id: 'ann', name: 'Ann' })
  held.doc = []
  held.person!.push({ id: 'bob', name: 'Bob', role: '', team: '', email: '', access: 'member' })
  const source = memorySource(held), box = new Box(source, held)
  box.me = 'ann'
  return { box, source, held }
}

it('keeps every write private in server scope, Docs, search and the @page list through reconnect', async () => {
  const { box, source, held } = workspace(), note = draft(box), write = source.write
  const writes: Doc[] = []
  let offline = true
  source.write = async changes => {
    writes.push(changes[0]!.now as Doc)
    if (offline) throw new Away()
    await write(changes)
  }
  note.save('H')
  expect((await box.settled()).state).toBe('waiting')
  note.save('Hẹn mai')
  await box.settled()
  offline = false
  box.retry()
  expect((await box.settled()).state).toBe('saved')
  expect(writes[0]?.title).toBe('H')
  expect(writes.at(-1)?.title).toBe('Hẹn mai')
  expect(new Set(writes.map(doc => doc.id))).toEqual(new Set([note.id]))
  for (const doc of writes) {
    expect(doc.only).toEqual(['ann'])
    expect(sees(box, 'bob', 'doc', doc)).toBe(false)
    expect(sees(box, 'bob', 'doc', { ...doc, only: undefined })).toBe(true)
    const other = new Box(source, { ...held, doc: [doc] })
    other.me = 'bob'
    expect(other.one('doc', doc.id)).toBeUndefined()
    expect(shown(other.all('doc')).filter(one => one.title)).toEqual([])
    expect(docsFinds('en', en => en).find!(other, ['h'])).toEqual([])
  }
})

it('creates nothing blank and reuses one id on refusal, retry, and repeated Done', async () => {
  const { box, source } = workspace(), note = draft(box), write = source.write
  note.save(' \n')
  expect(box.all('doc')).toHaveLength(0)
  source.write = async () => { throw Error('refused') }
  note.save('Hẹn mai')
  expect((await box.settled()).state).toBe('refused')
  expect(note.matches('Hẹn mai')).toBe(false)
  let accepted = 0
  source.write = async changes => { accepted++; await write(changes) }
  note.save('Hẹn mai')
  note.save('Hẹn mai')
  await box.settled()
  expect(accepted).toBe(1)
  expect(box.all('doc').map(doc => doc.id)).toEqual([note.id])
  expect(note.matches('Hẹn mai')).toBe(true)
  note.save('')
  expect(note.canRestore).toBe(true)
  note.restore()
  expect(box.one('doc', note.id)?.title).toBe('Hẹn mai')
})

it('keeps a pasted title overflow and literal paragraphs', () => {
  const { box } = workspace(), note = draft(box)
  const first = 'ừ'.repeat(2000), line = '**text** @[doc:a]'
  note.save(first + '\n\n' + line)
  const doc = box.one('doc', note.id)!
  expect(doc.title + linesOf(doc.body)[0]!.text).toBe(first)
  expect(linesOf(doc.body).slice(1).map(one => one.text)).toEqual(['', line])
  expect(mentionsOf(doc.body)).toEqual([])
})

it('never restores over a later edit or a changed audience', () => {
  const { box } = workspace(), note = draft(box)
  note.save('Hẹn mai')
  note.save('')
  box.patch('doc', note.id, { title: 'Edited elsewhere' })
  note.restore()
  expect(box.one('doc', note.id)?.title).toBe('Edited elsewhere')
  box.patch('doc', note.id, { title: '', only: undefined })
  note.restore()
  expect(box.one('doc', note.id)?.title).toBe('')
})
