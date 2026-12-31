// origin: workspace. One failed attempt, one decision. Viewing it never authorizes another send.
import type { Box } from '../base/box.ts'
import type { Lang } from '../base/kind.ts'
import { isOwner } from '../base/line.ts'
import type { Thread, Turn } from '../base/model.ts'
import { errorSays } from '../wires/errors.ts'
import { isFree } from './threads.ts'

export function failureFor(box: Box, turn: Turn) {
  if (turn.way !== 'out' || turn.state !== 'failed' || turn.leftBy) return
  const thread = box.one('thread', turn.thread)
  if (!thread) return
  const person = box.one('person', turn.by)
  if (person && !person.left && !person.agent && !turn.via) return turn.by === box.me ? thread : undefined
  const owner = box.one('person', thread.whose)
  return (owner && !owner.left && !owner.agent ? owner.id === box.me : isOwner(box.one('person', box.me))) ? thread : undefined
}

export function reason(turn: Turn, thread: Thread | undefined, lang: Lang) {
  const t = (en: string, vi: string) => lang === 'vi' ? vi : en
  if (turn.error === 'off') return t('The sending account is disconnected.', 'Tài khoản gửi chưa kết nối.')
  if (thread?.wire === 'email' && turn.error === 'nobody') return t('Check their email address.', 'Kiểm tra địa chỉ email của khách.')
  const text = errorSays(turn.error, lang)
  return text.includes('(' + turn.error + ')') || !turn.error ? t('Delivery failed. Check the address and connection.', 'Gửi không thành công. Kiểm tra địa chỉ và kết nối.') : text
}

export function resolveFailure(box: Box, turn: Turn, action: 'leave' | 'retry', confirmed = false) {
  const thread = failureFor(box, turn)
  if (box.still || !thread || box.one('turn', turn.id) !== turn || box.source.line?.since() != null || box.saving.state === 'waiting') return false
  if (action === 'retry' && ((!turn.ready && !isFree(thread)) || (turn.ready && thread.stop) || (turn.error === 'unsure' && !confirmed))) return false
  box.quietly(() => box.patch('turn', turn.id, action === 'leave' ? { leftBy: box.me } : { state: 'sending', error: undefined, tries: (turn.tries ?? 0) + 1 }))
  return true
}
