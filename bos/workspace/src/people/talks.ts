// origin: siso build. One to one: a page only two people see, and a list only they have that brings it round. Each time a new part
// stands on top: what was promised and is still open moves up into it, and so do the questions nobody got to.
import type { Box } from '../base/box.ts'
import { called } from '../base/called.ts'
import type { Checklist, Doc, Lang } from '../base/model.ts'
import { newId } from '../base/model.ts'
import { daysBack, daysOf, makeList, roundId, roundOf, today } from '../checks/rounds.ts'
import { makeDoc } from '../docs/pages.ts'
import { textOf, write, type Block } from '../docs/door.ts'

const SAYS = {
  en: { promised: 'Promised', talk: 'To talk about', ask: ['What went well?', 'What is in your way?', 'What should I do differently?'], step: 'Talk, and write down what you promise each other', told: 'opened the page you two share' },
  vi: { promised: 'Đã hứa', talk: 'Cần nói', ask: ['Điều gì đã tốt?', 'Điều gì đang cản trở bạn?', 'Tôi nên làm khác đi điều gì?'], step: 'Nói chuyện và ghi lại điều hai người hứa với nhau', told: 'đã mở trang riêng của hai người' },
} satisfies Record<Lang, unknown>

const both = (only: string[] | undefined, a: string, z: string) => only?.length === 2 && only.includes(a) && only.includes(z)
export function talkOf(box: Box, other: string): { doc: Doc; list: Checklist } | undefined {
  for (const list of box.all('list')) if (!list.bin && list.page && both(list.only, box.me, other)) { const doc = box.one('doc', list.page); if (doc && !doc.bin) return { doc, list } }
}
const head = (block: Block, level: number) => block.type === 'heading' && Number(block.props?.level) === level
const isOpen = (block: Block) => block.type === 'checkListItem' && !block.props?.checked && !!textOf([block])
/** The page with a new part on top. What moves up is taken out of the part before, so it stands in one place. */
export function nextPart(body: unknown[], title: string, lang: Lang): Block[] {
  const t = SAYS[lang], blocks = body as Block[], from = blocks.findIndex((one) => head(one, 2)), first = from < 0 ? blocks.length : from, end = blocks.findIndex((one, n) => n > first && head(one, 2)), last = blocks.slice(first, end < 0 ? undefined : end)
  // The second small heading parts what was promised from what is to be talked about, whatever they have renamed them to.
  const cut = last.map((one, n) => (head(one, 3) ? n : -1)).filter((n) => n >= 0)[1] ?? last.length, promised = last.slice(0, cut).filter(isOpen), asked = last.slice(cut).filter(isOpen), up = new Set([...promised, ...asked].map((one) => one.id)), said = new Set(asked.map((one) => textOf([one]).split('\n')[0]))
  const blank = (): Block => ({ id: newId(), type: 'checkListItem', props: { checked: false }, content: [] })
  return [...blocks.slice(0, first), ...write(`## ${title}\n### ${t.promised}`), ...(promised.length ? promised : [blank()]), ...write(`### ${t.talk}`), ...asked, ...write(t.ask.filter((one) => !said.has(one)).map((one) => `[ ] ${one}`).join('\n')), ...last.filter((one) => !up.has(one.id)), ...(end < 0 ? [] : blocks.slice(end))]
}
/** The last day they talked. */
const lastDay = (box: Box, list: Checklist) => box.all('round').filter((one) => one.list === list.id && one.done).map((one) => one.day).sort().at(-1)
/** Has it come round since they last talked? */
export const isDue = (box: Box, list: Checklist, now = Date.now()) => { const last = lastDay(box, list); return !last || (last < today(now) && daysOf(list, daysBack(-1, new Date(`${last}T12:00`).getTime()), today(now)).length > 0) }
/** Opens the page of the two, makes it when there is none yet, and begins a new part when it has come round. */
export function openTalk(box: Box, other: string, lang: Lang, now = Date.now()): Doc {
  const t = SAYS[lang], us = [box.me, other], first = (id: string) => called(box.one('person', id)), title = new Intl.DateTimeFormat(lang, { weekday: 'long', day: 'numeric', month: 'long' }).format(now).replace(/^./, (one) => one.toUpperCase())
  const had = talkOf(box, other)
  if (had && !isDue(box, had.list, now)) return had.doc
  return box.together(() => {
    const doc = had?.doc ?? makeDoc(box, { title: us.map(first).join(' · '), icon: 'MessagesSquare:action', cover: 'drawn:contour', only: us })
    const list = had?.list ?? makeList(box, { name: us.map(first).join(' · '), icon: 'MessagesSquare:action', steps: [{ id: 's0', words: t.step, ask: 'tick' }], repeat: { every: 'week', step: 2 }, start: today(now), who: us, page: doc.id, only: us })
    box.patch('doc', doc.id, { body: nextPart(doc.body, title, lang), by: box.me, at: now })
    const day = today(now)
    box.put('round', { ...roundOf(list, day, box.one('round', roundId(list.id, day))), answers: { s0: { value: true, by: box.me, at: now } }, at: now, done: now, by: box.me })
    box.put('notice', { id: newId(), to: other, by: box.me, at: now, words: t.told, on: { of: 'doc', id: doc.id } })
    return box.one('doc', doc.id)!
  })
}
