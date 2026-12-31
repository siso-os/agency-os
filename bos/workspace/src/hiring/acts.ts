// origin: siso build. What is done in hiring, for the page and for agents alike: a new job, somebody a step on, a mark, words to them, a yes or a no.
import type { Box } from '../base/box.ts'
import { newId, type Lang, type Person } from '../base/model.ts'
import { makeDoc } from '../docs/pages.ts'
import { write } from '../docs/door.ts'
import { bringIn } from '../people/ways-in.ts'
import type { Hopeful, HopefulLetter, Opening } from './kinds.ts'
import { freeSlug, say, stepOf, usualAsks, usualSteps } from './jobs.ts'

const AD = ['## What you do\n- [The three things this person does most]\n\n## What you bring\n- [What they have to know already]\n- [What can be learned here]\n\n## What you get\n- [Hours, holidays, what else is good here]\n\n## How it goes on\nSend us a few lines about yourself. We answer everybody within a week, meet you once, and you try a day with us before we both decide.', '## Công việc của bạn\n- [Ba việc người này làm nhiều nhất]\n\n## Yêu cầu\n- [Những điều cần biết sẵn]\n- [Những điều có thể học ở đây]\n\n## Quyền lợi\n- [Giờ làm, ngày nghỉ, điều gì tốt ở đây]\n\n## Các bước tiếp theo\nHãy gửi vài dòng về bạn. Chúng tôi trả lời mọi người trong vòng một tuần, gặp bạn một lần, và bạn làm thử một ngày trước khi hai bên quyết định.'] as const

/** The page in Docs that the jobs lie under: the one the others are in, or a new one. */
function homeDoc(box: Box, lang: Lang): string {
  for (const one of box.all('opening')) for (const id of Object.values(one.docs)) { const up = box.one('doc', box.one('doc', id)?.parent); if (up && !up.bin && !up.only) return up.id }
  return makeDoc(box, { title: say(['Jobs', 'Tuyển dụng'], lang), icon: 'Briefcase:info' }).id
}
/** A job to look somebody for: shut, with the words most jobs need and gaps where only we know. */
export function newOpening(box: Box, title: string, lang: Lang, body?: string): Opening {
  return box.together(() => {
    const name = title.trim().slice(0, 120), doc = makeDoc(box, { parent: homeDoc(box, lang), title: name, body: write(body?.trim() || AD[lang === 'vi' ? 1 : 0]) })
    return box.put('opening', { id: newId(), title: name, slug: freeSlug(name, box.all('opening')), on: false, work: 'full', docs: { [lang]: doc.id }, asks: usualAsks(lang), steps: usualSteps(lang), lead: box.one('person', box.me)?.agent ? box.one('person', box.me)!.boss ?? box.me : box.me, by: box.me, at: Date.now() })
  })
}
export function addAd(box: Box, one: Opening, lang: Lang): string {
  return box.together(() => { const doc = makeDoc(box, { parent: homeDoc(box, lang), title: one.title, body: write(AD[lang === 'vi' ? 1 : 0]) }); box.patch('opening', one.id, { docs: { ...one.docs, [lang]: doc.id }, at: Date.now() }); return doc.id })
}
/** Somebody we heard of ourselves: from a friend, on the phone, from another site. */
export const addHopeful = (box: Box, opening: Opening, given: Pick<Hopeful, 'name'> & Partial<Pick<Hopeful, 'email' | 'phone' | 'words' | 'came'>>): Hopeful => box.put('hopeful', { id: newId(), opening: opening.id, step: opening.steps[0]!.id, by: box.me, at: Date.now(), ...Object.fromEntries(Object.entries(given).flatMap(([key, value]) => (value?.trim() ? [[key, value.trim()]] : []))) } as Hopeful)

export function toStep(box: Box, opening: Opening, one: Hopeful, step: string) {
  if (stepOf(opening, one).id === step && !one.end) return
  box.patch('hopeful', one.id, { step, end: undefined, past: [...(one.past ?? []), { step: one.step, at: Date.now(), by: box.me }] })
}
export const markOf = (box: Box, one: Hopeful, stars: number, words?: string) => { const { [box.me]: _mine, ...rest } = one.marks ?? {}; return box.patch('hopeful', one.id, { marks: stars ? { ...rest, [box.me]: { stars, ...(words?.trim() ? { words: words.trim().slice(0, 2_000) } : {}), at: Date.now() } } : rest }) }
export const writeTo = (box: Box, one: Hopeful, letter: HopefulLetter) => box.patch('hopeful', one.id, { letters: [...(one.letters ?? []), letter] })
export const endWith = (box: Box, one: Hopeful, is: 'no' | 'away', { why, letter }: { why?: string; letter?: HopefulLetter } = {}) => box.patch('hopeful', one.id, { end: { is, at: Date.now(), by: box.me, ...(why?.trim() ? { why: why.trim().slice(0, 300) } : {}) }, ...(letter ? { letters: [...(one.letters ?? []), letter] } : {}) })
/** Whoever looks after the job says yes; an owner lets them in. */
export const sayYes = (box: Box, one: Hopeful, first?: string) => box.patch('hopeful', one.id, { end: { is: 'yes', at: Date.now(), by: box.me, ...(first ? { first } : {}) } })
/** They start with us: a person of the house with their first days laid out (`people/`), and the job says who got it. */
export function hire(box: Box, opening: Opening, one: Hopeful, { first, roles, letter }: { first?: string; roles?: string[]; letter?: HopefulLetter } = {}): Person {
  return box.together(() => {
    const person = bringIn(box, { name: one.name, ...(one.email ? { email: one.email } : {}), job: opening.title, ...(first ? { first } : {}), boss: opening.lead, ...(roles ? { roles } : {}) })
    if (one.phone) box.patch('person', person.id, { phone: one.phone })
    box.patch('hopeful', one.id, { person: person.id, end: one.end?.is === 'yes' ? one.end : { is: 'yes', at: Date.now(), by: box.me, ...(first ? { first } : {}) }, ...(letter ? { letters: [...(one.letters ?? []), letter] } : {}) }); return person
  })
}
/** An hour in the calendar for whoever looks after it and somebody else of us. */
export function meet(box: Box, opening: Opening, one: Hopeful, start: number, minutes: number, people: string[]): string {
  return box.together(() => { const id = newId(); box.put('day', { id, title: `${one.name}, ${opening.title}`, start, end: start + minutes * 60_000, people: [...new Set([opening.lead, ...people])], tone: 'info', private: true, by: box.me }); box.patch('hopeful', one.id, { day: id }); return id })
}
/** Nobody is looked for any more: it goes off the web, and whoever is still under way stays to be answered. */
export const shutOpening = (box: Box, one: Opening) => box.patch('opening', one.id, { on: false, shut: Date.now(), at: Date.now() })
