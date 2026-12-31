// origin: siso build. What somebody does in a course: they read a page of it, they answer, and it is finished. Written with their own time here, in their own name.
import type { Box } from '../base/box.ts'
import { newId, type Course, type Doc, type Quiz, type Learned } from '../base/model.ts'
import { makeDoc, readers } from '../docs/pages.ts'
import { look } from '../people/seen.ts'
import { farOf, wentOf, wrongIn } from './course.ts'

function keep(box: Box, doc: Doc, went: Learned) {
  const stay = box.one('stay', box.me), at = Date.now()
  if (stay) box.patch('stay', stay.id, { went: { ...stay.went, [doc.id]: went }, at })
  else box.put('stay', { id: box.me, steps: [], trail: [], went: { [doc.id]: went }, by: box.me, at })
  // With a server behind, that is what ticks it in the first days.
  if (went.done && !box.source.invite) look(box)
}
/** "I have read it." The last page of a course without questions finishes it. */
export function readPart(box: Box, doc: Doc, part: string): boolean {
  const had = wentOf(box, box.me, doc.id); if (had?.done) return true
  const went: Learned = { ...had, read: { ...had?.read, [part]: had?.read[part] ?? Date.now() } }, over = !doc.course?.asks.length && farOf(box, box.me, doc).parts.every((one) => went.read[one.id])
  // A step that is finished is no slip of the hand to take back.
  if (over) box.quietly(() => keep(box, doc, { ...went, done: Date.now() })); else keep(box, doc, went)
  return over
}
/** Finished, or what is not right yet. */
export function finish(box: Box, doc: Doc, picks: Record<string, number>): Quiz[] {
  const far = farOf(box, box.me, doc), wrong = wrongIn(doc.course?.asks ?? [], picks); if (far.is === 'done' || far.next || wrong.length) return wrong
  box.quietly(() => keep(box, doc, { read: wentOf(box, box.me, doc.id)?.read ?? {}, picks, done: Date.now() }))
  return []
}
/** A new one, which nobody else sees before it is put out. */
export const makeCourse = (box: Box, title: string): Doc => makeDoc(box, { title, icon: 'GraduationCap:info', way: '', only: [box.me], course: { parts: [], asks: [] } })
export const emptyQuiz = (): Quiz => ({ id: newId(), words: '', options: ['', ''], right: 0 })
/** Out to those it is for. They are told once; nobody is asked to read a course again because a word of it changed. */
export const openCourse = (box: Box, doc: Doc, course: Course, way: string, words: string) => box.together(() => {
  box.patch('doc', doc.id, { only: undefined, way, pen: doc.pen ?? [box.me], course, by: box.me, at: Date.now() }); const one = box.one('doc', doc.id)
  if (one) for (const { id } of readers(box.all('person'), one)) if (id !== box.me) box.put('notice', { id: newId(), to: id, by: box.me, at: Date.now(), words: `${words} ${one.title}`, on: { of: 'doc', id: one.id } })
})
