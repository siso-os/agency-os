// origin: siso build. What stands on the buttons of one question, and what they are called for whoever cannot see the row. Money and all that has to be read first
// get one way to look at it; the rest its real verb, where there is room for one. ./says.tsx draws it.
import { useCallback } from 'react'
import { goingOf, hasLeft, saidOf, type Say } from '../answering.ts'
import { useBox, useHouse, usePeople } from '../base/box.ts'
import { called, namesThem } from '../base/called.ts'
import { words } from '../base/words.ts'
import type { Need } from '../needs.ts'
import { billsOf, isMoney, mayPress } from './heaps.ts'

const useT = words(
  { open: 'Open', look: 'Look at it', approve: 'Approve', decline: 'Decline', review: 'Review', bill: 'Review the bill', bills: 'Review {n} bills', undo: 'Undo', back: 'Undo: {what}', approving: 'Approving', approved: 'Approved', declining: 'Declining', declined: 'Declined', marking: 'Marking it done', sending: 'Sending', sent: 'Sent' },
  { open: 'Mở', look: 'Xem', approve: 'Duyệt', decline: 'Từ chối', review: 'Xem', bill: 'Xem khoản này', bills: 'Xem {n} khoản', undo: 'Rút lại', back: 'Rút lại: {what}', approving: 'Đang duyệt', approved: 'Đã duyệt', declining: 'Đang từ chối', declined: 'Đã từ chối', marking: 'Đang ghi xong', sending: 'Đang gửi', sent: 'Đã gửi' },
)
/** A bare yes is an approval where somebody asks leave for a thing of theirs; asked whether they will do a thing themselves, people say yes. */
const APPROVES = new Set(['time', 'yes', 'agents', 'flow', 'customers', 'outside', 'money']), BARE = /^(Yes|No|Đồng ý|Không)$/
/** What the answer is called. `goes`: it was given and has not gone yet, so nobody reads it as done. `done`: it has. A verb we have no other form of stays as it is. */
export function useVerb() {
  const t = useT()
  return useCallback((one: Need, say: Say, is?: 'goes' | 'done') => {
    const label = one[say]?.label ?? '', word = BARE.test(label) && APPROVES.has(one.of) ? (say === 'yes' ? t.approve : t.decline) : label
    if (!is) return word
    const at = one[say]?.now
    if (at) return is === 'goes' ? at.going : at.did
    const forms: Record<string, [string, string]> = { [t.approve]: [t.approving, t.approved], [t.decline]: [t.declining, t.declined], Done: [t.marking, word], Xong: [t.marking, word], Send: [t.sending, t.sent], Gửi: [t.sending, t.sent] }
    return forms[word]?.[is === 'goes' ? 0 : 1] ?? word
  }, [t])
}
export interface Spoken {
  lang: ReturnType<typeof useHouse>['lang']
  /** What was answered here, whether or not it has gone; nothing: it waits for an answer. */
  said?: Say
  /** `goes`: it can still be taken back. `done`: it has gone, and it was done. */
  is?: 'goes' | 'done'
  /** It has left, and there is no way back any more. */
  left?: boolean
  /** It may be answered where it stands. */
  press: boolean
  /** What stands on the button that opens it. */
  way: string
  undo: string
  back: string
  verb: (say: Say) => string
  /** All of it in one breath: what, whose, when. */
  full: (label: string) => string
}
export function useSpoken(one: Need, { large, narrow, over }: { large?: boolean; narrow?: boolean; over?: boolean }): Spoken {
  const { lang } = useHouse(), t = useT(), verb = useVerb(), box = useBox(), by = usePeople().get(one.by ?? ''), going = goingOf(box).get(one.id), had = over ? saidOf(box, one.id) : undefined, bills = billsOf(one)
  const is = going ? 'goes' as const : had?.is === 'done' ? 'done' as const : undefined, said = going ?? had?.say
  const review = narrow || !bills ? t.review : bills > 1 ? t.bills.replace('{n}', String(bills)) : large ? t.bill : t.review
  return {
    lang, said, is, left: is === 'goes' && hasLeft(box, one.id), press: mayPress(box, one), undo: t.undo, back: t.back.replace('{what}', one.title), verb: (say) => verb(one, say, say === said ? is : undefined),
    way: one.yes && isMoney(box, one) ? review : one.unseen ? t.look : one.yes?.opens ? one.yes.label : t.open,
    full: (label) => `${label}: ${[one.title, by && by.id !== box.me && !namesThem(one.title, by, lang) ? called(by, lang) : '', one.line].filter(Boolean).join(', ')}`,
  }
}
