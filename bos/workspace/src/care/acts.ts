// origin: siso build. What is done when somebody needs somebody. One press, however often it is pressed, is one case; what each does is written behind the last.
import type { Box } from '../base/box.ts'
import { called } from '../base/called.ts'
import { newId, type CareDid, type CareSign, type CareStep, type Incident, type Lang, type Notice, type Thread, type Turn } from '../base/model.ts'
import { awayNow, isOwner, manages, works as isIn, type World } from '../base/line.ts'
import { known } from '../rota/who.ts'
import { directRoom, sayIn } from '../talk/rooms.ts'
import { careOn } from './last.ts'
import { findPrivate, Unread } from './private.ts'
import { WINDOW, signsIn } from './signs.ts'
import { leadsOf } from './who.ts'

const MINUTE = 60_000
/** So long nobody has seen it: the others are called too. */
export const LONG = 2 * MINUTE
const langOf = (box: Pick<Box, 'one'>): Lang => box.one('house', 'house')?.lang ?? 'en'
const say = (box: Pick<Box, 'one'>, en: string, vi: string) => (langOf(box) === 'vi' ? vi : en)

/** Those who are on now, then the others in their order. `on`: how many of the first are at work this minute. */
export function onDuty(here: World, now: number, not?: string): { all: string[]; on: number } {
  const own = leadsOf(here).filter((one) => one.id !== not), /* Whoever leads it alone calls those who lead anybody. */ leads = own.length ? own : here.all('person').filter((one) => one.id !== not && isIn(one) && (isOwner(one) || manages(here, one.id))), works = new Set(known(here).filter((one) => one.who && one.start <= now && one.end > now).map((one) => one.who)), there = leads.filter((one) => works.has(one.id) && one.presence !== 'off'), rest = leads.filter((one) => !there.includes(one)), away = (id: string) => { const one = here.one('person', id); return !!one && (!!awayNow(here, one, now) || one.presence === 'off') }
  return { all: [...there, ...rest.filter((one) => !away(one.id)), ...rest.filter((one) => away(one.id))].map((one) => one.id), on: there.length }
}
export const step = (box: Pick<Box, 'me'>, did: CareDid, more: Partial<CareStep> = {}): CareStep => ({ id: newId(), at: Date.now(), by: box.me, did, ...more })
const tell = (box: Box, to: string[], one: Incident, words: string, alarm?: Notice['alarm']) => { for (const id of new Set(to)) if (id !== box.me && box.one('person', id)) box.put('notice', { id: newId(), to: id, by: box.me, at: Date.now(), words, on: { of: 'incident', id: one.id }, ...(alarm ? { alarm } : {}) }) }

/** What is open for this person: their own press, or one they were called to. */
export const openFor = (box: Pick<Box, 'all'>, who: string, drill = false) => box.all('incident').find((one) => one.who === who && one.how === 'button' && !one.closed && !!one.drill === drill)
/** An address without what follows the question mark: there may be a name or a key in it. */
const bare = (page: string) => page.split('?')[0]!.slice(0, 120)
function call(box: Box, one: Incident, to: string[]) {
  const name = called(box.one('person', one.who))
  tell(box, to, one, one.drill ? say(box, `Drill, nothing has happened: ${name} tries the button.`, `Diễn tập, không có gì xảy ra: ${name} thử nút gọi.`) : say(box, `${name} needs help now.`, `${name} cần giúp ngay.`), one.drill ? undefined : 'now')
  for (const id of to) sayIn(box, directRoom(box, id), one.drill ? say(box, 'Drill: I am trying the help button. Nothing has happened. Please press “I am coming” all the same.', 'Diễn tập: mình đang thử nút gọi giúp. Không có gì xảy ra. Bạn vẫn bấm “Tôi tới đây” nhé.') : say(box, 'I need help now. It is open under Safety.', 'Mình cần giúp ngay. Xem trong mục Báo sự cố.'))
}
/** One press. Again while it is open: the same case, one more line in it; and once nobody has seen it for long, the others hear too. */
export function press(box: Box, { drill = false, page = '' }: { drill?: boolean; page?: string } = {}): Incident {
  const now = Date.now(), had = openFor(box, box.me, drill), duty = onDuty(box, now, box.me)
  let out!: Incident
  // Not a step of undo: help that was called is not taken back by a key.
  box.quietly(() => {
    if (had) {
      const more = now - had.at > LONG && !had.steps.some((one) => one.did === 'seen' || one.did === 'coming' || one.did === 'there') ? duty.all.filter((id) => !had.called.includes(id)) : []
      out = box.put('incident', { ...had, called: [...had.called, ...more], steps: [...had.steps, step(box, 'again')] }); if (more.length) call(box, out, more)
      return
    }
    const called = duty.on ? duty.all.slice(0, duty.on) : duty.all
    out = box.put('incident', { id: newId(), how: 'button', who: box.me, called, steps: [step(box, 'called')], ...(drill ? { drill } : {}), ...(page ? { page: bare(page) } : {}), by: box.me, at: now }); call(box, out, called)
  })
  return out
}
/** Nobody has seen it for a while: everybody else is called, without a press. */
export function callRest(box: Box, one: Incident) { const more = onDuty(box, Date.now(), one.who).all.filter((id) => !one.called.includes(id)); if (more.length) box.quietly(() => { const next = box.put('incident', { ...one, called: [...one.called, ...more], steps: [...one.steps, step(box, 'again')] }); call(box, next, more) }) }

/** A line in the case. Whoever waits hears that it was seen, and when somebody is there. */
export function did(box: Box, one: Incident, what: CareDid, more: Partial<CareStep> = {}) {
  const me = called(box.one('person', box.me)), minutes = more.until ? Math.max(1, Math.round((more.until - Date.now()) / MINUTE)) : 0, others = one.called
  box.quietly(() => {
    box.put('incident', { ...one, steps: [...one.steps, step(box, what, more)], ...(what === 'closed' ? { closed: Date.now() } : {}) })
    if (what === 'seen') tell(box, [one.who], one, say(box, `${me} has seen it.`, `${me} đã thấy.`))
    if (what === 'coming') tell(box, [one.who, ...others], one, say(box, `${me} is coming, there in ${minutes} min.`, `${me} đang tới, khoảng ${minutes} phút nữa.`))
    if (what === 'there') tell(box, [one.who, ...others], one, say(box, `${me} is there.`, `${me} đã tới nơi.`))
    if (what === 'mistake') tell(box, others, one, say(box, `${me} says it was a mistake. Ask them once, then close it.`, `${me} nói là bấm nhầm. Hãy hỏi lại một câu rồi đóng.`))
    if (what === 'closed') tell(box, [one.who], one, say(box, `${me} closed it: ${more.words ?? ''}`, `${me} đã đóng: ${more.words ?? ''}`))
  })
}
/** Something that happened somewhere else, written down by a person. */
export function writeDown(box: Box, who: string, words: string): Incident {
  const one: Incident = { id: newId(), how: 'person', who, called: onDuty(box, Date.now(), box.me).all, steps: [step(box, 'wrote', { words })], by: box.me, at: Date.now() }
  box.together(() => { box.put('incident', one); tell(box, one.called, one, say(box, `${called(box.one('person', box.me))} wrote something down that happened.`, `${called(box.one('person', box.me))} vừa ghi lại một việc đã xảy ra.`)) }); return one
}

const SIGNS: Record<Lang, Record<CareSign, string>> = {
  en: { threat: 'a threat', demand: 'something is asked for, or else', knows: 'they say they know who or where', private: 'they named something private', code: 'they want a code or a password', pay: 'they want money another way', hush: 'nobody should be told' },
  vi: { threat: 'lời đe doạ', demand: 'đòi hỏi kèm hăm doạ', knows: 'nói là biết là ai hoặc ở đâu', private: 'nhắc tới một điều riêng', code: 'xin mã hoặc mật khẩu', pay: 'đòi tiền theo cách khác', hush: 'bảo đừng nói với ai' },
}
export const signSays = (one: CareSign, lang: Lang) => SIGNS[lang][one]
/** What was written to them, with their private things left out: they stand in the talk, and not once more in here. */
function told(words: string, guards: Parameters<typeof findPrivate>[1]): string { try { let out = words; for (const one of findPrivate(words, guards).reverse()) out = `${out.slice(0, one.start)}····${out.slice(one.end)}`; return out } catch (error) { if (error instanceof Unread) return words; throw error } }
/** Something came in (`inbox/mail.ts`). Where it adds up with the last ten minutes there is a case, and whoever leads is told once. */
export function hearSigns(box: Box, thread: Thread, turn: Turn) {
  if (!careOn(box.one('house', 'house')) || turn.way !== 'in') return
  const guards = box.all('guard'), all = [...box.all('turn').filter((one) => one.thread === thread.id && one.id !== turn.id && one.at > turn.at - WINDOW), turn], found = signsIn(all, turn.at, guards)
  if (!found.told || !found.lines.includes(turn.id)) return
  const had = box.all('incident').find((one) => one.thread === thread.id && one.how === 'signs' && !one.closed), kept = new Set(had?.proof?.map((one) => one.id)), proof = all.filter((one) => found.lines.includes(one.id) && !kept.has(one.id)).map((one) => ({ id: one.id, at: one.at, from: thread.who.name, words: told(one.words, guards) })), signs = [...new Set([...(had?.signs ?? []), ...found.signs])]
  if (!proof.length) return
  const desk = box.one('desk', thread.desk), who = thread.whose ?? (desk?.of?.of === 'person' ? desk.of.id : desk?.lead) ?? leadsOf(box)[0]?.id; if (!who) return
  const line = step(box, 'signs', { words: found.signs.map((one) => signSays(one, langOf(box))).join(', ') }), near = signs.includes('private') || signs.includes('knows')
  const one = box.put('incident', had ? { ...had, signs, proof: [...(had.proof ?? []), ...proof], steps: [...had.steps, line] } : { id: newId(), how: 'signs', who, thread: thread.id, called: onDuty(box, turn.at).all, steps: [line], signs, proof, by: box.me, at: turn.at })
  if (!had || signs.length > (had.signs?.length ?? 0)) tell(box, one.called, one, say(box, `Something is not right in a talk with ${called(box.one('person', who))}: ${signs.map((each) => signSays(each, 'en')).join(', ')}. It is kept. Open it to see what to do.`, `Có điều không ổn trong cuộc trò chuyện của ${called(box.one('person', who))}: ${signs.map((each) => signSays(each, 'vi')).join(', ')}. Đã được giữ lại. Mở ra để xem nên làm gì.`), near ? 'now' : undefined)
}
/** Lines that are put away for whoever they were written to: they stand in an open case or a closed one. */
export const putAway = (box: Pick<Box, 'all'>, thread: string): Set<string> => new Set(box.all('incident').filter((one) => one.thread === thread).flatMap((one) => (one.proof ?? []).map((each) => each.id)))

const DONE = new Set<CareDid>(['block', 'proof', 'platform', 'police', 'after'])
export const TASKS = ['block', 'proof', 'platform', 'police', 'after'] as const
export const tasksDone = (one: Incident) => new Map(one.steps.filter((each) => DONE.has(each.did)).map((each) => [each.did, each]))
/** Where it stands, by the last that was said of it. */
export function stateOf(one: Incident): { is: 'closed' | 'there' | 'coming' | 'seen' | 'calling'; step?: CareStep } {
  if (one.closed) return { is: 'closed', step: one.steps.findLast((each) => each.did === 'closed') }
  for (const is of ['there', 'coming', 'seen'] as const) { const last = one.steps.findLast((each) => each.did === is); if (last) return { is, step: last } }
  return { is: 'calling' }
}
/** How long it usually takes until somebody is on the way: the middle of the last ones. Nothing before there were three. */
export function usually(all: Incident[]): number | undefined {
  const took = all.filter((one) => one.how === 'button').flatMap((one) => { const came = one.steps.find((each) => each.did === 'coming' || each.did === 'there'); return came ? [came.at - one.at] : [] }).slice(-20).sort((a, z) => a - z)
  return took.length < 3 ? undefined : Math.max(1, Math.round(took[Math.floor(took.length / 2)]! / MINUTE))
}
