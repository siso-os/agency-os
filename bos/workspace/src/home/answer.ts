// origin: siso build. A yes or a no given in a list, one hand for the first page and the bell: it is seen under the finger at once, the row folds away and the
// figure goes down, and for six seconds nothing has happened yet (`useGrace`, ../answering.ts). Then it goes, and what is said of it is read from the book.
import { createElement, use, useCallback, type KeyboardEvent } from 'react'
import { useGrace, type GraceEnd, type Waits } from '@siso-blocks/bos'
import { goingOf, setGoing, setLeft, tell, type End, type Say } from '../answering.ts'
import { carry } from './carry.ts'
import { Moment } from '../base/art.tsx'
import { useBox, useHouse, usePeople, type Box } from '../base/box.ts'
import { called, namesThem } from '../base/called.ts'
import { words } from '../base/words.ts'
import { ModulesContext, type Said } from '../modules.tsx'
import { askAll, type Need } from '../needs.ts'
import { mayPress } from './heaps.ts'
import type { Still } from './still.ts'
import { useVerb } from './spoken.ts'

const useT = words(
  { look: 'Look at it', undone: 'Taken back. Nothing was changed.', in1: 'Your yes is in. One more person has to say yes before it is done.', in: 'Your yes is in. {n} more people have to say yes before it is done.', asks: 'It is not done yet: a rule here needs somebody else’s yes first.', before: 'Somebody answered it before you.', moved: 'It changed after you read it, so your answer did not go. It still waits.', stuck: 'It could not be done like this. It still waits for you.', refused: 'It was not taken', kept: 'Kept on this device. It goes as soon as there is a connection.', several: '{n} at once: {what}', went: '{n} answered', left: '{n} still wait for you' },
  { look: 'Xem', undone: 'Đã rút lại. Chưa có gì thay đổi.', in1: 'Đã ghi nhận bạn đồng ý. Cần thêm một người đồng ý nữa mới làm.', in: 'Đã ghi nhận bạn đồng ý. Cần thêm {n} người đồng ý nữa mới làm.', asks: 'Chưa làm: theo quy định ở đây, cần người khác đồng ý trước.', before: 'Có người đã trả lời trước bạn.', moved: 'Nội dung đã đổi sau khi bạn đọc nên câu trả lời chưa gửi. Việc này vẫn đang chờ.', stuck: 'Không làm như vậy được. Việc này vẫn đang chờ bạn.', refused: 'Chưa được ghi nhận', kept: 'Đã lưu trên máy này. Sẽ gửi khi có mạng.', several: '{n} việc cùng lúc: {what}', went: 'Đã trả lời {n}', left: '{n} việc vẫn chờ bạn' },
)
type T = ReturnType<typeof useT>
/** What the toast says when it is over: never "done" for what is not. */
export function endSays(end: End, title: string, label: string, t: T, look?: GraceEnd['action'], now?: Said['now']): GraceEnd {
  // It took a while, and they may have looked away: its end is told on the page.
  if (now && end.is === 'done') return { title: now.did, tell: true }
  if (now && end.is === 'refused') return { type: 'error', title: now.not, line: end.why, action: look }
  if (end.is === 'done') return { title: `${label}: ${title}` }
  if (end.is === 'in') return { type: 'info', title, line: end.more === 1 ? t.in1 : t.in.replace('{n}', String(end.more)) }
  if (end.is === 'refused') return { type: 'error', title: `${t.refused}: ${title}`, line: end.why, action: look }
  return { type: end.is === 'moved' || end.is === 'stuck' ? 'warning' : 'info', title, line: t[end.is], action: end.is === 'moved' || end.is === 'stuck' ? look : undefined }
}
/** The list closes up: a press in that moment was meant for what stood there before. */
let quiet = 0
const CLOSING = 400
export const moved = () => { quiet = performance.now() + CLOSING }
const waits = new Map<string, Waits>()
/** Takes it back while it has not gone: nothing ever was. */
export const takeIt = (id: string) => waits.get(id)?.back()
/** A change that sends a message outside the shop needs a deliberate yes. */
export const sends = (one: Need) => one.changes?.some(change => change.of === 'turn' && (change.now as { way?: string } | null)?.way === 'out') ?? false
type Recent = { one: Need; label: string; title: string; at: number }
const leads = new WeakMap<Box, Map<string, Recent>>()
/** Rows with their own undo stay put. A lead answer has its own place on the panel. */
export function queue(box: Box, needs: Still) {
  const held = leads.get(box), active = goingOf(box)
  const recent = [...(held?.values() ?? [])].filter(({ one }) => active.has(one.id))
  const available = needs.stands.filter(one => { const say = active.get(one.id); return !needs.over(one.id) && (!say || !!one[say]?.now) })
  const [first, next] = available
  const rest = needs.stands.filter(one => one !== first && !held?.has(one.id) && !(needs.over(one.id) && one === needs.stands[0]))
  return { first, next, recent, rest }
}
export type Answers = (ones: Need | readonly Need[], say: Say, panel?: HTMLElement) => boolean
export function useAnswer(): Answers {
  const box = useBox(), modules = use(ModulesContext), people = usePeople(), grace = useGrace(), verb = useVerb(), t = useT()
  return useCallback((some, say, panel) => {
    const ones = (Array.isArray(some) ? some : [some]) as readonly Need[], one = ones[0], now = performance.now()
    if (!one || now < quiet || ones.some((each) => !mayPress(box, each) || !each[say] || goingOf(box).has(each.id))) return false
    const ids = ones.map((each) => each.id), label = verb(one, say, 'done'), who = people.get(one.by ?? ''), lang = box.one('house', 'house')?.lang, name = who && who.id !== box.me && !namesThem(one.title, who, lang) ? `${called(who, lang)}: ` : ''
    const title = ones.length > 1 ? t.several.replace('{n}', String(ones.length)).replace('{what}', one.title) : `${name}${one.title}`, look = { label: t.look, onClick: () => { location.hash = one.href } }
    const direct = (panel && say === 'yes' && sends(one)) || ones.every(each => each[say]!.now)
    if (panel && !direct) {
      const held = leads.get(box) ?? new Map<string, Recent>()
      held.set(one.id, { one, label, title, at: Date.now() })
      leads.set(box, held)
    }
    setGoing(box, ids, say); for (const id of ids) tell(box, id, say); navigator.vibrate?.(8)
    const over = () => { for (const id of ids) { waits.delete(id); leads.get(box)?.delete(id) } }
    // Their own rows say that it waits, with the way back: nothing is laid over the page as long as one of them can be seen.
    const at = panel ? [panel] : [...document.querySelectorAll<HTMLElement>('[data-row]')].filter((row) => ids.includes(row.dataset.row!) && !row.closest('[data-gone]'))
    const wait = grace({
      title, line: verb(one, say, 'goes'), at, ms: panel ? 8000 : undefined, undone: t.undone, back: () => { over(); setGoing(box, ids) },
      go: async () => {
        setLeft(box, ids)
        try {
          const ends = await Promise.all(ones.map(async (each) => { const end = await carry(box, () => askAll(box, modules).yours, each, say); tell(box, each.id, say, end.is); return end }))
          if (ones.length === 1) { const is = endSays(ends[0]!, title, label, t, look, one[say]!.now); return is.type ? is : { ...is, icon: createElement(Moment, { name: say === 'yes' ? 'approved' : 'sent-back', size: 28 }) } }
          const left = ends.filter((end) => end.is === 'moved' || end.is === 'stuck' || end.is === 'refused').length, is = ends.find((end) => end.is !== 'done')
          return !is ? { title: t.went.replace('{n}', String(ones.length)) } : { type: left ? 'warning' : 'info', title: ones.length > left ? t.went.replace('{n}', String(ones.length - left)) : title, line: left ? t.left.replace('{n}', String(left)) : endSays(is, title, label, t).line }
        } finally { over(); setGoing(box, ids) }
      },
    })
    if (direct) wait.go()
    else for (const id of ids) waits.set(id, wait)
    return true
  }, [box, modules, people, grace, verb, t])
}

const listOf = (of: Element) => of.closest<HTMLElement>('[data-asks]') ?? of.closest<HTMLElement>('ul')
const rows = (list: Element) => [...list.querySelectorAll<HTMLElement>('[data-row]')].filter((one) => !one.closest('[data-gone]'))
const reach = (row: HTMLElement | undefined, like?: string) => ((like && row?.querySelector<HTMLElement>(`[data-say="${like}"]`)) || row?.querySelector<HTMLElement>('a, button'))?.focus()
/** Up and down through the rows, Y and N to answer the one that is reached. */
export function askKeys(event: KeyboardEvent<HTMLElement>) {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.repeat && /^[yn]$/i.test(event.key)) return
  const row = (event.target as Element).closest<HTMLElement>('[data-row]'), key = event.key.toLowerCase()
  if (key === 'arrowdown' || key === 'arrowup') { const all = rows(listOf(event.currentTarget) ?? event.currentTarget), next = all[(row ? all.indexOf(row) : -1) + (key === 'arrowdown' ? 1 : -1)]; if (next) { event.preventDefault(); reach(next) } return }
  const button = row && (key === 'y' || key === 'n') ? row.querySelector<HTMLElement>(`[data-say="${key === 'y' ? 'yes' : 'no'}"]`) : undefined
  if (button) { event.preventDefault(); event.stopPropagation(); button.focus(); button.click() }
}
