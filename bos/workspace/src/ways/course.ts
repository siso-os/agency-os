// origin: siso build. A short course: pages that are in Docs already, in an order, then a few questions. How far somebody got lies with their own time here
// (`Stay.went`), so only they and those above them see it, and nobody writes it for them. A role can ask for one before the first shift. Pure.
import type { Course, Doc, Person, Quiz, Stay, StayStep, Learned } from '../base/model.ts'
import { same } from '../base/merge.ts'
import { seenBy } from '../base/seen.ts'
import { standOf } from '../people/stay.ts'
import type { World } from '../base/line.ts'

type Here = Pick<World, 'all' | 'one'>
export type LearnWhy = 'name' | 'gone' | 'fixed' | 'learn'
export const isCourse = (doc: Doc | undefined): doc is Doc & { course: Course } => !!doc?.course && !doc.bin
/** Its pages, for this person: one that was thrown away, or that they may not see, is not asked of them. */
export const partsFor = (here: Here, who: string, doc: Doc): Doc[] => (doc.course?.parts ?? []).flatMap((id) => { const one = here.one('doc', id); return one && !one.bin && seenBy((of, at) => here.one(of, at), who, 'doc', one) ? [one] : [] })
/** Whoever leads them opened the step again: what was finished before that counts no more, and they go through it anew. */
const still = (stay: Stay | null | undefined, doc: string): Learned | undefined => { const went = stay?.went?.[doc]; return went?.done && stay!.trail.some((one) => one.step === stepOf(doc) && one.did === 'again' && one.at >= went.done!) ? undefined : went }
export const wentOf = (here: Here, who: string, doc: string): Learned | undefined => still(here.one('stay', who), doc)
/** `of` counts the questions as one more step. `next` is the first page that is not read yet; none, and it is the questions. */
export interface Far { parts: Doc[]; n: number; of: number; next?: Doc; done?: number; is: 'new' | 'on' | 'done' }
export function farOf(here: Here, who: string, doc: Doc): Far {
  const parts = partsFor(here, who, doc), went = wentOf(here, who, doc.id), left = parts.filter((one) => !went?.read[one.id]), of = parts.length + (doc.course?.asks.length ? 1 : 0)
  if (went?.done) return { parts, n: of, of, done: went.done, is: 'done' }
  return { parts, n: parts.length - left.length, of, ...(left[0] ? { next: left[0] } : {}), is: Object.keys(went?.read ?? {}).length ? 'on' : 'new' }
}
/** What is not answered yet, or not right. */
export const wrongIn = (asks: Quiz[], picks: Record<string, number> = {}): Quiz[] => asks.filter((one) => picks[one.id] !== one.right)
/** Can it be put out like this? Every question has an answer that is right and one that is not. */
export const soundCourse = ({ parts, asks }: Course): boolean =>
  Array.isArray(parts) && parts.length <= 40 && new Set(parts).size === parts.length && parts.every((one) => typeof one === 'string') && Array.isArray(asks) && asks.length <= 40 && new Set(asks.map((one) => one.id)).size === asks.length &&
  asks.every((one) => !!one.words?.trim() && Array.isArray(one.options) && one.options.length >= 2 && one.options.length <= 6 && one.options.every((each) => typeof each === 'string' && !!each.trim()) && Number.isInteger(one.right) && one.right >= 0 && one.right < one.options.length)

/** Why this may not be written about how far somebody got: only by themselves, only for a page that is in it, and finished only when all of it is read and right. */
export function wrongWent(here: Here, me: string, was: Stay | null, now: Stay): LearnWhy | undefined {
  const before = was?.went ?? {}, after = now.went ?? {}, who = now.id
  for (const id of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const next = after[id]; if (same(before[id], next)) continue
    const old = still(was, id)
    if (me !== who) return 'name'
    // Taking back "I have read it" is undo. What is finished stays finished.
    if (old?.done) return 'fixed'
    if (!next) continue
    const doc = here.one('doc', id); if (!isCourse(doc) || !seenBy((of, at) => here.one(of, at), who, 'doc', doc)) return 'gone'
    if (Object.entries(next.read).some(([part, at]) => (!doc.course.parts.includes(part) && !old?.read[part]) || !Number.isFinite(at))) return 'gone'
    if (next.done !== undefined && (!Number.isFinite(next.done) || partsFor(here, who, doc).some((one) => !next.read[one.id]) || wrongIn(doc.course.asks, next.picks).length)) return 'learn'
  }
  return undefined
}

/** The courses their roles ask for. */
export const wantedOf = (here: Here, one: Pick<Person, 'roles'>): Doc[] => [...new Set((one.roles ?? []).flatMap((id) => here.one('role', id)?.course ?? []))].flatMap((id) => { const doc = here.one('doc', id); return isCourse(doc) && !doc.shelf ? [doc] : [] })
export const stepOf = (doc: string) => `course ${doc}`
/** The first days with the courses their roles ask for, before the first shift; nothing where that changes nothing. Once they worked, or finished one, it stays. */
export function withCourses(here: Here, stay: Stay, person: Person): StayStep[] | undefined {
  if (!stay.steps.length) return
  const stood = standOf(stay), shift = stood.find((one) => one.step.sees === 'shift'), want = shift?.is === 'done' ? [] : wantedOf(here, person), done = (step: StayStep) => stay.trail.some((one) => one.step === step.id)
  const old = stay.steps.filter((one) => one.course && (done(one) || shift?.is === 'done' || want.some((doc) => doc.id === one.course))), fresh = want.filter((doc) => !old.some((one) => one.course === doc.id)).map((doc): StayStep => ({ id: stepOf(doc.id), words: doc.title, whose: 'them', sees: 'course', course: doc.id, ...(stay.steps.some((one) => one.id === 'in') ? { after: ['in'] } : {}) }))
  const gone = new Set(stay.steps.filter((one) => one.course && !old.includes(one)).map((one) => one.id)); if (!fresh.length && !gone.size) return
  const left = stay.steps.filter((one) => !gone.has(one.id)).map((one) => (one.after?.some((id) => gone.has(id)) ? { ...one, after: one.after.filter((id) => !gone.has(id)) } : one)), at = left.findIndex((one) => one.sees === 'shift')
  if (at < 0) return [...left, ...fresh]
  return [...left.slice(0, at), ...fresh, { ...left[at]!, after: [...(left[at]!.after ?? []), ...fresh.map((one) => one.id)] }, ...left.slice(at + 1)]
}
/** Who is on it: everybody whose role asks for it, and whoever began by themselves. The one who still has most to do stands first. */
export function onIt(here: Here, doc: Doc): { person: Person; far: Far }[] {
  return here.all('person').filter((one) => !one.left && !one.agent && one.access !== 'guest' && (!!wentOf(here, one.id, doc.id) || wantedOf(here, one).some((each) => each.id === doc.id))).map((person) => ({ person, far: farOf(here, person.id, doc) }))
    .sort((a, z) => Number(a.far.is === 'done') - Number(z.far.is === 'done') || a.far.n - z.far.n || a.person.name.localeCompare(z.person.name))
}
