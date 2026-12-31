// What waits for one person, from every module; pages everybody should read; the templates a page starts from.
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { GROUNDS, isDrawnGround } from '@siso-blocks/bos'
import { GROUND_NAMES } from '@siso-blocks/bos/grounds'
import { modulesFor } from '../workspace/src/all.tsx'
import { bringAsks } from '../workspace/src/asks-late.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { GLYPHS } from '../workspace/src/base/glyph.tsx'
import type { Person } from '../workspace/src/base/model.ts'
import { askToRead, hasRead, makeDoc, readers, under } from '../workspace/src/docs/pages.ts'
import { beginFrom, newFrom } from '../workspace/src/docs/start.ts'
import { TEMPLATES } from '../workspace/src/docs/templates.ts'
import { linesOf, textOf, write } from '../workspace/src/docs/write.ts'
import { bare } from '../workspace/src/bare.ts'

beforeAll(async () => { await bringAsks() })

beforeEach(() => setLocale('en'))
const person = (id: string, part: Partial<Person> = {}): Person => ({ id, name: `${id} Moss`, role: '', team: '', email: '', access: 'member', ...part })
const open = (me = 'me') => { const box = new Box(memorySource(), bare({ name: 'Test' })); for (const one of [person('hana'), person('leo'), person('scout', { agent: true }), person('buyer', { access: 'guest' })]) box.put('person', one); box.me = me; return box }
const asks = (box: Box) => modulesFor('en').flatMap((one) => (one.asks?.(box) ?? []).map((ask) => ({ ...ask, of: one.id })))

describe('a page everybody should read', () => {
  it('waits for everyone who works here, not for guests, agents or whoever asked', () => {
    const box = open(), doc = makeDoc(box, { title: 'How we work' })
    askToRead(box, doc, 'asks you to read')
    const now = () => box.one('doc', doc.id)!
    expect(readers(box.all('person')).map((one) => one.id).sort()).toEqual(['hana', 'leo', 'me'])
    expect([hasRead(now(), 'me'), hasRead(now(), 'hana')]).toEqual([true, false])
    expect(box.all('notice').filter((one) => one.on?.id === doc.id).map((one) => one.to).sort()).toEqual(['hana', 'leo'])
    box.me = 'hana'; expect(asks(box).map((one) => [one.of, one.title])).toEqual([['docs', 'How we work']])
    box.patch('doc', doc.id, { seen: { ...now().seen, hana: Date.now() + 1 } }); expect(asks(box)).toEqual([])
    box.me = 'buyer'; expect(asks(box)).toEqual([])
  })
  it('counts from the last time it was asked about', () => {
    const box = open(), doc = makeDoc(box, { title: 'Pay', must: 1000, seen: { hana: 1500 } })
    expect(hasRead(doc, 'hana')).toBe(true); askToRead(box, doc, ''); expect(hasRead(box.one('doc', doc.id)!, 'hana')).toBe(false)
  })
})
describe('what waits for the owner', () => {
  it('is gathered from every module, and answered where it stands', async () => {
    const box = open()
    box.put('leave', { id: 'l', who: 'hana', from: '2026-12-28', until: '2026-12-30', kind: 'holiday', state: 'asked', at: 1 }); box.put('week', { id: 'leo 2026-12-14', who: 'leo', monday: '2026-12-14', state: 'sent', minutes: 0, at: 2 })
    box.put('job', { id: 'j', agent: 'scout', title: 'Chase late invoices', by: 'me', at: 3, state: 'asks', steps: [], lines: [], cost: 0, ask: { words: 'Send two reminders?' } })
    expect(asks(box).map((one) => one.of).sort()).toEqual(['agents', 'time', 'time'])
    for (const one of asks(box)) one.yes!.run()
    await vi.waitFor(() => expect(asks(box)).toEqual([])); expect(box.one('leave', 'l')).toMatchObject({ state: 'yes', by: 'me' }); expect(box.one('week', 'leo 2026-12-14')!.state).toBe('yes'); expect(box.one('job', 'j')!.state).toBe('waiting')
    expect(box.all('notice').map((one) => one.to).sort()).toEqual(['hana', 'leo'])
  })
  it('never asks a person about their own days off, nor somebody who is not the owner', () => {
    const box = open(); box.put('leave', { id: 'l', who: 'me', from: '2026-12-28', until: '2026-12-30', kind: 'holiday', state: 'asked', at: 1 })
    expect(asks(box)).toEqual([]); box.me = 'hana'; expect(asks(box)).toEqual([])
  })
})
describe('page templates', () => {
  it.each(TEMPLATES)('$id', (one) => {
    expect(Object.keys(GLYPHS)).toContain(one.icon.split(':')[0]); expect(one.cover.startsWith('drawn:') ? isDrawnGround(one.cover.slice(6)) : one.cover.startsWith('ground:') ? (GROUND_NAMES as readonly string[]).includes(one.cover.slice(7)) : GROUNDS.some((ground) => ground.name === one.cover), one.cover).toBe(true)
    const [en, vi] = [one.en, one.vi].map(([, , body]) => linesOf(write(body)))
    expect(vi!.map((line) => [line.type, line.level])).toEqual(en!.map((line) => [line.type, line.level]))
    expect(textOf(write(one.en[2])), 'a mark left in the words').not.toMatch(/^(#|\[|!|>|- )/m)
    for (const id of one.inside ?? []) expect(TEMPLATES.some((other) => other.id === id), id).toBe(true)
  })
  it('a set comes with its pages, as one step to undo', () => {
    const box = open(), had = box.all('doc').length, book = TEMPLATES.find((one) => one.inside)!, doc = newFrom(box, book, 'vi')
    expect(under(box.all('doc'), doc.id).map((one) => one.title)[0]).toBe('Cách chúng ta làm việc'); expect(box.all('doc')).toHaveLength(had + 1 + book.inside!.length)
    box.undo(); expect(box.all('doc')).toHaveLength(had)
  })
  it('fills an empty page and leaves its name', () => {
    const box = open(), doc = makeDoc(box, { title: 'Spring' }); beginFrom(box, doc, TEMPLATES.find((one) => one.id === 'plan')!, 'en')
    expect(box.one('doc', doc.id)).toMatchObject({ title: 'Spring', icon: 'Rocket:action' }); expect(textOf(box.one('doc', doc.id)!.body)).toContain('Done means')
  })
})
