// origin: workspace. A private follow-up is a bell notice. Only a team deferral changes the shared queue.
import type { Box } from '../base/box.ts'
import { DAY, fromWall, wall } from '../base/clock.ts'
import { newId, type Notice, type Thread } from '../base/model.ts'

/** The business clock only needs a label when the device shows a different time. */
export function clockPlace(zone: string, now: number, vi: boolean, device = '') {
  if (!zone || wall(now, zone) === wall(now, device)) return ''
  const city = zone === 'Asia/Ho_Chi_Minh' || zone === 'Asia/Saigon'
    ? vi ? 'Thành phố Hồ Chí Minh' : 'Ho Chi Minh City'
    : zone.split('/').at(-1)!.replaceAll('_', ' ')
  return vi ? 'Giờ tại ' + city : 'Times in ' + city
}

export interface Plan { until: number; mine: boolean }
export const inTwoDays = (now: number, zone: string) => fromWall(wall(now, zone) + 2 * DAY, zone)
export const localInput = (at: number, zone: string) => new Date(wall(at, zone)).toISOString().slice(0, 16)
export function picked(value: string, zone: string, now: number) {
  const shown = Date.parse(value + 'Z')
  if (!Number.isFinite(shown)) return
  const at = fromWall(shown, zone)
  if (at > now && localInput(at, zone) === value) return at
}
export const follows = (one: Notice, id: string) => !!one.followUp && one.on?.of === 'thread' && one.on.id === id && !!one.remindAt
export const mineFor = (box: Box, id: string) => box.all('notice').find(one => one.to === box.me && follows(one, id))

/** Save in the same step as the send, so a rejected or undone send leaves no reminder behind. */
export function putLater(box: Box, thread: Thread, plan: Plan) {
  if (!plan.mine) {
    box.patch('thread', thread.id, { state: 'later', until: plan.until, putAsideBy: box.me, returnedByReply: undefined })
    return
  }
  const was = mineFor(box, thread.id)
  if (was) { box.patch('notice', was.id, { remindAt: plan.until, read: true }); return }
  const vi = box.one('house', 'house')?.lang === 'vi'
  box.put('notice', { id: newId(), by: box.me, to: box.me, at: Date.now(), on: { of: 'thread', id: thread.id },
    followUp: true, read: true, remindAt: plan.until, words: (vi ? 'Nhắc bạn xem lại tin của ' : 'Follow up with ') + thread.who.name })
}

/** Called by the incoming wire, with all recipients in view on the server. Leave unrelated notices alone. */
export function answeredEarly(box: Box, thread: Thread, at: number) {
  for (const one of box.all('notice')) {
    if (!follows(one, thread.id) || at < (thread.heard ?? 0)) continue
    const vi = box.one('house', 'house')?.lang === 'vi'
    box.drop('notice', one.id)
    box.put('notice', { id: newId(), by: one.to, to: one.to, at, on: one.on,
      words: thread.who.name + (vi ? ' đã trả lời. Đã hủy lời nhắc.' : ' replied. Reminder cancelled.') })
  }
}
