// origin: siso build. Only the author folds a message. Opening it is private to the reader.
// @vitest-environment jsdom
import { expect, it } from 'vitest'
import { Box } from '../base/box.ts'
import { sample } from '../sample.ts'
import { folded, leftNote, opened } from './note.ts'
import { directRoom, sayIn } from './rooms.ts'

it('preserves the message, names the note once and lets each reader open it', () => {
  const box = new Box({read:async()=>({}),write:async()=>{}},sample())
  box.me = 'ines'
  const room = directRoom(box,'hana'), text = 'Thank you @[person:hana]!'
  const note = sayIn(box,room,text,undefined,[],{marks:{folded:[box.me]}})
  expect(note.words).toBe(text)
  expect(folded(note)).toBe(true)
  expect(folded({...note,by:'hana'})).toBe(false)
  expect(box.all('notice').filter(n=>n.on?.at===note.id).map(n=>n.words)).toEqual([leftNote(box.one('house','house')?.lang)])
  expect(opened('hana',note.id)).toBe(false)
  opened('hana',note.id,true)
  expect(opened('hana',note.id)).toBe(true)
  expect(opened('ines',note.id)).toBe(false)
  expect(leftNote('vi')).toContain('lá thư')
})
