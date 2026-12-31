// origin: a partner's steps, told again. A change is proposed, agreed or turned down with a reason, or taken back; a guide goes out to those it is for; and a ready
// one is taken over without laying it over what is written here.
import type { Box } from '../base/box.ts'
import { newId, type Amend, type Doc } from '../base/model.ts'
import { makeDoc, readers } from '../docs/pages.ts'
import { write, type Block } from '../docs/door.ts'
import { isAnswer, named, signOf, takes, type Ready, type Takes } from './ways.ts'

const tell = (box: Box, to: string[], doc: string, words: string) => { for (const who of new Set(to)) if (who !== box.me) box.put('notice', { id: newId(), to: who, by: box.me, at: Date.now(), words, on: { of: 'doc', id: doc } }) }
/** Out to those it is for. From now on only its writers change it, and everybody it is for is asked to read it. */
export const putOut = (box: Box, doc: Doc, way: string, words: string) => box.together(() => {
  const at = Date.now(), one = box.patch('doc', doc.id, { only: undefined, way, pen: doc.pen ?? [box.me], must: at, seen: { ...doc.seen, [box.me]: at } }) ?? { ...doc, way, only: undefined }
  tell(box, readers(box.all('person'), one).map((each) => each.id), doc.id, `${words} ${doc.title}`)
})
export const askTheirs = (box: Box, one: Amend, words: string) => box.together(() => {
  box.put('amend', { ...one, state: 'open', at: Date.now() }); const doc = box.one('doc', one.doc); tell(box, doc?.pen ?? (doc ? [doc.by] : []), one.doc, `${words} ${doc?.title ?? one.title}`)
})
/** What is proposed becomes the page. `over`: the page moved since, and this is still what it should be. */
export const agree = (box: Box, one: Amend, over: boolean, words: { yes: string; again: string }) => box.together(() => {
  const doc = box.one('doc', one.doc); if (!doc) return
  const at = Date.now(), asked = doc.must !== undefined || doc.way !== undefined; box.patch('amend', one.id, { state: 'yes', said: { by: box.me, at, ...(over ? { over: true as const } : {}) } })
  const next = { title: one.title, body: one.body, by: box.me, at, ...(asked ? { must: at, seen: { ...doc.seen, [box.me]: at } } : {}), ...(one.guide && doc.guide ? { guide: { ...doc.guide, sign: one.guide, at } } : {}) }; box.patch('doc', doc.id, next)
  tell(box, [one.by], doc.id, `${words.yes} ${one.title}`); if (asked) tell(box, readers(box.all('person'), doc).map((each) => each.id).filter((id) => id !== one.by), doc.id, `${words.again} ${one.title}`)
})
export const turnDown = (box: Box, one: Amend, why: string, words: string) => box.together(() => { box.patch('amend', one.id, { state: 'no', said: { by: box.me, at: Date.now(), why: why.trim() } }); tell(box, [one.by], one.doc, `${words} ${one.title}: ${why.trim()}`) })
export const takeBack = (box: Box, one: Amend) => box.patch('amend', one.id, { state: 'back' })

/** The answers about this app itself: out at once for everybody, and nobody has to read them. One that is here already, or was thrown away, is left as it is. */
export const answersLeft = (box: Box, all: readonly Ready[]) => all.filter((one) => takes(box, one).is === 'new')
export const takeAnswers = (box: Box, all: readonly (Ready & { icon: string })[], name: string) => box.together(() => { const at = Date.now(), some = answersLeft(box, all) as (Ready & { icon: string })[]; // They lie in one page of their own, so the list of pages stays short.
  const inside = box.all('doc').find((one) => !one.bin && one.parent && isAnswer(one))?.parent ?? (some.length ? makeDoc(box, { title: name, icon: 'BookOpen:action', at }).id : null)
  for (const one of some) makeDoc(box, { parent: inside, title: one.title, icon: one.icon, body: write(one.text), way: '', at, guide: { id: one.id, sign: signOf(`${one.title}\n${one.text}`), at }, ...(one.shows ? { shows: one.shows } : {}), ...(one.asked ? { asked: one.asked } : {}) }); return some.length })
export function takeReady(box: Box, one: Ready, icon: string, note: string): Takes {
  const found = takes(box, one), sign = signOf(`${one.title}\n${one.text}`), at = Date.now(), body = write(one.text), finds = { ...(one.shows ? { shows: one.shows } : {}), ...(one.asked ? { asked: one.asked } : {}) }
  box.together(() => {
    if (found.is === 'new') makeDoc(box, { title: one.title, icon, body, way: '', only: [box.me], at, ...finds, guide: { id: one.id, sign, at } })
    else if (found.is === 'anew') box.patch('doc', found.doc!.id, { title: one.title, body, by: box.me, at, ...finds, guide: { id: one.id, sign, at } })
    else if (found.is === 'amend') { const doc = found.doc!; if (found.amend) box.patch('amend', found.amend.id, { state: 'back' }); box.put('amend', { id: newId(), doc: doc.id, title: one.title, body: named(doc.body as Block[], body), note, by: box.me, at, from: doc.at, state: 'open', guide: sign }) }
  })
  return found.is
}
