// origin: a partner's rules, taken over as code and set on the box. Somebody goes to a customer: to fit something, to mend it, to measure, or for the care
// that is due. The hour and the people are an event in the calendar, so moving it there moves the visit. The steps are copied from a checklist when it is made.
import type { Box } from '../base/box.ts'
import { same } from '../base/merge.ts'
import { newId, type Answer, type Day, type Errand, type ErrandKind, type ErrandState, type Step } from '../base/model.ts'
import { plan } from '../calendar/change.ts'
import { isDone } from '../checks/rounds.ts'
import { nextNumber } from '../order-rules/order.ts'
import { newKey } from '../doors/keys.ts'
import type { World } from '../base/line.ts'
import { careDone } from './care.ts'
import { wrongParts } from './claim.ts'

export const KINDS_OF: ErrandKind[] = ['fit', 'mend', 'measure', 'care']
export type ErrandStop = 'gone' | 'road' | 'why' | 'steps' | 'sign' | 'who' | 'words'
const NEXT: Record<ErrandState, ErrandState[]> = { open: ['going', 'there', 'missed', 'off'], going: ['there', 'missed', 'off'], there: ['done', 'missed'], done: [], missed: ['open', 'off'], off: [] }
export const errandGoes = (one: Pick<Errand, 'state'>) => NEXT[one.state]
export const stillOn = (one: Pick<Errand, 'state'>) => one.state !== 'done' && one.state !== 'off'
/** What there is to do where no checklist was chosen. */
export function usualSteps(kind: ErrandKind, vi: boolean): Step[] {
  const say = (en: string, viet: string, ask: Step['ask'] = 'tick', free = false): Step => ({ id: newId(), words: vi ? viet : en, ask, ...(free ? { free: true } : {}) })
  const last = [say('A picture of how it stands now', 'Chụp ảnh khi xong', 'photo'), say('Cleaned up behind us', 'Dọn sạch chỗ làm')]
  if (kind === 'measure') return [say('Measured, and written down', 'Đo và ghi lại', 'words'), say('A picture of the place', 'Chụp ảnh chỗ lắp', 'photo'), say('Anything in the way?', 'Có gì vướng không?', 'words', true)]
  return [...(kind === 'fit' ? [say('Unpacked, nothing broken', 'Mở hộp, không hư hỏng'), say('Fitted and tried out', 'Lắp xong và chạy thử')] : kind === 'mend' ? [say('Found what is wrong', 'Tìm ra chỗ hỏng', 'words'), say('Mended and tried out', 'Sửa xong và chạy thử')] : [say('Looked over and cleaned', 'Kiểm tra và vệ sinh'), say('Worn parts changed', 'Thay phần đã mòn'), say('Tried out', 'Chạy thử')]), say('Shown how it works', 'Hướng dẫn cách dùng', 'tick', kind !== 'fit'), ...last]
}
export interface Planned extends Partial<Pick<Errand, 'row' | 'phone' | 'order' | 'claim' | 'piece' | 'good' | 'care' | 'note'>> { what: ErrandKind; about: string; who: string; place: string; start: number; end: number; people: string[]; /** The checklist the steps come from. */ list?: string }
export const titleFor = (vi: boolean, what: ErrandKind, about: string, who: string) => `${(vi ? { fit: 'Lắp', mend: 'Sửa', measure: 'Đo', care: 'Bảo dưỡng' } : { fit: 'Fit', mend: 'Mend', measure: 'Measure', care: 'Service' })[what]}: ${[about, who].filter(Boolean).join(', ')}`
export function planErrand(box: Box, { what, about, who, place, start, end, people, list, ...more }: Planned): ErrandStop | Errand {
  if (!about.trim() || !place.trim() || !(end > start)) return 'words'
  if (!people.length) return 'who'
  const vi = box.one('house', 'house')?.lang === 'vi', at = Date.now(), id = newId(), from = box.one('list', list)
  return box.together(() => {
    const day = plan(box, { id: newId(), title: titleFor(vi, what, about.trim(), who.trim()), start, end, people, place: place.trim(), tone: 'info', by: box.me } satisfies Day), rest = Object.fromEntries(Object.entries(more).filter(([, value]) => value))
    return box.put('errand', { id, number: nextNumber(box.all('errand')), what, about: about.trim(), who: who.trim(), place: place.trim(), day: day.id, ...rest, steps: (from?.steps.length ? from.steps : usualSteps(what, vi)).map((one) => ({ ...one })), answers: {}, state: 'open', trail: [{ id: newId(), to: 'open', by: box.me, at }], key: newKey(), by: box.me, at })
  })
}
export const openSteps = (one: Pick<Errand, 'steps' | 'answers'>) => one.steps.filter((step) => !step.free && !isDone(step, one.answers[step.id]))
export function mayGo(one: Errand, to: ErrandState, why?: string): ErrandStop | undefined {
  if (!NEXT[one.state].includes(to)) return 'road'
  if (to === 'missed' || to === 'off') return why?.trim() ? undefined : 'why'
  if (to === 'done') return openSteps(one).length ? 'steps' : one.sign || why?.trim() ? undefined : 'sign'
}
export function goOn(box: Box, id: string, to: ErrandState, why?: string): ErrandStop | undefined {
  const one = box.one('errand', id); if (!one) return 'gone'
  const stop = mayGo(one, to, why); if (stop) return stop
  box.together(() => {
    box.patch('errand', id, { state: to, trail: [...one.trail, { id: newId(), to, by: box.me, at: Date.now(), ...(why?.trim() ? { why: why.trim() } : {}) }] })
    // The care that was due is done with it.
    if (to === 'done' && one.care) { const [order = '', line = '', rule = '', round = ''] = one.care.split('.'); careDone(box, { id: one.care, order: { id: order }, line: { id: line }, rule: { id: rule }, round: Number(round), ...(one.row ? { row: one.row } : {}) }, 'bought') }
  })
}
/** Another day for one that did not happen, or not yet. */
export function anotherDay(box: Box, id: string, start: number, end: number, people: string[]): ErrandStop | undefined {
  const one = box.one('errand', id), day = one && box.one('day', one.day); if (!one) return 'gone'
  if (!stillOn(one) || one.state === 'there') return 'road'
  if (!people.length) return 'who'
  if (!(end > start)) return 'words'
  box.together(() => { if (day) box.patch('day', day.id, { start, end, people }); else { const made = plan(box, { id: newId(), title: titleFor(box.one('house', 'house')?.lang === 'vi', one.what, one.about, one.who), start, end, people, place: one.place, tone: 'info', by: box.me }); box.patch('errand', id, { day: made.id }) } if (one.state === 'missed') goOn(box, id, 'open') })
}
export function answerAt(box: Box, id: string, step: string, value: unknown, note?: string): void { const one = box.one('errand', id); if (one && stillOn(one)) box.patch('errand', id, { answers: { ...one.answers, [step]: { value, by: box.me, at: Date.now(), ...(note?.trim() ? { note: note.trim() } : {}) } satisfies Answer } }) }
/** Their name under it, drawn on the phone. */
export function signed(box: Box, id: string, name: string, ink: string): boolean {
  const one = box.one('errand', id); if (!one || one.state !== 'there' || !name.trim() || !isInk(ink)) return false
  box.patch('errand', id, { sign: { name: name.trim().slice(0, 80), ink, by: box.me, at: Date.now() } }); return true
}
export const isInk = (ink: string) => ink.length < 200_000 && /^(data:image\/png;base64,[\w+/=]+|[ML\d.,\s-]+)$/.test(ink)
export const whenOf = (here: World, one: Pick<Errand, 'day'>): Day | undefined => here.one('day', one.day)
/** Theirs to do, and whose it is not: the day says who goes. */
export const goesThere = (here: World, one: Pick<Errand, 'day' | 'by'>) => whenOf(here, one)?.people ?? [one.by]

const FIXED = ['number', 'key', 'by', 'at', 'what', 'claim', 'care'] as const
export function wrongErrand(was: Errand | null, now: Errand | null, me: string): 'fixed' | 'name' | 'step' | undefined {
  if (!now) return was && was.by === me && was.trail.length === 1 && !Object.keys(was.answers).length && !was.parts?.length && Date.now() - was.at < 3_600_000 ? undefined : 'fixed'
  if (!was) return now.by !== me || now.trail.some((one) => one.by !== me) ? 'name' : now.state !== 'open' || now.trail.length !== 1 || now.sign || now.parts?.length || Object.keys(now.answers).length ? 'fixed' : undefined
  if (FIXED.some((key) => !same(was[key], now[key])) || !same(now.trail.slice(0, was.trail.length), was.trail)) return 'fixed'
  if (!stillOn(was)) return same(was, now) ? undefined : 'fixed'
  const added = now.trail.slice(was.trail.length); if (added.some((one) => one.by !== me)) return 'name'
  if ((was.sign && !same(was.sign, now.sign)) || (was.sign && !same(was.answers, now.answers)) || (was.state !== 'open' && !same(was.steps, now.steps))) return 'fixed'
  if (now.sign && !was.sign && (now.sign.by !== me || !isInk(now.sign.ink))) return now.sign.by !== me ? 'name' : 'fixed'
  if (Object.entries(now.answers).some(([id, one]) => !same(one, was.answers[id]) && one.by !== me)) return 'name'
  const wrong = wrongParts(was.parts, now.parts, me); if (wrong) return wrong
  // A phone that was without signal sends several steps in one go.
  let at = was.state; for (const one of added) { if (mayGo({ ...now, state: at }, one.to, one.why)) return 'step'; at = one.to }
  return at === now.state ? undefined : 'step'
}
